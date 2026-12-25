"""add geofence, escrow payment, and customer rating fields

Revision ID: c4d5e6f7a8b9
Revises: b3c4d5e6f7a8
Create Date: 2026-12-25 18:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4d5e6f7a8b9"
down_revision: Union[str, Sequence[str], None] = "b3c4d5e6f7a8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("breakdown_requests", sa.Column("arrival_distance_meters", sa.Float(), nullable=True))
    op.add_column("breakdown_requests", sa.Column("arrival_verified", sa.Boolean(), nullable=False, server_default=sa.text("false")))
    op.add_column("breakdown_requests", sa.Column("payment_status", sa.String(length=20), nullable=False, server_default="NONE"))
    op.add_column("breakdown_requests", sa.Column("quoted_amount", sa.Float(), nullable=True))
    op.add_column("breakdown_requests", sa.Column("quote_notes", sa.String(length=300), nullable=True))
    op.add_column("breakdown_requests", sa.Column("escrow_token", sa.String(length=80), nullable=True))
    op.add_column("breakdown_requests", sa.Column("dispute_reason", sa.String(length=300), nullable=True))
    op.add_column("breakdown_requests", sa.Column("customer_rating", sa.Integer(), nullable=True))
    op.add_column("breakdown_requests", sa.Column("customer_review", sa.String(length=400), nullable=True))


def downgrade() -> None:
    op.drop_column("breakdown_requests", "customer_review")
    op.drop_column("breakdown_requests", "customer_rating")
    op.drop_column("breakdown_requests", "dispute_reason")
    op.drop_column("breakdown_requests", "escrow_token")
    op.drop_column("breakdown_requests", "quote_notes")
    op.drop_column("breakdown_requests", "quoted_amount")
    op.drop_column("breakdown_requests", "payment_status")
    op.drop_column("breakdown_requests", "arrival_verified")
    op.drop_column("breakdown_requests", "arrival_distance_meters")
