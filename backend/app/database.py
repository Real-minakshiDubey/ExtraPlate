import os

from dotenv import find_dotenv, load_dotenv
from sqlalchemy import URL, create_engine

load_dotenv(find_dotenv())

url = URL.create(
    "postgresql+psycopg",
    username=os.environ["POSTGRES_USER"],
    password=os.environ["POSTGRES_PASSWORD"],
    host="localhost",
    port=5433,
    database=os.environ["POSTGRES_DB"],
)

engine = create_engine(url)