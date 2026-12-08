---
title: Status & roadmap
description: What Auditstream supports today, what comes next, and what is not planned.
section: Reference
order: 12
eyebrow: REFERENCE · STATUS
---

Auditstream is not at 1.0 yet: a minor release can change an API. Each linked issue holds the design and the live status.

## Now

- PostgreSQL 15 to 19, with triggers that the [CLI](/docs/cli/) generates and checks.
- Migrations for Prisma, Drizzle, plain SQL and Alembic, including Flask-Migrate.
- The [TypeScript SDK](/docs/typescript/): `@auditstream/node`, `@auditstream/prisma` and `@auditstream/drizzle`.
- The [Python SDK](/docs/python/), `auditstream-sdk`: the core package, SQLAlchemy on psycopg 3 or psycopg2 (synchronous engines), and Flask.
- Any other client that follows the [wire format](/docs/contract/) ([Plain SQL](/docs/plain-sql/)).
- A GitHub Action that installs the CLI for `verify` in CI.

Changelogs: [engine](https://github.com/auditstream/auditstream/releases), [TypeScript](https://github.com/auditstream/auditstream-js/releases), [Python](https://github.com/auditstream/auditstream-python/blob/main/CHANGELOG.md). After a CLI upgrade, run `auditstream init` again.

<div id="v03-immutable-archiving-and-verification" class="anchor-alias"></div>
<div id="v04-python-sdk-and-siem-export" class="anchor-alias"></div>

## Next

Roughly in this order; the [milestones](https://github.com/auditstream/auditstream/milestones) show progress.

- **Retention:** `auditstream prune` drops monthly partitions once they are exported ([#145](https://github.com/auditstream/auditstream/issues/145)).
- **Agent attribution:** trace IDs, and delegation that keeps the human behind an agent ([#146](https://github.com/auditstream/auditstream/issues/146), [auditstream-js#88](https://github.com/auditstream/auditstream-js/issues/88)).
- **Signed archives:** export to WORM storage such as S3 Object Lock, with manifests you verify offline; redaction of nested keys and `record_id` ([#112](https://github.com/auditstream/auditstream/issues/112)).
- **Python:** async SQLAlchemy with FastAPI, then Django, then LangGraph and PydanticAI helpers ([#285](https://github.com/auditstream/auditstream/issues/285)).
- **SIEM export:** an OCSF mapping and an HTTP sink ([#286](https://github.com/auditstream/auditstream/issues/286)).
- **Toward 1.0:** upgrade migrations, failover tests and a frozen spec ([#287](https://github.com/auditstream/auditstream/issues/287)).

<div id="out-of-scope-and-demand-gated" class="anchor-alias"></div>

## Not planned

### Out of scope

These would weaken how the history is protected.

- **Read-only MCP server:** it exposes row images to prompt injection. Today: `auditstream history --format json --omit-payload`.
- **React UI package:** it moves audit rows toward browsers. Today: [`audit.query()` behind your API](/docs/typescript/activity-feed/).
- **Hash chains in PostgreSQL:** a superuser can rewrite them too, and they serialize writes. Today: export to WORM storage.

### Waiting for demand

[Tell us](https://github.com/auditstream/auditstream/discussions) if you need one of these.

- **MySQL and MariaDB:** no statement triggers, and cascaded foreign-key changes skip triggers.
- **Capture from the WAL:** the WAL does not carry the actor, and reading it needs a daemon.
- **Go SDK:** today, use [Plain SQL](/docs/plain-sql/).
- **Parquet output:** it would bloat the binary. Today: convert JSON Lines with DuckDB.
- **HMAC pseudonymization** ([#114](https://github.com/auditstream/auditstream/issues/114)): pseudonyms stay personal data while the key exists. Today: redaction.
- **Crates on crates.io, sink plugins, a built-in AWS KMS client:** they would freeze internal APIs or bloat the binary.

## Help

Ask in [Discussions](https://github.com/auditstream/auditstream/discussions). Report bugs in the issues of the [engine](https://github.com/auditstream/auditstream/issues), [TypeScript](https://github.com/auditstream/auditstream-js/issues) or [Python](https://github.com/auditstream/auditstream-python/issues) repository, and vulnerabilities through the [security policy](https://github.com/auditstream/auditstream/security/policy).
