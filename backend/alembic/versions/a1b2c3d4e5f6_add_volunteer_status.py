"""add volunteer status

Revision ID: a1b2c3d4e5f6
Revises: 41a5bcc0757a
Create Date: 2026-12-30 20:52:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = '41a5bcc0757a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

volunteer_status_enum = sa.Enum(
    'pending', 'approved', 'rejected', name='volunteerstatus'
)


def upgrade() -> None:
    """Upgrade schema."""
    volunteer_status_enum.create(op.get_bind(), checkfirst=True)
    op.add_column(
        'users',
        sa.Column(
            'volunteer_status',
            volunteer_status_enum,
            nullable=False,
            server_default='pending',
        ),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('users', 'volunteer_status')
    volunteer_status_enum.drop(op.get_bind(), checkfirst=True)
