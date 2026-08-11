import os
from datetime import timedelta
from urllib.parse import quote_plus


def _build_db_uri():
    # Railway MySQL plugin exposes MYSQL_URL / MYSQL_PUBLIC_URL, or individual
    # MYSQLHOST / MYSQLPORT / MYSQLUSER / MYSQLPASSWORD / MYSQLDATABASE vars.
    # We support either a full DATABASE_URL or the individual pieces.
    url = os.environ.get("DATABASE_URL") or os.environ.get("MYSQL_URL")
    if url:
        # Normalize mysql:// -> mysql+pymysql://
        if url.startswith("mysql://"):
            url = url.replace("mysql://", "mysql+pymysql://", 1)
        return url

    host = os.environ.get("MYSQLHOST", "localhost")
    port = os.environ.get("MYSQLPORT", "3306")
    user = quote_plus(os.environ.get("MYSQLUSER", "root"))
    password = quote_plus(os.environ.get("MYSQLPASSWORD", ""))
    database = os.environ.get("MYSQLDATABASE", "team_task_manager")
    return f"mysql+pymysql://{user}:{password}@{host}:{port}/{database}"


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-change-me")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", "dev-jwt-secret-change-me")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(days=7)

    SQLALCHEMY_DATABASE_URI = _build_db_uri()
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True, "pool_recycle": 280}
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "*")
