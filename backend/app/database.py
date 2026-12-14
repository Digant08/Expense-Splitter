from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings

# FastAPI dispatches requests across threads, which SQLite blocks unless
# check_same_thread=False is set. Postgres rejects that option, so guard it.
is_sqlite = settings.DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)

if is_sqlite:
    # SQLite disables foreign key checks by default; turning PRAGMA foreign_keys
    # ON per connection catches bad FK inserts locally just like Postgres will.
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    """Yield one DB session per request and always close it when done."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
