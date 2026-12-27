from __future__ import annotations

import hashlib
import math
import random
import threading
from datetime import datetime, timedelta

from fastapi import HTTPException, Request, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.rate_limit import RateLimitEntry

# Fast in-process fallback cache if DB transiently errors
_MEM_LOCK = threading.Lock()
_MEM_BUCKETS: dict[str, tuple[int, datetime, datetime | None]] = {}


def _hash_id(raw: str) -> str:
    cleaned = (raw or "").strip().lower()
    return hashlib.sha256(cleaned.encode("utf-8")).hexdigest()[:32]


def _make_key(scope: str, identifier: str) -> str:
    return f"{scope}:{_hash_id(identifier)}"


def get_client_ip(request: Request) -> str:
    """
    Resolve real visitor IP safely when behind Vercel / Next.js BFF / Server Actions.
    """
    for header in ("x-client-ip", "x-real-ip", "x-forwarded-for"):
        raw = request.headers.get(header)
        if raw:
            candidate = raw.split(",")[0].strip()
            if candidate:
                return candidate[:64]
    if request.client and request.client.host:
        return request.client.host[:64]
    return "unknown"


def _format_wait(seconds: int) -> str:
    secs = max(1, seconds)
    if secs < 60:
        return f"{secs} second{'s' if secs != 1 else ''}"
    mins = math.ceil(secs / 60)
    return f"{mins} minute{'s' if mins != 1 else ''}"


def _raise_429(detail_prefix: str, wait_seconds: int) -> None:
    wait_s = max(1, int(wait_seconds))
    raise HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail=f"{detail_prefix}. Please wait {_format_wait(wait_s)} before trying again.",
        headers={"Retry-After": str(wait_s)},
    )


def _mem_check_increment(
    key: str,
    max_requests: int,
    window_seconds: int,
    lockout_seconds: int,
    detail_prefix: str,
) -> None:
    now = datetime.utcnow()
    with _MEM_LOCK:
        entry = _MEM_BUCKETS.get(key)
        if entry is None:
            _MEM_BUCKETS[key] = (1, now, None)
            return
        attempts, win_start, locked_until = entry
        if locked_until and locked_until > now:
            wait_s = int((locked_until - now).total_seconds()) + 1
            _raise_429(detail_prefix, wait_s)
        if (now - win_start).total_seconds() >= window_seconds:
            _MEM_BUCKETS[key] = (1, now, None)
            return
        next_attempts = attempts + 1
        if next_attempts > max_requests:
            lock_dt = now + timedelta(seconds=lockout_seconds)
            _MEM_BUCKETS[key] = (next_attempts, win_start, lock_dt)
            _raise_429(detail_prefix, lockout_seconds)
        _MEM_BUCKETS[key] = (next_attempts, win_start, None)


def enforce_rate_limit(
    db: Session,
    *,
    scope: str,
    identifier: str,
    max_requests: int,
    window_seconds: int,
    lockout_seconds: int | None = None,
    detail_prefix: str = "Too many requests",
) -> None:
    """
    Persistent sliding/fixed-window counter backed by database (+ memory fallback).
    Raises HTTP 429 with Retry-After once `max_requests` is exceeded.
    """
    lock_dur = lockout_seconds if lockout_seconds is not None else window_seconds
    key = _make_key(scope, identifier)
    now = datetime.utcnow()

    try:
        row = (
            db.query(RateLimitEntry)
            .filter(RateLimitEntry.bucket_key == key)
            .first()
        )
        if row is None:
            try:
                db.add(
                    RateLimitEntry(
                        bucket_key=key,
                        attempts=1,
                        window_started_at=now,
                        locked_until=None,
                    )
                )
                db.commit()
            except IntegrityError:
                db.rollback()
                # Another concurrent worker inserted first; increment normally
                row = (
                    db.query(RateLimitEntry)
                    .filter(RateLimitEntry.bucket_key == key)
                    .first()
                )
            else:
                return

        if row is None:
            return

        if row.locked_until is not None and row.locked_until > now:
            wait_s = int((row.locked_until - now).total_seconds()) + 1
            _raise_429(detail_prefix, wait_s)

        if (now - row.window_started_at.replace(tzinfo=None)).total_seconds() >= window_seconds:
            row.attempts = 1
            row.window_started_at = now
            row.locked_until = None
            db.commit()
            return

        row.attempts += 1
        if row.attempts > max_requests:
            row.locked_until = now + timedelta(seconds=lock_dur)
            db.commit()
            _raise_429(detail_prefix, lock_dur)

        # Occasional lightweight cleanup of stale buckets (> 24h)
        if random.random() < 0.02:
            stale_cutoff = now - timedelta(hours=24)
            db.query(RateLimitEntry).filter(
                RateLimitEntry.window_started_at < stale_cutoff,
                (RateLimitEntry.locked_until.is_(None))
                | (RateLimitEntry.locked_until < now),
            ).delete(synchronize_session=False)

        db.commit()
    except HTTPException:
        raise
    except SQLAlchemyError:
        db.rollback()
        _mem_check_increment(key, max_requests, window_seconds, lock_dur, detail_prefix)


def assert_not_locked(
    db: Session,
    *,
    scope: str,
    identifier: str,
    detail_prefix: str = "Too many failed login attempts",
) -> None:
    """Reject immediately if the target auth bucket is currently locked out."""
    key = _make_key(scope, identifier)
    now = datetime.utcnow()
    try:
        row = (
            db.query(RateLimitEntry)
            .filter(RateLimitEntry.bucket_key == key)
            .first()
        )
        if row and row.locked_until and row.locked_until > now:
            wait_s = int((row.locked_until - now).total_seconds()) + 1
            _raise_429(detail_prefix, wait_s)
    except HTTPException:
        raise
    except SQLAlchemyError:
        with _MEM_LOCK:
            mem = _MEM_BUCKETS.get(key)
            if mem and mem[2] and mem[2] > now:
                wait_s = int((mem[2] - now).total_seconds()) + 1
                _raise_429(detail_prefix, wait_s)


def record_auth_failure(
    db: Session,
    *,
    scope: str,
    identifier: str,
    max_failures: int = 5,
    window_seconds: int = 900,
    lockout_seconds: int = 900,
    detail_prefix: str = "Too many failed login attempts",
) -> None:
    """
    Increment failed login counter and immediately raise HTTP 429 on threshold breach.
    """
    enforce_rate_limit(
        db,
        scope=scope,
        identifier=identifier,
        max_requests=max_failures - 1,
        window_seconds=window_seconds,
        lockout_seconds=lockout_seconds,
        detail_prefix=detail_prefix,
    )


def check_login_rate_limits(
    db: Session,
    *,
    client_ip: str,
    identifier: str,
    ip_max_requests: int = 20,
    ip_window_seconds: int = 300,
    ip_lockout_seconds: int = 600,
) -> bool:
    """
    Single-query combined check for login IP rate limit + account lockout.
    Returns True if an account failure row exists (so login only DELETEs when needed).
    """
    ip_key = _make_key("login_ip", client_ip)
    acct_key = _make_key("login_acct", identifier)
    now = datetime.utcnow()

    try:
        rows = (
            db.query(RateLimitEntry)
            .filter(RateLimitEntry.bucket_key.in_((ip_key, acct_key)))
            .all()
        )
        by_key = {row.bucket_key: row for row in rows}

        acct_row = by_key.get(acct_key)
        if acct_row and acct_row.locked_until and acct_row.locked_until > now:
            wait_s = int((acct_row.locked_until - now).total_seconds()) + 1
            _raise_429("Too many failed login attempts for this account", wait_s)

        ip_row = by_key.get(ip_key)
        if ip_row is None:
            try:
                db.add(
                    RateLimitEntry(
                        bucket_key=ip_key,
                        attempts=1,
                        window_started_at=now,
                        locked_until=None,
                    )
                )
                db.commit()
            except IntegrityError:
                db.rollback()
        elif ip_row.locked_until is not None and ip_row.locked_until > now:
            wait_s = int((ip_row.locked_until - now).total_seconds()) + 1
            _raise_429("Too many login attempts from your network", wait_s)
        elif (now - ip_row.window_started_at.replace(tzinfo=None)).total_seconds() >= ip_window_seconds:
            ip_row.attempts = 1
            ip_row.window_started_at = now
            ip_row.locked_until = None
            db.commit()
        else:
            ip_row.attempts += 1
            if ip_row.attempts > ip_max_requests:
                ip_row.locked_until = now + timedelta(seconds=ip_lockout_seconds)
                db.commit()
                _raise_429("Too many login attempts from your network", ip_lockout_seconds)
            db.commit()

        return acct_row is not None
    except HTTPException:
        raise
    except SQLAlchemyError:
        db.rollback()
        _mem_check_increment(
            ip_key,
            ip_max_requests,
            ip_window_seconds,
            ip_lockout_seconds,
            "Too many login attempts from your network",
        )
        with _MEM_LOCK:
            mem = _MEM_BUCKETS.get(acct_key)
            if mem and mem[2] and mem[2] > now:
                wait_s = int((mem[2] - now).total_seconds()) + 1
                _raise_429("Too many failed login attempts for this account", wait_s)
            return mem is not None


def clear_rate_limit(
    db: Session,
    *,
    scope: str,
    identifier: str,
) -> None:
    """Clear lockout counter after successful authentication."""
    key = _make_key(scope, identifier)
    with _MEM_LOCK:
        _MEM_BUCKETS.pop(key, None)
    try:
        db.query(RateLimitEntry).filter(RateLimitEntry.bucket_key == key).delete()
        db.commit()
    except SQLAlchemyError:
        db.rollback()
