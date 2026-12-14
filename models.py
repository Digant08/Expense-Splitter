from datetime import datetime
from sqlmodel import SQLModel, Field


class User(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str
    email: str = Field(unique=True)
    password_hash: str


class Group(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str
    created_by: int = Field(foreign_key="user.id")
    created_at: datetime = Field(default_factory=datetime.now)


class Membership(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id")
    group_id: int = Field(foreign_key="group.id")


class Expense(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    payer_id: int = Field(foreign_key="user.id")
    group_id: int = Field(foreign_key="group.id")
    amount_paise: int
    description: str
    created_at: datetime = Field(default_factory=datetime.now)


class Split(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    expense_id: int = Field(foreign_key="expense.id")
    user_id: int = Field(foreign_key="user.id")
    share_paise: int


class Settlement(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    group_id: int = Field(foreign_key="group.id")
    from_user_id: int = Field(foreign_key="user.id")
    to_user_id: int = Field(foreign_key="user.id")
    amount_paise: int
    created_at: datetime = Field(default_factory=datetime.now)
