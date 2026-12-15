"""Connections to the eight subject question databases.

Each database holds one subject and class, so the subject and class pick the database.
A small pool is kept per database, so requests reuse connections instead of opening
a new one each time. This keeps the load on the free Supabase plan low.
"""
import os
import threading

from django.conf import settings
from psycopg_pool import ConnectionPool

_pools: dict[str, ConnectionPool] = {}
_lock = threading.Lock()


def _connect_options() -> dict:
    options = {}
    if settings.QUESTION_BANK_SSL_CA:
        options["sslrootcert"] = settings.QUESTION_BANK_SSL_CA
        options["sslmode"] = "verify-full"
    elif os.environ.get("DB_SSL_INSECURE") == "1":
        # Encrypted but certificate not verified. Development only.
        options["sslmode"] = "require"
    return options


def _pool_for(subject: str, cls: str) -> ConnectionPool:
    env_key = settings.QUESTION_BANK_DBS[(subject, cls)]
    with _lock:
        pool = _pools.get(env_key)
        if pool is None:
            url = os.environ.get(env_key)
            if not url:
                raise RuntimeError(f"{env_key} is not set in .env")
            pool = ConnectionPool(
                url,
                kwargs=_connect_options(),
                min_size=0,   # no idle connections kept open when nobody is using the builder
                max_size=2,   # at most two connections per database
                max_idle=600,  # opening a connection takes seconds, so keep it for ten minutes
                timeout=15,
                check=ConnectionPool.check_connection,
                open=True,
            )
            _pools[env_key] = pool
        return pool


def connect_question_db(subject: str, cls: str):
    """Use as: with connect_question_db(subject, cls) as conn: ..."""
    return _pool_for(subject, cls).connection()
