"""owner app: settings, tables and rooms, guests, questions, pickup orders"""
import sqlalchemy as sa
from alembic import op

from app.db import UTCDateTime

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None

BUSINESS = [
    sa.Column('spanish', sa.Boolean(), nullable=False, server_default=sa.true()),
    sa.Column('record_calls', sa.Boolean(), nullable=False, server_default=sa.true()),
    sa.Column('max_minutes', sa.Integer(), nullable=False, server_default='0'),
    sa.Column('keep_days', sa.Integer(), nullable=False, server_default='0'),
    sa.Column('spots', sa.JSON(), nullable=False, server_default='[]'),
    sa.Column('offers', sa.JSON(), nullable=False, server_default='[]'),
    sa.Column('menu', sa.JSON(), nullable=False, server_default='[]'),
    sa.Column('edited_at', UTCDateTime(timezone=True), nullable=True)]
CALLERS = [
    sa.Column('owner_notes', sa.Text(), nullable=False, server_default=''),
    sa.Column('staff_first', sa.Boolean(), nullable=False, server_default=sa.false())]


def upgrade() -> None:
    for c in BUSINESS:
        op.add_column('businesses', c)
    for c in CALLERS:
        op.add_column('callers', c)
    op.add_column('calls', sa.Column('wiped', sa.Boolean(), nullable=False, server_default=sa.false()))
    with op.batch_alter_table('bookings') as t:
        t.add_column(sa.Column('spot', sa.String(length=40), nullable=False, server_default=''))
        t.alter_column('call_id', existing_type=sa.String(length=32), nullable=True)
    op.create_table(
        'gaps',
        sa.Column('id', sa.String(length=32), primary_key=True),
        sa.Column('business_id', sa.String(length=32), sa.ForeignKey('businesses.id'), nullable=False),
        sa.Column('question', sa.String(length=200), nullable=False),
        sa.Column('language', sa.String(length=5), nullable=False),
        sa.Column('asked', sa.Integer(), nullable=False),
        sa.Column('last_asked', UTCDateTime(timezone=True), nullable=False),
        sa.Column('closed_at', UTCDateTime(timezone=True), nullable=True))
    op.create_index('ix_gaps_business_id', 'gaps', ['business_id'])
    op.create_table(
        'orders',
        sa.Column('id', sa.String(length=32), primary_key=True),
        sa.Column('business_id', sa.String(length=32), sa.ForeignKey('businesses.id'), nullable=False),
        sa.Column('call_id', sa.String(length=32), sa.ForeignKey('calls.id'), nullable=True),
        sa.Column('number', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('phone', sa.String(length=20), nullable=False),
        sa.Column('items', sa.JSON(), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('time', sa.String(length=5), nullable=False),
        sa.Column('stage', sa.String(length=20), nullable=False),
        sa.Column('created_at', UTCDateTime(timezone=True), nullable=False),
        sa.UniqueConstraint('business_id', 'number'))
    op.create_index('ix_orders_business_id', 'orders', ['business_id'])
    op.create_index('ix_orders_call_id', 'orders', ['call_id'])


def downgrade() -> None:
    op.drop_table('orders')
    op.drop_table('gaps')
    op.execute("DELETE FROM bookings WHERE call_id IS NULL")
    with op.batch_alter_table('bookings') as t:
        t.alter_column('call_id', existing_type=sa.String(length=32), nullable=False)
        t.drop_column('spot')
    op.drop_column('calls', 'wiped')
    for table, columns in (('callers', CALLERS), ('businesses', BUSINESS)):
        for c in columns:
            op.drop_column(table, c.name)
