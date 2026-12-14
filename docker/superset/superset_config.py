import os

from sqlalchemy.engine import URL

SECRET_KEY = os.environ["SUPERSET_SECRET_KEY"]
if len(SECRET_KEY) < 32:
    raise RuntimeError("Preencha SUPERSET_SECRET_KEY com pelo menos 32 caracteres.")

SQLALCHEMY_DATABASE_URI = URL.create(
    "postgresql+psycopg2",
    username="ficdev_superset",
    password=os.environ["SUPERSET_DB_PASSWORD"],
    host="postgres",
    port=5432,
    database="ficdev_superset",
).render_as_string(hide_password=False)
