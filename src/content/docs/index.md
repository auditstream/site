---
title: Overview
description: Database-level audit trails — triggers capture every row change; your application only passes who acted.
section: Get Started
order: 1
eyebrow: GET STARTED · OVERVIEW
---

<div class="docs-meta-pills" aria-label="Current releases">
  <span class="docs-meta-pill"><strong>CLI</strong> v{{cli}}</span>
  <span class="docs-meta-pill"><strong>TypeScript SDK</strong> v{{sdk}}</span>
  <span class="docs-meta-pill"><strong>Python SDK</strong> v{{python}}</span>
</div>

Auditstream is MIT-licensed and pre-1.0: until 1.0, a minor release can break compatibility. The CLI and the SDKs release separately, and the [specification](/docs/contract/) of the wire format they share is versioned on its own, at v{{spec}}.

<div class="docs-steps">
  <div class="docs-step">
    <div class="docs-step-num">01 · Capture</div>
    <div class="docs-step-title">Generate DB triggers</div>
    <div class="docs-step-desc">One CLI command generates <code>auditstream.changes</code> and its capture triggers.</div>
  </div>
  <div class="docs-step">
    <div class="docs-step-num">02 · Attribute</div>
    <div class="docs-step-title">Attach the actor</div>
    <div class="docs-step-desc">Thin SDKs or plain SQL tag outgoing writes with user, service, or AI agent metadata.</div>
  </div>
  <div class="docs-step">
    <div class="docs-step-num">03 · Operate</div>
    <div class="docs-step-title">Verify &amp; export</div>
    <div class="docs-step-desc">Gate CI against trigger drift, inspect diffs in the terminal, and stream lossless batches.</div>
  </div>
</div>

## Where to start

- **Evaluate:** [Comparisons](/docs/compare/), [Benchmarks & Limits](/docs/evidence/), [Security](/docs/security/)
- **Integrate:** [Getting Started](/docs/getting-started/), then [TypeScript](/docs/typescript/), [Python](/docs/python/) or [Plain SQL](/docs/plain-sql/)
- **Operate:** [CLI & day-2 operations](/docs/cli/), [Poolers & roles](/docs/cloud-and-security/#connection-poolers)

## Compatibility

| Stack | Support |
| :--- | :--- |
| **PostgreSQL** | 15–19, each major tested in CI. MySQL is [not supported](/docs/roadmap/#out-of-scope-and-demand-gated). |
| **Poolers** | PgBouncer, Neon and Supabase Supavisor, tested ([details](/docs/cloud-and-security/#connection-poolers)) |
| **Node.js** | 22.12+; also Bun, Deno and Cloudflare Workers |
| **Prisma** | 7.1+ (7.x) |
| **Drizzle** | 0.45.2+ and 1.x |
| **Next.js, Hono, Express** | Next.js 16, Hono 4, Express 4.21+ and 5 |
| **Python** | 3.11–3.14, with psycopg 3, psycopg2, Flask, and SQLAlchemy 2.0 and 2.1 on sync engines |
| **Python, not yet** | The SDK does not tag asyncpg, Django or async SQLAlchemy engines yet; [tag their writes by hand](/docs/python/#without-the-sdk) |
| **Other languages** | Any PostgreSQL driver, with a [SQL comment or `set_config`](/docs/plain-sql/) |
