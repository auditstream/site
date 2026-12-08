---
title: Getting Started
description: Install the CLI, run a local demo, and wire your first application.
section: Get Started
order: 2
eyebrow: GET STARTED · QUICKSTART
---

<div class="docs-meta-pills" aria-label="Current releases">
  <span class="docs-meta-pill"><strong>CLI</strong> v0.2.9</span>
  <span class="docs-meta-pill"><strong>TypeScript SDK</strong> v0.7.4</span>
  <span class="docs-meta-pill"><strong>Python SDK</strong> v0.1.0</span>
</div>

## 1. Install the CLI

Install the prebuilt `auditstream` v0.2.9 binary:

Homebrew (macOS and Linux):

```bash
brew install auditstream/tap/auditstream
```

Shell installer (macOS and Linux):

```bash
REPO="https://github.com/auditstream/auditstream"
curl --proto '=https' --tlsv1.2 -LsSf \
  "$REPO/releases/latest/download/auditstream-installer.sh" | sh
```

npm:

```bash
npm install -g auditstream
```

Docker (linux/amd64 and linux/arm64, distroless, non-root):

```bash
docker run --rm ghcr.io/auditstream/auditstream:latest --version
```

Windows PowerShell:

```powershell
$url = "https://github.com/auditstream/auditstream/releases" +
  "/latest/download/auditstream-installer.ps1"
powershell -ExecutionPolicy Bypass -c "irm $url | iex"
```

Or build from source with Cargo:

```bash
git clone https://github.com/auditstream/auditstream \
  && cd auditstream \
  && cargo install --path crates/auditstream --locked
```

### Single-command Docker Compose starter

With only Docker installed, clone the repository and run one command to boot PostgreSQL, create a sample `public.invoice` table, run `auditstream init` and `auditstream verify`, write human and delegated AI agent changes (skipping excluded `password_hash`), and inspect the captured history:

```bash
git clone https://github.com/auditstream/auditstream && cd auditstream
docker compose up --abort-on-container-exit --exit-code-from quickstart
docker compose down -v
```

If port `5432` is already in use locally, prefix `docker compose up` with `AUDITSTREAM_PG_PORT=55432`.

### Manual local demo

Or run a local demo against PostgreSQL (with `--exclude` PII redaction, an `INSERT`, and an AI-agent `UPDATE` acting `onBehalfOf` a user):

```bash
export DB="postgres://postgres:postgres@127.0.0.1:5432/postgres"
export APP="postgres://app_user:app@127.0.0.1:5432/postgres"

docker run -d --rm --name as-demo \
  -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:18

until psql "$DB" -c "SELECT 1" >/dev/null 2>&1; do sleep 1; done

psql "$DB" -c "CREATE TABLE public.invoice (
  id int PRIMARY KEY, status text NOT NULL, password_hash text
);"

# The application role: not a superuser, owns nothing
psql "$DB" -c "CREATE ROLE app_user LOGIN PASSWORD 'app'" \
  -c "GRANT SELECT, INSERT, UPDATE ON public.invoice TO app_user"

auditstream --database-url "$DB" init --migrations sql \
  --table public.invoice --exclude public.invoice.password_hash \
  --app-role app_user

psql "$DB" -v ON_ERROR_STOP=1 -f migrations/*_auditstream.sql

# 1) INSERT by user:usr_42
#    {"type":"user","id":"usr_42"} -> canonical unpadded base64url
psql "$APP" -c "INSERT INTO public.invoice VALUES (1, 'draft', 'secret')
  /*auditstream='eyJ0eXBlIjoidXNlciIsImlkIjoidXNyXzQyIn0'*/;"

# 2) UPDATE by ai_agent:billing-agent acting onBehalfOf user:usr_42
#    {"type":"ai_agent","id":"billing-agent","onBehalfOf":{"type":"user","id":"usr_42"}}
psql "$APP" -c "UPDATE public.invoice SET status = 'paid' WHERE id = 1
  /*auditstream='eyJ0eXBlIjoiYWlfYWdlbnQiLCJpZCI6ImJpbGxpbmctYWdlbnQiLCJvbkJlaGFsZk9mIjp7InR5cGUiOiJ1c2VyIiwiaWQiOiJ1c3JfNDIifX0'*/;"

auditstream --database-url "$APP" \
  history --table public.invoice --record-id 1

# The application cannot change the history: ERROR:  42501
psql "$APP" -v VERBOSITY=sqlstate -c "DELETE FROM auditstream.changes"
```

Expected output (`password_hash` is stripped before capture; wrapped across two lines for width):

```text
OCCURRED_AT                  OP      TABLE           RECORD_ID
  ACTOR                                   ACTOR_SOURCE  CHANGED

2026-11-24T15:22:05.000000Z  UPDATE  public.invoice  {"id":1}
  ai_agent:billing-agent for user:usr_42  comment       status

2026-11-24T15:22:00.000000Z  INSERT  public.invoice  {"id":1}
  user:usr_42                             comment       -
```

Pass `--format json` to inspect the full `before` and `after` row images (confirming `password_hash` was never captured):

```bash
auditstream --database-url "$DB" \
  history --table public.invoice --record-id 1 --format json
```

### Generate migrations for your project

For Prisma, Drizzle, or Alembic ([Python](/docs/python/#capture-migration-with-alembic)) projects, write migrations directly into your project folder:

```bash
auditstream init \
  --migrations prisma \
  --table public.invoice \
  --table public.users \
  --exclude public.users.password_hash
```

`auditstream init` generates idempotent Prisma, Drizzle, or SQL migrations, or an Alembic revision, containing:

- **Schema & role:** `auditstream` schema, one `NOLOGIN` owner role per database, and read access to the history plus `log_event()` for the roles in `capture.app_roles` ([Cloud & Security](/docs/cloud-and-security/)).
- **Partitioned history:** Monthly `auditstream.changes` partitions three months ahead plus a `DEFAULT` partition.
- **Indexes:** A BRIN index on `occurred_at` and `changes_record_idx`, a B-tree on a hash of the table and `record_id`, then the schema.
- **Hybrid triggers:** Statement-level INSERT/DELETE triggers, row-level UPDATE triggers, and TRUNCATE triggers.

### Keep the monthly partitions ahead

Auditstream runs no daemon, so one scheduled job is required. `init` creates the partitions of the current month and the next three; `auditstream verify --fix` creates the following ones. Run it at least once a month on a direct connection, from cron or [from CI](https://github.com/auditstream/auditstream/blob/main/docs/how-to/verify-in-ci.md#maintain-monthly-partitions-automatically):

```text
0 6 * * 1 AUDITSTREAM_DATABASE_URL="..." auditstream verify --fix
```

Without it nothing is lost: later events are stored in the `DEFAULT` partition and `verify` fails until you move them.

## 2. Wire an adapter

Install `@auditstream/node` v0.7.4 with your ORM and PostgreSQL driver adapter:

```bash
pnpm add @auditstream/node @auditstream/prisma @prisma/client@7 @prisma/adapter-pg@7 pg
pnpm add -D prisma@7
```

Attach `auditstream()` to `PrismaClient`, wrap the client with `wrapPrisma()`, and run awaited queries in `audit.as(actor, fn)`:

```ts
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { audit } from "@auditstream/node";
import { auditstream, wrapPrisma } from "@auditstream/prisma";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});
const db = wrapPrisma(
  new PrismaClient({
    adapter: new PrismaPg(pool),
    comments: [auditstream()],
  }),
);

await audit.as(
  { type: "user", id: "usr_42", tenant: "org_acme" },
  async () => {
    await db.invoice.update({
      where: { id: "inv_901" },
      data: { status: "paid" },
    });
  },
);
```

Never set `statementNameGenerator` on `PrismaPg` with SQL comments. Using [Drizzle](/docs/typescript/drizzle/), [Next.js](/docs/typescript/nextjs/), [Hono & Express](/docs/typescript/http/), [Python](/docs/python/), or [Plain SQL](/docs/plain-sql/)? Jump straight to your guide, or follow the [Activity Feed (BFF) guide](/docs/typescript/activity-feed/) to expose safe user-facing timelines.

## 3. Verify and export

```bash
# Check for missing/disabled triggers or rows in DEFAULT partition
auditstream verify

# Inspect recent changes and diffs (<schema>.<table>)
auditstream history --table public.invoice --limit 20

# Export batches via the commit-safe xid8 cursor
auditstream export \
  --format jsonl \
  --output audit.jsonl \
  --cursor-file cursor.json
```

## Supported versions

| Dependency | Status | Notes |
| :--- | :--- | :--- |
| **PostgreSQL** | **15–19 (Supported)** | Verified on 15.20, 16.15, 17.12, 18.7, and 19.0 (PostgreSQL 14 EOL 2026-11-12) |
| **MySQL** | [Demand-gated](/docs/roadmap/#out-of-scope-and-demand-gated) | Not supported yet — PostgreSQL 15–19 is the only engine |
| **Node.js** | **22.12+ (Supported)** | Tested on Node 22, 24, and 26; ESM-only TypeScript SDK (`v0.7.4`) |
| **Prisma** | **7.1+ (`7.x`)** | Official SQL comments plugin; Prisma 6 unsupported |
| **Drizzle** | **0.45.2+ and 1.0 release candidates** | `auditComment()` on 1.0; `/pg`, `/postgres-js`, `/neon-http` on both; in CI on the oldest and the newest of each |
| **Python SDK** | Supported (0.1) | [`auditstream-sdk`](https://pypi.org/project/auditstream-sdk/): `psycopg` 3, `psycopg2`, SQLAlchemy 2.0 and 2.1 (synchronous engines), Flask ([Python](/docs/python/)) |
| **Runtimes** | Node, Bun, Deno, Workers | `AsyncLocalStorage.run()` only (Workers: `nodejs_als` or compat ≥ 2026-08-04) |
