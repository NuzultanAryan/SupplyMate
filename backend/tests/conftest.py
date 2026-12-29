import os
os.environ["DATABASE_URL"] = "sqlite:///./test.db"  # harus sebelum import app
os.environ["GEMINI_API_KEY"] = ""  # tes otomatis selalu memakai Demo Mode deterministik
os.environ["RATE_LIMIT_ENABLED"] = "false"  # tes fungsional tidak terhalang rate limit

import pytest  # noqa: E402
from app.database import Base, engine  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    engine.dispose()
