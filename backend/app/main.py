from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import models  # noqa: F401 - register ORM models on Base.metadata before create_all
from app.database import Base, engine
from app.schemas import HealthResponse


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="IIT-R Hostel Expense Splitter",
    description="Split the bill, not the friendship.",
    version="0.1.0",
    lifespan=lifespan,
)


@app.get("/health", response_model=HealthResponse, tags=["Health"])
def health_check():
    return HealthResponse(status="ok")
