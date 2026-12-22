"""owner accounts"""
import sqlalchemy as sa
from alembic import op

from app.db import UTCDateTime

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'users',
        sa.Column('id', sa.String(length=32), primary_key=True),
        sa.Column('email', sa.String(length=254), nullable=False, unique=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('password_hash', sa.String(length=200), nullable=False),
        sa.Column('session_version', sa.Integer(), nullable=False),
        sa.Column('link_hash', sa.String(length=64), nullable=True, unique=True),
        sa.Column('link_expires', UTCDateTime(timezone=True), nullable=True),
        sa.Column('last_login_at', UTCDateTime(timezone=True), nullable=True),
        sa.Column('created_at', UTCDateTime(timezone=True), nullable=False))
    op.create_table(
        'user_businesses',
        sa.Column('user_id', sa.String(length=32), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('business_id', sa.String(length=32), sa.ForeignKey('businesses.id', ondelete='CASCADE'), primary_key=True))


def downgrade() -> None:
    op.drop_table('user_businesses')
    op.drop_table('users')
