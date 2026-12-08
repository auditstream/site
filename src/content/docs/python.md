---
title: Python
description: Attribute PostgreSQL writes from Python with the auditstream-sdk package (psycopg 3, psycopg2, SQLAlchemy and Flask), or from any driver with the standard library.
section: SDKs & Languages
order: 4
eyebrow: SDKS & LANGUAGES · PYTHON
---

<div class="docs-callout-info">
  <strong>Python SDK 0.1:</strong> <a href="https://pypi.org/project/auditstream-sdk/"><code>auditstream-sdk</code></a> on PyPI, imported as <code>auditstream</code>, tags the writes of <code>psycopg</code> 3 (sync and async), <code>psycopg2</code>, SQLAlchemy 2.0 and 2.1 on synchronous engines, and Flask. An async SQLAlchemy engine raises <code>UnsupportedDriverError</code>. <code>asyncpg</code>, FastAPI, Django and the LangGraph/PydanticAI helpers are planned. Capture runs in PostgreSQL triggers, so any other driver, <code>asyncpg</code> included, attributes writes with the standard library, as shown <a href="#without-the-sdk">below</a>.
</div>

## Install

```bash
pip install "auditstream-sdk[psycopg]"
```

The package is `auditstream-sdk` on PyPI and `auditstream` in Python: PyPI refuses the name `auditstream` as too close to an unrelated project. It supports Python 3.11 to 3.14, and its core has no dependencies. The extras are `psycopg`, `sqlalchemy` and `flask`. For `psycopg2` 2.9 or newer, install `psycopg2` or `psycopg2-binary` yourself. The [SDK repository](https://github.com/auditstream/auditstream-python) documents every integration.

## Capture migration with Alembic

With Alembic or Flask-Migrate, `auditstream init` writes the capture migration as an Alembic revision. Run `init` in the directory that holds `alembic.ini` (with Flask-Migrate, the project root that holds `migrations/alembic.ini`), after the audited tables exist:

```bash
auditstream init \
  --migrations alembic \
  --table public.invoice \
  --exclude public.invoice.password_hash \
  --app-role app_user

alembic upgrade head   # or: flask db upgrade
```

- **Where it goes:** `<YYYYMMDDHHMMSS>_auditstream.py` in the versions directory that `alembic.ini` names, with `down_revision` set to the current head. `init` reads the ini and the revisions statically and runs no Python. With several heads, run `alembic merge` first; with several `version_locations`, or Alembic settings in `pyproject.toml`, pass `--out`.
- **How it runs:** The revision runs the same statements as the other formats, one by one in the transaction Alembic opens around `upgrade()`. Apply it on a direct (non-pooled) PostgreSQL connection.
- **Forward only:** `downgrade()` raises, and so does offline `alembic upgrade --sql`. For a SQL script, use `--migrations sql` and `psql` as in [Getting Started](/docs/getting-started/).

When the database's owner, or anyone who can change its or the role's settings, is not trusted, apply it with `PGOPTIONS='-c search_path=pg_catalog,pg_temp'` and set `version_table_schema` in `env.py`, as the [`init` reference](https://github.com/auditstream/auditstream/blob/main/docs/reference/cli/init.md#alembic) explains.

## Actor scopes

Inside `audit.scope`, each statement sent through an `AuditConnection` carries the actor as a trailing SQL comment. A statement that carries a tag is never prepared on the server, so the comment works through PgBouncer in transaction mode:

```python
from auditstream import audit
from auditstream.psycopg import AuditConnection

actor = {
    "type": "ai_agent",
    "id": "billing-agent",
    "onBehalfOf": {"type": "user", "id": "usr_42"},
    "tenant": "org_acme",
}

with AuditConnection.connect(DATABASE_URL, autocommit=True) as conn:
    with audit.scope(actor):
        conn.execute(
            "UPDATE public.invoice SET status = %s WHERE id = %s",
            ("paid", "inv_901"),
        )
```

- **Scopes:** `audit.scope` validates the actor when it opens. It is also an `async with` block and a decorator. A nested scope replaces the outer one until it exits. Work deferred past the block, such as executor tasks, takes the scope with `audit.bind(fn)`.
- **Connections:** `ConnectionPool(dsn, connection_class=AuditConnection)` audits a pool. `AsyncAuditConnection` is the async connection, and `instrument(conn)` audits a connection you already have. With `psycopg2`, use `auditstream.psycopg2.connect(dsn)` or `connection_factory=AuditConnection`.
- **Outside a scope:** statements go out unchanged and record no actor.

## Transaction `set_config`

Some writes run while no tagged statement does: deferred constraint triggers and other writes at `COMMIT`, `WITH HOLD` cursors and server-side cursors. Inside an explicit transaction, `SET_CONFIG_SQL` with `audit.set_config_value()` sets `auditstream.actor` for the rest of the transaction, its `COMMIT` included. It wins over the comment until the transaction ends:

```python
from auditstream import SET_CONFIG_SQL

with AuditConnection.connect(DATABASE_URL, autocommit=True) as conn:
    with conn.transaction():
        with audit.scope({"type": "user", "id": "usr_42", "tenant": "org_acme"}):
            conn.execute(SET_CONFIG_SQL, (audit.set_config_value(),))
            conn.execute(
                "UPDATE public.invoice SET status = %s WHERE id = %s",
                ("paid", "inv_901"),
            )
```

## Application events

Record domain events that are not database writes, such as exports, approvals and logins, with `auditstream.log_event(action, target, data)`. Inside a scope, the call carries the actor like any other statement:

```python
import json

with AuditConnection.connect(DATABASE_URL, autocommit=True) as conn:
    with audit.scope(actor):
        conn.execute(
            "SELECT auditstream.log_event(%s, %s::jsonb, %s::jsonb)",
            (
                "invoice.exported",
                json.dumps({"id": "inv_901"}),
                json.dumps({"format": "pdf"}),
            ),
        )
```

## SQLAlchemy and Flask

- **SQLAlchemy 2.0 and 2.1** (`pip install "auditstream-sdk[sqlalchemy]"`): `instrument_engine(create_engine(...))` from `auditstream.sqlalchemy` tags ORM flushes, Core statements, savepoints and bulk operations on synchronous `psycopg` 3 or `psycopg2` engines, with the scope active when they run. Flush or commit inside the scope. See the [SQLAlchemy guide](https://github.com/auditstream/auditstream-python/blob/main/docs/sqlalchemy.md).
- **Flask** (`pip install "auditstream-sdk[flask]"`): `Auditstream(app, actor=..., sqlalchemy=db)` from `auditstream.flask` runs each request under the actor that your resolver returns, until the end of its response, with Flask-SQLAlchemy and Flask-Migrate. `required=True` answers 401 when the request has no actor. See the [Flask guide](https://github.com/auditstream/auditstream-python/blob/main/docs/flask.md).

## Without the SDK

With a driver that the SDK does not cover yet, attach the actor with the standard library (`json` + `base64`). The examples use `psycopg`.

### Trailing SQL comment by hand

Encode compact actor JSON as unpadded base64url and append `/*auditstream='<tag>'*/` — works on auto-commit writes and stays pooler-safe:

```python
import base64
import json
import psycopg

def audit_comment(actor: dict) -> str:
    raw = json.dumps(
        actor, separators=(",", ":"), ensure_ascii=False
    ).encode("utf-8")
    tag = base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")
    return f" /*auditstream='{tag}'*/"

actor = {
    "type": "ai_agent",
    "id": "billing-agent",
    "onBehalfOf": {"type": "user", "id": "usr_42"},
    "tenant": "org_acme",
}

with psycopg.connect(DATABASE_URL) as conn:
    conn.execute(
        "UPDATE public.invoice SET status = %s WHERE id = %s"
        + audit_comment(actor),
        ("paid", "inv_901"),
        prepare=False,
    )
```

Always pass `prepare=False`. A statement that carries a tag must never be prepared on the server, where a named prepared statement would keep one actor's tag for later calls.

### Transaction `set_config` by hand

Inside an explicit transaction (or when keeping named prepared statements), set `auditstream.actor` with `is_local = true` so PostgreSQL clears it on commit or rollback:

```python
import json
import psycopg

actor_json = json.dumps(
    {"type": "user", "id": "usr_42", "tenant": "org_acme"},
    separators=(",", ":"),
)

with psycopg.connect(DATABASE_URL) as conn:
    with conn.transaction():
        conn.execute(
            "SELECT set_config('auditstream.actor', %s, true)",
            (actor_json,),
        )
        conn.execute(
            "UPDATE public.invoice SET status = %s WHERE id = %s",
            ("paid", "inv_901"),
        )
```
