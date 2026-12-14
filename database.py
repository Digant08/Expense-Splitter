from sqlmodel import SQLModel, create_engine
import models

engine = create_engine("sqlite:///expense_splitter.db")


def create_db():

    SQLModel.metadata.create_all(engine)
