"""add role to users

Revision ID: e8f1c2d9a401
Revises: d16eff2dd1cf
Create Date: 2026-12-24 23:59:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e8f1c2d9a401"
down_revision: Union[str, Sequence[str], None] = "d16eff2dd1cf"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "role",
            sa.String(length=20),
            nullable=False,
            server_default="customer",
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "role")
