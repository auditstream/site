---
title: Cloud & Poolers
description: Run Auditstream behind PgBouncer, the Neon pooler, Supabase Supavisor and other connection poolers.
section: Operate
order: 7
eyebrow: OPERATE · CLOUD & POOLERS
---

Auditstream needs no sidecar and no replication slot. Apply migrations and run `auditstream verify --fix` on a direct connection, not through the pooler. Keep application traffic on the pooler.

## Connection poolers

| Platform | Transport | Status |
| :--- | :--- | :--- |
| **PgBouncer 1.26**, transaction mode | SQL comment or `set_config` | Tested in CI on PostgreSQL 15–19 |
| **Neon** pooler | SQL comment or `set_config` | Tested |
| **Supabase Supavisor**, transaction mode | SQL comment, `set_config` or the JWT `sub` | Tested; named prepared statements fail with or without Auditstream |
| **AWS RDS Proxy** | SQL comment | Not tested; `set_config` [pins the session](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-pinning.html) |

The results and raw outputs are on [Benchmarks & Limits](/docs/evidence/#poolers-and-postgresql-versions).

> [!WARNING]
> **`set_config` must be transaction-local:** Call `set_config('auditstream.actor', <json>, true)` inside a transaction. With `false`, the actor stays on the pooled connection and leaks into other requests.

- **Supabase:** When the app sends no actor, Auditstream records the `sub` of `request.jwt.claims` (`actor_source = 'jwt'`), so requests through PostgREST and the Supabase clients name the user ([guide](https://github.com/auditstream/auditstream/blob/main/docs/how-to/run-on-neon-and-supabase.md#supabase-jwt-fallback)).
- **Neon and other managed services:** On PostgreSQL 16 and later, a migration role without superuser but with `CREATEROLE` creates the owner role itself.
- **Not supported:** MySQL ([roadmap](/docs/roadmap/#out-of-scope-and-demand-gated)). Aurora DSQL and CockroachDB are in [Limits](/docs/evidence/#limits).

## Roles

The application connects with its own role, listed in `capture.app_roles`. That role must not be a superuser, hold `CREATEROLE`, own an audited table or be a member of the owner role. [Security](/docs/security/) says what the role can do, and what PostgreSQL does not guarantee.
