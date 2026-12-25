"""add dispatch_road_env and dispatch_weather to breakdown_requests

Revision ID: b3c4d5e6f7a8
Revises: a2b3c4d5e6f7
Create Date: 2026-12-25 18:25:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b3c4d5e6f7a8"
down_revision: Union[str, Sequence[str], None] = "a2b3c4d5e6f7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("breakdown_requests", sa.Column("dispatch_road_env", sa.String(length=20), nullable=True))
    op.add_column("breakdown_requests", sa.Column("dispatch_weather", sa.String(length=20), nullable=True))


def downgrade() -> None:
    op.drop_column("breakdown_requests", "dispatch_weather")
    op.drop_column("breakdown_requests", "dispatch_road_env")
