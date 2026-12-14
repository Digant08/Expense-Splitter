from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class HealthResponse(BaseModel):
    status: str


class UserCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    upi_id: str | None = Field(default=None, max_length=100)


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    upi_id: str | None
    created_at: datetime

    # Omit password_hash when serializing User ORM rows to JSON.
    model_config = ConfigDict(from_attributes=True)


class GroupCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=255)


class GroupOut(BaseModel):
    id: int
    name: str
    description: str | None
    invite_code: str
    created_by: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExpenseSplitOut(BaseModel):
    id: int
    expense_id: int
    user_id: int
    owed_paise: int

    model_config = ConfigDict(from_attributes=True)


class ExpenseOut(BaseModel):
    id: int
    group_id: int
    paid_by_user_id: int
    description: str
    amount_paise: int
    split_type: str
    created_at: datetime
    splits: list[ExpenseSplitOut] = []

    model_config = ConfigDict(from_attributes=True)
