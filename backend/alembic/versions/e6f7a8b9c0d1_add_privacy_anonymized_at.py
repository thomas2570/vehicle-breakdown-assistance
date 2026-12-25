"""add privacy_anonymized_at column for DPDP retention cleanup

Revision ID: e6f7a8b9c0d1
Revises: d5e6f7a8b9c0
Create Date: 2026-12-25 19:25:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "e6f7a8b9c0d1"
down_revision = "d5e6f7a8b9c0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "breakdown_requests",
        sa.Column("privacy_anonymized_at", sa.DateTime(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("breakdown_requests", "privacy_anonymized_at")
