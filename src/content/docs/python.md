---
title: Python
description: No native Python SDK yet — attribute PostgreSQL writes from psycopg today using Python's standard library while the native Python SDK is planned.
section: SDKs & Languages
order: 4
eyebrow: SDKS & LANGUAGES · PYTHON
---

<div class="docs-callout-info">
  <strong>No native Python SDK yet:</strong> Dedicated integrations for SQLAlchemy, Flask, FastAPI, LangGraph/PydanticAI, and Django are planned and not released yet. Because capture runs inside PostgreSQL triggers, you can attribute writes from <code>psycopg</code> today using only Python's standard library.
</div>

## Planned Python SDK

Tracked under [`auditstream#285`](https://github.com/auditstream/auditstream/issues/285). The planned SDK mirrors the [TypeScript SDK](/docs/typescript/) thin-adapter design: zero capture logic in Python, `contextvars.ContextVar` isolation, and automatic SQL comment tagging.

- **Core (`auditstream`):** `with audit.as_(actor):` / `async with` scope manager, `audit.delegate()`, plus `audit.log()`, `audit.history()`, and `audit.query()`.
- **SQLAlchemy, `psycopg` 3, `psycopg2` &amp; `asyncpg`:** Trailing SQL comment tagging by default (pooler-safe across PgBouncer, Neon, and Supavisor), plus Django migration support in the CLI (Alembic revisions ship in the CLI since 0.2.7).
- **Flask:** Request lifecycle integration with Flask-SQLAlchemy and Flask-Migrate, attaching the authenticated user to every query of the request.
- **FastAPI, LangGraph/PydanticAI &amp; Django:** Request and agent lifecycle integrations attaching authenticated user and AI agent actors across queries and background tasks.

Integrations ship one at a time, in this order: the core package and conformance; SQLAlchemy 2.x on `psycopg` 3 and `psycopg2`; Flask; async SQLAlchemy on `asyncpg` with FastAPI; Django; then the LangGraph and PydanticAI helpers. Each starts only after the previous one passes the stability gate of [`auditstream#285`](https://github.com/auditstream/auditstream/issues/285).

See the [Roadmap](/docs/roadmap/#v04-python-sdk-and-siem-export) for sequencing, or request a framework on [GitHub Discussions](https://github.com/auditstream/auditstream/discussions).

## Use today (`psycopg`)

Apply the capture migration first, then attach actors using Python's standard library (`json` + `base64`).

### Capture migration with Alembic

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

### Trailing SQL comment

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

Always pass `prepare=False` with per-actor comments so `psycopg` does not cache a distinct prepared statement per actor.

### Transaction `set_config`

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

### Application events

Record non-database domain events (exports, approvals, logins) via `auditstream.log_event(action, target, data)`:

```python
conn.execute(
    "SELECT auditstream.log_event(%s, %s::jsonb, %s::jsonb)"
    + audit_comment(actor),
    (
        "invoice.exported",
        json.dumps({"id": "inv_901"}),
        json.dumps({"format": "pdf"}),
    ),
    prepare=False,
)
```
