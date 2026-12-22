"""follow-ups: sort messages and mark them done"""
import sqlalchemy as sa
from alembic import op

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('messages', sa.Column('kind', sa.String(length=20), server_default='message', nullable=False))
    op.add_column('messages', sa.Column('subject', sa.String(length=100), server_default='', nullable=False))
    op.add_column('messages', sa.Column('facts', sa.JSON(), server_default='{}', nullable=False))
    op.add_column('messages', sa.Column('done_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    for name in ('done_at', 'facts', 'subject', 'kind'):
        op.drop_column('messages', name)
