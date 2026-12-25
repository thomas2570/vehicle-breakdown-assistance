"""add user_id to providers

Revision ID: f1a2b3c4d5e6
Revises: e8f1c2d9a401
Create Date: 2026-12-25 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f1a2b3c4d5e6"
down_revision: Union[str, Sequence[str], None] = "e8f1c2d9a401"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "providers",
        sa.Column("user_id", sa.Integer(), nullable=True),
    )
    op.create_index(
        op.f("ix_providers_user_id"),
        "providers",
        ["user_id"],
        unique=False,
    )
    op.create_foreign_key(
        "fk_providers_user_id_users",
        "providers",
        "users",
        ["user_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_providers_user_id_users", "providers", type_="foreignkey")
    op.drop_index(op.f("ix_providers_user_id"), table_name="providers")
    op.drop_column("providers", "user_id")
