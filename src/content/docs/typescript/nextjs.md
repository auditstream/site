---
title: Next.js
description: Bind authenticated users and AI agents in Next.js 16 Route Handlers and Server Actions with @auditstream/node/next.
section: SDKs & Languages
parent: typescript
order: 3.3
eyebrow: TYPESCRIPT · NEXT.JS
---

`@auditstream/node/next` provides wrappers for Route Handlers and Server Actions so every awaited [Prisma](/docs/typescript/prisma/) or [Drizzle](/docs/typescript/drizzle/) mutation automatically inherits the verified session actor.

## Install

```bash
pnpm add @auditstream/node
# Plus your ORM adapter (@auditstream/prisma or @auditstream/drizzle)
```

## Configure the actor once

Create the wrappers for your app from the verified session (`@auditstream/node` 0.6.0 or newer):

```ts
// lib/audit.ts
import { safeRequestId } from "@auditstream/node";
import { createAuditAction, createWithAudit } from "@auditstream/node/next";
import { getVerifiedSessionActor } from "@/lib/auth";

export const withAppAudit = createWithAudit({
  required: true, // deny the request when no actor is resolved
  actor: async () => await getVerifiedSessionActor(),
  context: (request) => ({
    requestId: safeRequestId(request.headers.get("x-request-id")),
    source: "next-route",
  }),
});

export const auditAppAction = createAuditAction({
  required: true,
  actor: async () => await getVerifiedSessionActor(),
});
```

## Handlers & Actions

Wrap each Route Handler and Server Action. The request, route context, arguments and result are inferred:

```ts
// app/api/invoices/route.ts
import { withAppAudit } from "@/lib/audit";
import { db } from "@/lib/db";

export const POST = withAppAudit(async (request: Request) => {
  const body = await request.json();
  await db.invoice.update({
    where: { id: body.invoiceId },
    data: { status: "paid" },
  });
  return Response.json({ ok: true });
});
```

```ts
// app/actions.ts
"use server";
import { auditAppAction } from "@/lib/audit";
import { db } from "@/lib/db";

export const approveInvoice = auditAppAction(async (invoiceId: string) => {
  await db.invoice.update({
    where: { id: invoiceId },
    data: { status: "paid" },
  });
});
```

- **Options for one handler:** A second argument replaces single options, for example `withAppAudit(handler, { required: false })` on a public route. `withAudit(handler, options)` and `auditAction(action, options)` take all the options on each call.
- **Denied requests:** With `required: true`, a request with no actor does not run the handler: the wrapper rejects with an `AuditstreamError` with the code `INVALID_ACTOR`. Next.js answers an uncaught error with `500`, so catch it around the call to answer `401`, or check the session first.
- **Server Action arguments come from the client.** Resolve the actor from a verified session, never from them.
- **Typed requests:** Use `createWithAudit<NextRequest>({ ... })` when the resolvers read `NextRequest` properties.

> **Validate client headers:** `safeRequestId()` returns a request ID with 1 to 64 characters from `A-Z a-z 0-9 . _ -` and `undefined` otherwise. Bound any other client-supplied value (such as an opt-in `userAgent`) before placing it in `context`: an empty, malformed or oversized one fails the request with `INVALID_CONTEXT` or `PAYLOAD_TOO_LARGE` (512 bytes for actor and context together).

> **Why not Next.js `proxy`?** Next.js runs `proxy` separately from your render code and tells you [not to rely on shared modules or globals](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) there, so a scope opened in it does not reach Route Handlers or Server Actions. Always bind the verified session in the wrappers.

## Exposing audit feeds safely

When rendering an activity log in a Next.js page or API route, never return raw `audit.query()` or `audit.history()` rows directly to the client. Raw `HistoryEntry` objects include internal PostgreSQL metadata (`db_user`, `xact_id`, `table_oid`, `actor_source`) and full `before`/`after` JSONB payloads.

- Enforce authentication and `tenant` filtering on the server.
- Project each entry into an explicit allowlisted DTO before serialization.
- Follow the copy-paste [Activity Feed (BFF) guide](/docs/typescript/activity-feed/) or inspect the full working integration in [`examples/next-prisma`](https://github.com/auditstream/auditstream-js/tree/main/examples/next-prisma).
