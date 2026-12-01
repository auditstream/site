---
title: Hono & Express
description: Attribute PostgreSQL audit trails in Hono and Express apps by binding the request actor once at your HTTP boundary with @auditstream/node.
section: SDKs & Languages
parent: typescript
order: 3.4
eyebrow: TYPESCRIPT · HONO & EXPRESS
---

Auditstream is an open-source database audit trail engine written in Rust. Its CLI generates PostgreSQL triggers that record who changed which row, with before and after values; `@auditstream/node` is a pure-ESM TypeScript package that binds the request actor (a signed-in user, API key, service, or AI agent) once per request so your database adapter tags downstream SQL with it.

## Before you start

> **Requirements:** PostgreSQL 15–19 (the only supported database) · ESM-only SDK · Node.js 22.12+. The Hono middleware and the database adapters also run on Bun, Deno and Cloudflare Workers (`nodejs_als` flag or compatibility date `>= 2026-08-04`).

1. **Generate and apply the capture migration.** Install the [`auditstream` CLI](/docs/getting-started/), run `auditstream init` for the tables you want to audit (use `--exclude` for secret columns such as `password_hash`), apply the generated migration on a direct (non-pooled) connection with Prisma Migrate, Drizzle Kit over `pg` or `postgres.js`, or `psql` (the `sql` format has its own `BEGIN` and `COMMIT`), then run `auditstream verify`. `auditstream init` only writes migration files and `auditstream.toml`; nothing is captured until the migration is applied, and `auditstream verify` checks PostgreSQL triggers and schema health (not app-layer attribution). Do not use Drizzle's Neon HTTP migrator: it [runs each statement on its own](https://github.com/drizzle-team/drizzle-orm/blob/main/drizzle-orm/src/neon-http/migrator.ts), so a failure leaves part of the migration.
2. **Install the SDK and your database adapter.**

```bash
pnpm add @auditstream/node @auditstream/drizzle   # or @auditstream/prisma
```

3. **Wire one database adapter.** Middleware only opens the actor scope; the adapter attaches it to each query. Configure [Drizzle](/docs/typescript/drizzle/) (`wrapPgPool` from `@auditstream/drizzle/pg`, `wrapPostgresJs` from `@auditstream/drizzle/postgres-js`, `wrapNeonHttp` from `@auditstream/drizzle/neon-http`, or Drizzle 1.x `auditComment()`), [Prisma 7.1+](/docs/typescript/prisma/) (`wrapPrisma()` with `comments: [auditstream()]`), or `tagSql()` from `@auditstream/node` for [plain SQL drivers](/docs/plain-sql/). Without an adapter, audited writes are still captured, but with `actor = NULL`.
4. **Register the middleware after authentication.** Mount `auditstream()` below your authentication middleware on the same routes (shown below) so every downstream write runs inside an isolated `AsyncLocalStorage.run()` scope.

## Hono

Register `@auditstream/node/hono` **after** your authentication middleware on the routes it protects (runs on Node.js, Bun, Deno, and Cloudflare Workers with `nodejs_als` or compatibility date `>= 2026-08-04`):

```ts
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { jwt, type JwtVariables } from "hono/jwt";
import { AuditstreamError, safeRequestId } from "@auditstream/node";
import { auditstream } from "@auditstream/node/hono";

type AppEnv = { Variables: JwtVariables<{ sub?: unknown } | undefined> };
const app = new Hono<AppEnv>();

// 1. Verify authentication first on protected routes
app.use("/api/*", jwt({ secret: process.env.JWT_SECRET!, alg: "HS256" }));

// 2. Bind the verified actor for all downstream database writes
app.use(
  "/api/*",
  auditstream<AppEnv>({
    required: true, // deny the request when no actor is resolved
    actor: (c) => {
      const rawSub = c.get("jwtPayload")?.sub;
      const sub = typeof rawSub === "string" ? rawSub.trim() : "";
      return sub.length > 0 ? { type: "user", id: sub } : undefined;
    },
    context: (c) => ({
      requestId: safeRequestId(c.req.header("x-request-id")),
      source: "api",
    }),
  }),
);

// 3. Answer denied requests
app.onError((error, c) => {
  if (error instanceof AuditstreamError && error.code === "INVALID_ACTOR") {
    return c.json({ error: "unauthorized" }, 401);
  }
  if (error instanceof HTTPException) {
    return error.getResponse(); // keeps the 401 of jwt()
  }
  console.error(error);
  return c.json({ error: "internal error" }, 500);
});
```

- **Middleware order matters:** Mounting `auditstream()` *before* authentication (or on `"*"` while `jwt()` runs on `"/api/*"`) records `actor = NULL` and skips `context`. With `required: true` the request is denied instead: the route does not run and `onError` receives an `AuditstreamError` with the code `INVALID_ACTOR`. Leave it out on routes that also serve anonymous requests.
- **Type the resolvers:** Pass your `Env` (`auditstream<AppEnv>`), or wrap with `createFactory<AppEnv>().createMiddleware(...)`. Without it, `c.get("typo")` compiles, returns `undefined`, and the request has no actor.
- **Opaque IDs only:** Ensure `sub` is an opaque identifier rather than an email address or PII — trailing SQL comments appear in `pg_stat_activity` and PostgreSQL logs.
- **Other auth providers & `async` resolvers:** Using Better Auth, Clerk, Supabase, or custom session middleware? `actor` may be `async` (for example `async (c) => { ... }`) or read any verified `c.get(...)` variable set by upstream middleware.
- **Full example:** See the runnable [Hono + Drizzle demo](https://github.com/auditstream/auditstream-js/tree/main/examples/hono-drizzle) in the SDK monorepo for pool wrapping, migrations, and transaction savepoints (it uses a demo-only `x-demo-user` header for local `curl` testing — replace it with verified authentication in production).

## Express

Register `@auditstream/node/express` **after** your session or JWT middleware populates `req.user`:

```ts
import express, { type ErrorRequestHandler, type Request } from "express";
import { AuditstreamError, safeRequestId } from "@auditstream/node";
import { auditstream } from "@auditstream/node/express";
import { authMiddleware } from "./auth";

interface AuthedRequest extends Request {
  user?: { id?: string | number };
}

const app = express();

// 1. Verify authentication first
app.use("/api", authMiddleware);

// 2. Bind the verified actor for all downstream database writes
app.use(
  "/api",
  auditstream<AuthedRequest>({
    required: true, // deny the request when no actor is resolved
    actor: (req) => {
      const rawId = req.user?.id;
      const id =
        typeof rawId === "number"
          ? String(rawId)
          : typeof rawId === "string"
            ? rawId.trim()
            : "";
      return id.length > 0 ? { type: "user", id } : undefined;
    },
    context: (req) => ({
      requestId: safeRequestId(req.header("x-request-id")),
      source: "api",
    }),
  }),
);

// 3. After your routes, answer denied requests
const onError: ErrorRequestHandler = (error, _req, res, next) => {
  if (!res.headersSent && error instanceof AuditstreamError && error.code === "INVALID_ACTOR") {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  next(error);
};
app.use(onError);
```

- **Identity in `res.locals`:** Resolvers also receive `res`. Pass a second type: `auditstream<Request, AuthLocals>({ actor: (_req, res) => ... })`.
- **Denying a request:** Auditstream does not replace your auth middleware. `required: true` stops a request that has no actor. To stop any other request, throw or reject: the error goes to your Express error handler and the route does not run. A complete response from a resolver, such as `res.status(401).json(...)`, also stops it. A response that finishes later (`res.render()` with an asynchronous engine, `res.sendFile()`, a stream) is not detected, and the route runs.
- **Error handlers:** An error thrown after a response still reaches them, so check `res.headersSent`.
- **Timeouts:** The route does not run when the response ended while the resolvers ran.

## Request context & validation

`context` is optional and is only invoked when `actor` returns an `Actor`.

> **Validate actor and context values:** `actor` (`id`, `tenant`, `onBehalfOf`) and `context` (`requestId`, `source`, opt-in `ip` and `userAgent`) share one **512-byte serialized UTF-8 JSON limit** and reject NUL (`\u0000`) or unpaired UTF-16 surrogates. Violating those rules throws `AuditstreamError` (`INVALID_ACTOR`, `INVALID_CONTEXT`, or `PAYLOAD_TOO_LARGE`) before route handlers run, which answers **HTTP 500** unless your error handler maps the code. `safeRequestId()` returns a request ID with 1 to 64 characters from `A-Z a-z 0-9 . _ -` and `undefined` otherwise, without truncating; bound any other client header yourself (and overwrite `x-request-id` at a trusted proxy/gateway if relied on for correlation), and map long federated OIDC/SAML `sub` claims to internal opaque IDs so `actor` + `context` stays well under 512 bytes.

## Public & nested scopes

- **Returning `undefined`:** Without `required`, public or unauthenticated routes stay untagged — PostgreSQL still captures any audited write with `actor = NULL` and `db_user = session_user`.
- **Overriding inside a request:** Calling [`audit.as(agentActor, fn)`](/docs/typescript/#scope-binding-auditas) from `@auditstream/node` inside a route handler temporarily replaces the entire outer scope for that callback (for example, attributing an AI tool call `onBehalfOf` the signed-in user) and restores the outer request scope automatically when it resolves. Pass `{ context: audit.current()?.context }` to preserve `requestId` and `source`, copy `tenant` onto `agentActor` if needed, and keep `onBehalfOf` strictly one level deep.

## Verify attribution

After sending an authenticated write request, confirm `actor` is populated (not `NULL`) with the CLI — and assert `actor IS NOT NULL` in your integration tests:

```bash
auditstream history --table public.invoice --limit 10
```
