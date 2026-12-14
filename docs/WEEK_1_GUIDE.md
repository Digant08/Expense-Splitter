# Week 1 (Part 1.1) Study & Presentation Guide — Backend Structure & Relational Schema

**Project:** IIT-R Hostel Expense Splitter (*"Split the bill, not the friendship."*)

---

## 1. What We Built (Plain English)

In Part 1.1, we built the backend foundation and relational database schema—before adding any user-facing routes or UI—so every table, constraint, and configuration setting is solid from day one.

Here is the exact flow from **Startup → API → Database**:

1. **Configuration Loading (`backend/.env` → `app/config.py`):**
   - When the Python app starts, `pydantic-settings` reads `DATABASE_URL` (defaulting to `sqlite:///./splitwise.db`), `SECRET_KEY`, and `ACCESS_TOKEN_EXPIRE_MINUTES` from `.env` or environment variables.
2. **Database Engine & Portability (`app/config.py` → `app/database.py`):**
   - `database.py` builds the SQLAlchemy engine using `DATABASE_URL`.
   - If the URL starts with `sqlite`, it enables `check_same_thread=False` (for FastAPI's threaded request handling) and runs `PRAGMA foreign_keys=ON` on every connection so invalid foreign keys fail locally just like they will in PostgreSQL.
3. **Relational Schema Definition (`app/models.py` → `splitwise.db`):**
   - Five SQLAlchemy 2.0 models (`User`, `Group`, `GroupMember`, `Expense`, `ExpenseSplit`) map Python classes directly to SQLite tables, including `upi_id` on users (for Week 3 UPI links), `invite_code` on groups, integer paise columns (`amount_paise`, `owed_paise`), and database `CHECK` / `UNIQUE` / `CASCADE` rules.
4. **App Startup & Health Probe (`app/main.py` → `GET /health`):**
   - FastAPI's `lifespan` hook runs `Base.metadata.create_all(bind=engine)` once on startup to create any missing tables, then exposes `GET /health` returning `{"status": "ok"}`.

---

## 2. File-by-File Map

| File | Exact Job |
| :--- | :--- |
| `.gitignore` | Keeps `.env`, `*.db`, `__pycache__/`, `.venv/`, and `GEMINI.md` out of Git commits. |
| `backend/.env.example` | Documents required environment variables (`DATABASE_URL`, `SECRET_KEY`, `ACCESS_TOKEN_EXPIRE_MINUTES`). |
| `backend/requirements.txt` | Pins the minimal Part 1.1 packages (`fastapi`, `uvicorn`, `sqlalchemy`, `pydantic-settings`, `pytest`, `httpx`). |
| `backend/pyproject.toml` | Sets `pythonpath = ["."]` for `pytest` so `from app...` imports resolve cleanly. |
| `backend/app/config.py` | Loads and validates environment settings using `pydantic-settings`. |
| `backend/app/database.py` | Creates the SQLAlchemy 2.0 `engine`, `SessionLocal`, `Base` (`DeclarativeBase`), and `get_db()` generator. |
| `backend/app/models.py` | Defines `User`, `Group`, `GroupMember`, `Expense`, and `ExpenseSplit` with integer paise and DB constraints. |
| `backend/app/schemas.py` | Defines Pydantic v2 validation/serialization schemas (`HealthResponse`, `UserCreate`, `UserOut`, `GroupCreate`, `GroupOut`, `ExpenseOut`, `ExpenseSplitOut`). |
| `backend/app/main.py` | Initializes the FastAPI app, creates tables via `lifespan`, and exposes `GET /health`. |
| `backend/tests/test_part1_schema.py` | Verifies `/health`, all 5 tables/columns, integer paise types, `UniqueConstraint`, and `CheckConstraint`s. |

---

## 3. Concepts I Must Learn

1. **Integer Paise Instead of Floats (`amount_paise`, `owed_paise`)**
   - Binary floating-point (`Float`) cannot represent base-10 fractions like `0.1` cleanly, causing subtle rounding errors (`0.1 + 0.2 != 0.3`).
   - Storing ₹100.50 as `10050` paise (`Integer`) guarantees exact arithmetic so every group ledger balances to zero.

2. **Database-Level Constraints (`CheckConstraint`, `UniqueConstraint`, `ondelete="CASCADE"`)**
   - Validating in Python alone isn't enough if bugs or direct SQL writes occur; `CheckConstraint("amount_paise > 0")` forces the database itself to reject invalid amounts.
   - `UniqueConstraint("group_id", "user_id")` prevents duplicate memberships, and `ondelete="CASCADE"` automatically cleans up child rows (`group_members`, `expense_splits`) when a parent group or expense is deleted.

3. **SQLAlchemy 2.0 Typed ORM (`DeclarativeBase`, `Mapped`, `mapped_column`)**
   - Using `Mapped[str | None]` and `mapped_column(...)` gives static type checkers and editors exact column types (nullable vs. non-nullable) while generating standard SQL.
   - Because all models use portable SQLAlchemy types, swapping from SQLite to PostgreSQL/Supabase in Week 4 needs zero model rewrites.

4. **Environment Configuration with `pydantic-settings`**
   - Hardcoding secrets (`SECRET_KEY`) or database URLs in code is unsafe and brittle across dev and production.
   - `BaseSettings` automatically reads `.env` locally and real environment variables in cloud hosting (Render/Railway) with type validation.

5. **FastAPI `lifespan` & Request-Scoped Sessions (`get_db`)**
   - `lifespan` replaces older startup decorators to run setup code (like `create_all`) cleanly once when the server boots.
   - `get_db()` uses `yield db` inside `try...finally: db.close()` so every HTTP request gets its own database session that always closes afterward.

---

## 4. 2-Minute Presentation Script

> "Hi, I'm building the **IIT-R Hostel Expense Splitter**—*'Split the bill, not the friendship.'* In Part 1.1, I focused on getting the backend architecture and relational database schema right before building endpoints or UI.
>
> For configuration, I used `pydantic-settings` in `app/config.py` so `DATABASE_URL` and `SECRET_KEY` load from `.env`. Locally it defaults to SQLite (`splitwise.db`), and in `app/database.py` I guarded SQLite-only flags like `check_same_thread=False` and `PRAGMA foreign_keys=ON` behind `DATABASE_URL.startswith('sqlite')`. That means migrating to PostgreSQL on Supabase in Week 4 is just changing one environment variable.
>
> In `app/models.py`, I designed five relational tables using SQLAlchemy 2.0's typed `Mapped` syntax: `users` (including a nullable `upi_id` ready for Week 3 UPI links), `groups` (with a 6-character unique `invite_code`), `group_members` (a many-to-many join table with `ON DELETE CASCADE` and a composite unique constraint), `expenses`, and `expense_splits`.
>
> A key engineering choice was storing all monetary columns (`amount_paise` and `owed_paise`) as **integers** instead of floats, backed by database-level `CheckConstraint`s so non-positive expenses and negative splits are rejected by the database itself. Finally, `app/main.py` initializes the tables cleanly in FastAPI's `lifespan` hook and exposes `GET /health`, with a `pytest` suite verifying both the endpoint and every database constraint."

---

## 5. Interviewer Cross-Questions

1. **Q: Why store money as `Integer` paise instead of `Float` or `Numeric`/`Decimal`?**
   - **A:** `Float` uses IEEE-754 binary fractions, which introduce drift on base-10 decimals (`0.1 + 0.2 != 0.3`). Integer paise (1 rupee = 100 paise) keeps addition and subtraction exact, avoids float comparisons, and works identically across SQLite (which lacks a native fixed-point `DECIMAL` storage class) and PostgreSQL.

2. **Q: Why put `CheckConstraint("amount_paise > 0")` in the database if Pydantic can already validate `gt=0`?**
   - **A:** Pydantic only protects FastAPI HTTP routes. Database constraints enforce **defense in depth**: even if a bug in backend math, a migration script, or another service tries to write `amount_paise = 0` or `-500`, the database raises an `IntegrityError` and blocks corrupt ledger data.

3. **Q: Why did you manually execute `PRAGMA foreign_keys=ON` on SQLite connections?**
   - **A:** Unlike PostgreSQL, SQLite leaves foreign key enforcement **disabled by default** for historical compatibility. Without that pragma, inserting a `GroupMember` pointing to a non-existent `group_id` would silently succeed locally and only break later in production on PostgreSQL.

4. **Q: Why use `ondelete="CASCADE"` on `GroupMember.group_id` and `ExpenseSplit.expense_id`, but `ondelete="RESTRICT"` on `Expense.paid_by_user_id`?**
   - **A:** A `GroupMember` or `ExpenseSplit` has no meaning if its parent `Group` or `Expense` is deleted, so cascading cleans up orphaned child rows automatically. By contrast, deleting a `User` who already paid shared expenses would break group accounting history, so `RESTRICT` prevents accidental deletion of users with financial records.

5. **Q: Why use `invite_code` (6-char unique indexed string) on `groups`?**
   - **A:** In a hostel setting, pasting a 6-character code (like `RJB104`) into a WhatsApp group is much faster than typing every roommate's email manually. Indexing `invite_code` makes joining by code an `O(log N)` lookup while `unique=True` prevents collisions.
