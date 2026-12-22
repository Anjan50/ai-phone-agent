"""Alembic: runs inside the app at start-up, or from the command line for new migrations."""
from alembic import context

from app.config import get_settings
from app.db import Base, Database

config = context.config


def run(connection) -> None:
    context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


if (given := config.attributes.get("connection")) is not None:
    run(given)
else:
    with Database(get_settings().database_url).engine.begin() as c:
        run(c)
