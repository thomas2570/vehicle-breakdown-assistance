"""add gistall dispatch and bayesian trust fields

Revision ID: a2b3c4d5e6f7
Revises: f1a2b3c4d5e6
Create Date: 2026-12-25 18:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a2b3c4d5e6f7"
down_revision: Union[str, Sequence[str], None] = "f1a2b3c4d5e6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("providers", sa.Column("geohash", sa.String(length=12), nullable=True))
    op.create_index(op.f("ix_providers_geohash"), "providers", ["geohash"], unique=False)
    op.add_column("providers", sa.Column("completed_jobs", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("providers", sa.Column("bayesian_weighted_sum", sa.Float(), nullable=False, server_default="0.0"))
    op.add_column("providers", sa.Column("bayesian_weight_total", sa.Float(), nullable=False, server_default="0.0"))
    op.add_column("providers", sa.Column("last_trust_decay_at", sa.DateTime(), nullable=True))

    op.add_column("breakdown_requests", sa.Column("dispatch_score", sa.Float(), nullable=True))
    op.add_column("breakdown_requests", sa.Column("dispatch_eta_minutes", sa.Float(), nullable=True))
    op.add_column("breakdown_requests", sa.Column("dispatch_trust_score", sa.Float(), nullable=True))
    op.add_column("breakdown_requests", sa.Column("dispatch_distance_km", sa.Float(), nullable=True))
    op.add_column("breakdown_requests", sa.Column("dispatch_latency_ms", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("breakdown_requests", "dispatch_latency_ms")
    op.drop_column("breakdown_requests", "dispatch_distance_km")
    op.drop_column("breakdown_requests", "dispatch_trust_score")
    op.drop_column("breakdown_requests", "dispatch_eta_minutes")
    op.drop_column("breakdown_requests", "dispatch_score")

    op.drop_column("providers", "last_trust_decay_at")
    op.drop_column("providers", "bayesian_weight_total")
    op.drop_column("providers", "bayesian_weighted_sum")
    op.drop_column("providers", "completed_jobs")
    op.drop_index(op.f("ix_providers_geohash"), table_name="providers")
    op.drop_column("providers", "geohash")
