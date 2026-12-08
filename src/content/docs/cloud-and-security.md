---
title: Cloud, Poolers & Security
description: Production guidance for PgBouncer, Neon, Supabase, RDS Proxy, Prisma Accelerate, least-privilege roles, and supply-chain security verification.
section: Operate
order: 7
eyebrow: OPERATE · CLOUD & SECURITY
---

Run Auditstream on PostgreSQL 15–19 with zero sidecars or replication slots across managed clouds, poolers, and least-privilege roles.

## Connection poolers

Run migrations and `auditstream verify --fix` on a **direct (non-pooled)** connection; keep application traffic on your pooler.

| Platform | Transport | Operational notes |
| :--- | :--- | :--- |
| **PgBouncer 1.26** (transaction) | Trailing SQL comment | In CI on PostgreSQL 15–19. Stress run with 0.2.5: **4,507,076 tx** at 8× oversubscription (**0 failed**; **0 leaks** in 499,749 that mix `set_config` and no actor on the same connections); **2.3× as many transactions** as with `set_config` ([Benchmarks](/docs/evidence/#pgbouncer-126)). |
| **Neon** (PostgreSQL&nbsp;18.7) | Trailing SQL comment | Run on 2026-12-08 with 0.2.9: 16 and 160 clients, **0 failed, 0 leaks** ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.9/poolers)). Run on 2026-11-30 with 0.2.3: 1,200 clients over at most 774 server sessions, **0 failed, 0 leaks** ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.3/poolers)). Non-superuser `CREATEROLE` migrations create the owner role automatically on PostgreSQL 16+. |
| **Supabase** (PostgreSQL&nbsp;17.12) | Comment or JWT fallback | Supavisor in transaction mode, run on 2026-12-08 with 0.2.9: 16 and 150 clients, **0 failed, 0 leaks** ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.9/poolers)). Run on 2026-11-30 with 0.2.3: 150 clients over at most 16 server sessions, **0 failed, 0 leaks** ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.3/poolers)). Named prepared statements fail on Supavisor with and without Auditstream. The CLI works through it from 0.2.4 on; earlier versions need session mode (port 5432). Without comment/`set_config`, falls back to `request.jwt.claims` `sub` (`actor_source = 'jwt'`). |
| **AWS RDS Proxy** | Trailing SQL comment | **Not tested.** [AWS documents](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-pinning.html) that `set_config(..., true)` pins the session and names no rule about comments for PostgreSQL. A statement over 16 KB pins it in any case. |
| **Prisma Accelerate** | `auditTransaction()` (`set_config`) | **Not tested.** [Prisma documents](https://www.prisma.io/docs/orm/prisma-client/observability-and-logging/sql-comments) that comment plugins do not receive the SQL there, not whether comments reach the database. [Retires on December 1, 2026](https://www.prisma.io/docs/accelerate) for databases outside Prisma Postgres. |

> **Engines not supported:** **MySQL** is [demand-gated](/docs/roadmap/#out-of-scope-and-demand-gated); **Aurora DSQL** [has no triggers](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-postgresql-compatibility-unsupported-features.html); **CockroachDB** is not tested and [has no `TRUNCATE` triggers](https://www.cockroachlabs.com/docs/stable/triggers#known-limitations).

## Tamper resistance

Separating ownership of the history from runtime roles keeps compromised credentials of a least-privilege application role from altering it. The role must not be a superuser, hold `CREATEROLE`, own audited tables or be a member of the owner role:

- **Dedicated `NOLOGIN` owner per database:** a role derived from the database name (or set in `capture.owner_role`) owns the schema, `auditstream.changes`, partitions, and capture functions; nobody logs in as it.
- **Hardened `SECURITY DEFINER`:** Triggers, `resolve_actor()`, and `log_event()` run as the owner role with `SET search_path = pg_catalog, pg_temp`.
- **SELECT-only app role:** List it in `capture.app_roles` and `init` grants history reads and `log_event` execution — never INSERT, UPDATE, DELETE, or TRUNCATE on `auditstream.changes`. Every migration revokes the privileges of roles that are not listed. The grants are:

```sql
GRANT USAGE ON SCHEMA auditstream TO app_user;
GRANT SELECT ON auditstream.changes TO app_user;
GRANT EXECUTE ON FUNCTION auditstream.log_event(text, jsonb, jsonb)
  TO app_user;
```

Capture triggers still fire on audited writes, `history` and `export` work, and direct writes to `auditstream.changes` fail with **`ERROR 42501`** (permission denied).

> **Honest security boundary:** Superusers, owners of audited tables, roles that can act as the owner role, and privileged sessions running `session_replication_role = replica` or `DISABLE TRIGGER` can bypass capture. Keep migration and superuser credentials out of app runtimes and run [`auditstream verify`](/docs/cli/#verify) in CI/cron to catch drift immediately.

### Why external chained manifests instead of in-DB row hashes

Auditstream intentionally does **not** build per-row hot-path hash chains or in-database seals ([ADR-0009](https://github.com/auditstream/auditstream/blob/main/docs/decisions/0009-no-ui-package-or-in-db-partition-sealing.md)):

- **Same trust domain:** Any superuser or owner role administrator who can alter `auditstream.changes` can also recompute every downstream in-DB hash or seal in one transaction, leaving `0` broken links — cryptographic tamper-evidence only starts once a digest crosses an independent trust boundary.
- **Hot-path contention and deadlocks:** Serializing a single chain head under PostgreSQL MVCC collapsed audited write throughput by **61×–152×** and triggered `40P01` deadlocks on deadlock-free SQL in live PostgreSQL 17.12 and 19.0 benchmarks.
- **Breaks retention and privacy workflows:** Row hash chains spanning stored partitions break on routine monthly `DROP TABLE changes_YYYY_MM` retention drops and conflict with LGPD/GDPR data minimization.

Instead, native cryptographic tamper-evidence is planned out-of-band in **v0.3** via immutable WORM storage (such as S3 Object Lock Compliance Mode) paired with CloudTrail-style **chained signed manifests** (`prev_manifest_sha256`, monotonic `chain_seq`, contiguous `(xact_id, id)` bounds, and external Ed25519/ES256 or KMS signatures) and offline verification ([`auditstream#112`](https://github.com/auditstream/auditstream/issues/112) · [Roadmap](/docs/roadmap/#v03-immutable-archiving-and-verification)). Today, you can ship incremental `auditstream export` batches to your own WORM bucket on a short cadence (`10–60 s`) and export `pgAudit` (`ddl, role, misc_set`) off-host to bound the export-lag window (`Δt_export`) and privileged bypass visibility.

## Supply-chain security

Every release runs static analysis, memory-safety enforcement, and provenance checks across both repositories:

| Check | Result | Verification |
| :--- | :--- | :--- |
| **SonarCloud (Engine)** | On 2026-12-02: 0 bugs · 0 vulnerabilities · 0 smells (A/A/A), **95.3%** line coverage | [Engine report](https://sonarcloud.io/project/overview?id=auditstream_auditstream) |
| **SonarCloud (JS SDK)** | On 2026-12-02: 0 bugs · 0 vulnerabilities · 0 smells (A/A/A), **97.5%** line coverage | [JS SDK report](https://sonarcloud.io/project/overview?id=auditstream_auditstream-js) |
| **CodeQL (Rust & TS)** | Passing on `main` across engine and adapter repositories | [Engine](https://github.com/auditstream/auditstream/actions/workflows/github-code-scanning/codeql) · [JS&nbsp;SDK](https://github.com/auditstream/auditstream-js/actions/workflows/github-code-scanning/codeql) |
| **Memory safety** | Workspace-wide `unsafe_code = "forbid"` enforced at compile time | [`Cargo.toml`](https://github.com/auditstream/auditstream/blob/auditstream-v0.2.9/Cargo.toml#L44-L45) |
| **OpenSSF Scorecard** | On 2026-12-02: engine **6.2 / 10**, JS SDK **7.4 / 10** | [Engine](https://scorecard.dev/viewer/?uri=github.com/auditstream/auditstream) · [JS&nbsp;SDK](https://scorecard.dev/viewer/?uri=github.com/auditstream/auditstream-js) |
| **Provenance & Docker** | SLSA Build Attestations, multi-arch (`amd64`/`arm64`) `distroless/static-debian12:nonroot` pinned by SHA-256 (`USER nonroot:nonroot`), npm Sigstore provenance | [Attestations](https://github.com/auditstream/auditstream/attestations) |

> **Vulnerability disclosure:** Report security issues privately via [SECURITY.md](https://github.com/auditstream/auditstream/security/policy) (`security@auditstream.dev`, 3-business-day acknowledgment target).
