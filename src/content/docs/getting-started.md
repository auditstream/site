---
title: Getting Started
description: See a change recorded with its actor, then install the CLI and wire your application.
section: Get Started
order: 2
eyebrow: GET STARTED · QUICKSTART
---

First check that your stack is in the [compatibility table](/docs/#compatibility).

## 1. See it in one minute

You need Docker and Git. `docker compose up` starts PostgreSQL, audits a sample `public.invoice` table, writes as a user and as an AI agent acting for that user, and prints the history:

```bash
git clone https://github.com/auditstream/auditstream && cd auditstream
docker compose up --abort-on-container-exit --exit-code-from quickstart
docker compose down -v
```

Each change names its actor: `user:usr_42` for the insert, `ai_agent:billing-agent for user:usr_42` for the update. If port `5432` is in use, prefix `docker compose up` with `AUDITSTREAM_PG_PORT=55432`.

## 2. Install the CLI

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

Windows PowerShell:

```powershell
$url = "https://github.com/auditstream/auditstream/releases" +
  "/latest/download/auditstream-installer.ps1"
powershell -ExecutionPolicy Bypass -c "irm $url | iex"
```

Docker (linux/amd64 and linux/arm64):

```bash
docker run --rm ghcr.io/auditstream/auditstream:latest --version
```

To build from source, see the [README](https://github.com/auditstream/auditstream#install).

## 3. Add it to your project

The CLI connects to the database named in `AUDITSTREAM_DATABASE_URL` or `--database-url`. `init` reads your tables and writes a capture migration for Prisma, Drizzle, plain SQL or [Alembic](/docs/python/#capture-migration-with-alembic). List secret columns with `--exclude`, so they are never stored:

```bash
auditstream init \
  --migrations prisma \
  --table public.invoice \
  --table public.users \
  --exclude public.users.password_hash
```

Apply the migration with your migration tool on a direct connection, not through a pooler. Nothing is captured until then. [How Capture Works](/docs/capture/) describes what it installs.

Then schedule `auditstream verify --fix` on a direct connection at least once a month, for example [from CI](https://github.com/auditstream/auditstream/blob/main/docs/how-to/verify-in-ci.md#maintain-monthly-partitions-automatically). It creates the next monthly partitions.

## 4. Wire your application

With Prisma, install the core package and the adapter:

```bash
pnpm add @auditstream/node @auditstream/prisma @prisma/client@7 @prisma/adapter-pg@7 pg
pnpm add -D prisma@7
```

Pass `auditstream()` to `comments`, wrap the client with `wrapPrisma()`, and await every query inside `audit.as(actor, fn)`:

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

Never set `statementNameGenerator` on `PrismaPg`. Other stacks: [Drizzle](/docs/typescript/drizzle/), [Next.js](/docs/typescript/nextjs/), [Hono & Express](/docs/typescript/http/), [Python](/docs/python/), [Plain SQL](/docs/plain-sql/).

## 5. Check it worked

```bash
# Triggers and partitions are in place
auditstream verify

# Recent changes, with their actors
auditstream history --table public.invoice --limit 20
```

Each change shows its actor. An actor of `-` means the write carried none: run it inside `audit.as()` and await it. To stream the history out, see [`export`](/docs/cli/#export-events).

## Run the demo by hand

With Docker, `psql` and the CLI, you can run each part of the demo yourself. The application role writes as a user, then as an AI agent, and cannot change the history:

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

The history, newest first (time, table and record columns left out):

```text
OP      ACTOR                                   ACTOR_SOURCE  CHANGED
UPDATE  ai_agent:billing-agent for user:usr_42  comment       status
INSERT  user:usr_42                             comment       -
```

`--format json` shows the full rows. `password_hash` is not in them:

```bash
auditstream --database-url "$DB" \
  history --table public.invoice --record-id 1 --format json
```
