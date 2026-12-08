---
title: Prisma
description: Attach Auditstream actors to Prisma 7 queries with the official SQL comments plugin, or a transaction-local set_config fallback.
---

`@auditstream/prisma` integrates with Prisma 7's official SQL comments plugin so every awaited query inside an `audit.as()` scope carries the active actor into PostgreSQL triggers — with zero explicit transaction wrapper.

## 1. Generate Prisma migrations

Generate the `auditstream` schema, partitioned history table, and capture triggers directly inside your Prisma migrations directory:

```bash
auditstream init \
  --migrations prisma \
  --table public.invoice \
  --table public.users \
  --exclude public.users.password_hash
```

Apply the generated migration on a direct (non-pooled) PostgreSQL connection via `prisma migrate deploy` or `prisma migrate dev`.

## 2. Install packages

`@auditstream/prisma` targets Prisma `7.1+` (`>=7.1.0 <8`) with a driver adapter such as `@prisma/adapter-pg`:

```bash
pnpm add @auditstream/node @auditstream/prisma @prisma/client@7 @prisma/adapter-pg@7 pg
pnpm add -D prisma@7
```

Name the version of the `prisma` CLI. Without it, npm installs a pre-release of Prisma 8, which has no `prisma generate` and no `prisma migrate deploy`. Prisma 8 is not supported yet.

## 3. Wire `PrismaClient`

Pass `auditstream()` to `comments` on `PrismaClient`, wrap the client with `wrapPrisma()`, then run awaited writes in `audit.as()` (or bind per request with [Next.js](/docs/typescript/nextjs/) or [Hono & Express](/docs/typescript/http/)). Import `PrismaClient` from the `output` directory of your Prisma generator:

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
  {
    type: "ai_agent",
    id: "billing-agent",
    onBehalfOf: { type: "user", id: "usr_42" },
    tenant: "org_acme",
  },
  async () => {
    await db.invoice.update({
      where: { id: "inv_901" },
      data: { status: "paid" },
    });
  },
);
```

> **Why `wrapPrisma()`?** Prisma sends the queries of concurrent transactions that arrive in the same tick together, in the async context of the first one, so a transaction could be recorded with the actor of another request. The plugin throws inside an `audit.as()` scope if the client is not wrapped. The wrapper returns the same client and also covers clients made with `$extends()`.

> [!WARNING]
> **Prepared statement rule:** Never set `statementNameGenerator` on `PrismaPg` when using SQL comments — per-actor comments would allocate a distinct named prepared statement per actor.

> **Raw SQL that ends inside a quote:** Inside `audit.as()`, the plugin throws `AuditstreamError` with code `INVALID_QUERY` when the SQL ends inside a quoted string, quoted identifier, dollar-quoted string or block comment, for example a `$executeRawUnsafe()` statement built by string concatenation. PostgreSQL rejects such SQL, but the comment that Prisma appends would close the open string and run as SQL.

## `set_config` fallback

Where SQL comments may not reach PostgreSQL, use `auditTransaction()` from `@auditstream/prisma`. It sets the current actor with a transaction-local `set_config('auditstream.actor', ..., true)` instead of a comment. Prisma Accelerate is one such setup: [Prisma documents](https://www.prisma.io/docs/orm/prisma-client/observability-and-logging/sql-comments) that comment plugins do not receive the SQL there, so the plugin cannot refuse SQL that ends inside a quote, and Auditstream does not test it.

```ts
import { audit } from "@auditstream/node";
import { auditTransaction } from "@auditstream/prisma";

await audit.as({ type: "user", id: "usr_42" }, async () => {
  await auditTransaction(db, async (tx) => {
    await tx.invoice.update({
      where: { id: "inv_901" },
      data: { status: "paid" },
    });
  });
});
```

## Compatibility

| Requirement | Supported | Notes |
| :--- | :--- | :--- |
| **Prisma** | `7.1+` (`7.x`) | Prisma 6 is unsupported (no SQL comments plugin) |
| **Driver adapters** | `@prisma/adapter-pg` | In CI on PostgreSQL 15–19, directly and through PgBouncer 1.26. Tried once through Neon and Supabase Supavisor; not in CI |
| **Accelerate** | Not tested | `auditTransaction()` does not depend on SQL comments |
| **End-to-end example** | [`examples/next-prisma`](https://github.com/auditstream/auditstream-js/tree/main/examples/next-prisma) | Full Next.js 16 + Prisma 7 reference app |
