import os
os.environ["DATABASE_URL"] = "sqlite:///./test.db"  # harus sebelum import app

import pytest  # noqa: E402
from app.database import Base, engine  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    engine.dispose()
