import os

os.environ["POSTGRES_DB"] = "extraplate_test"  # app import se PEHLE

import pytest

from app.database import engine
from app.models import Base


@pytest.fixture(autouse=True)
def clean_db():
    assert engine.url.database.endswith("_test")  # safety check
    from app.auth import _failed_logins
    _failed_logins.clear()
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield