"""add offline outbox sync fields to breakdown_requests

Revision ID: d5e6f7a8b9c0
Revises: c4d5e6f7a8b9
Create Date: 2026-12-25 19:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d5e6f7a8b9c0"
down_revision: Union[str, Sequence[str], None] = "c4d5e6f7a8b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("breakdown_requests", sa.Column("client_outbox_id", sa.String(length=64), nullable=True))
    op.create_index(op.f("ix_breakdown_requests_client_outbox_id"), "breakdown_requests", ["client_outbox_id"], unique=False)
    op.add_column("breakdown_requests", sa.Column("checksum_sha256", sa.String(length=64), nullable=True))


def downgrade() -> None:
    op.drop_column("breakdown_requests", "checksum_sha256")
    op.drop_index(op.f("ix_breakdown_requests_client_outbox_id"), table_name="breakdown_requests")
    op.drop_column("breakdown_requests", "client_outbox_id")
