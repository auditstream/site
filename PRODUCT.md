# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Backend engineers, platform and database engineers, and engineering leads running PostgreSQL 15–19 in production — especially teams using TypeScript/Node.js (Prisma 7, Drizzle, Hono, Express, Next.js) and teams deploying AI agents that mutate data on behalf of end users (`onBehalfOf`). Their job is to ship a durable, tamper-resistant audit trail for compliance (SOC 2, ISO, financial auditability) and incident forensics without standing up a 24/7 CDC daemon or logical replication slot.

## Product Purpose

Auditstream is an open-source database audit trail engine written in Rust (`auditstream`) paired with thin ESM-only TypeScript actor adapters (`auditstream-js`: `@auditstream/node`, `@auditstream/prisma`, `@auditstream/drizzle`).

The system separates actor attribution from database capture:
- Application adapters never write audit rows; they attach the acting identity to each SQL query as an unpadded base64url trailing `sqlcommenter` tag (or transaction-local `set_config` fallback).
- Generated PostgreSQL `SECURITY DEFINER` triggers record structured `before` and `after` JSONB row images, `changed` column arrays, actor metadata, and `xid8` transaction IDs into a monthly-partitioned table (`auditstream.changes`) inside the same transaction.
- The single static Rust CLI handles migration generation (`init`), trigger and partition drift detection in CI (`verify` / `verify --fix`), schema inspection (`status`), terminal history queries (`history`), and pull-based lossless batch export (`export`).

Success means a team can go from zero audit trail to verified, pool-safe, tamper-resistant PostgreSQL change history in minutes with zero new always-on infrastructure.

## Positioning

Open-source audit trail engine for PostgreSQL, written in Rust. Zero daemons, pooler-safe actors, and tamper-resistant diffs.

Lead public copy with that positioning. PostgreSQL is the only engine, but never the headline: the H1 stays about the outcome, and the line under it names PostgreSQL so that a reader confirms the stack fits in the first screen. It is always spelled "PostgreSQL" (never "Postgres" or "PG") in visible text.

Differentiators:
- **Zero always-on infrastructure:** No 24/7 consumer daemon, no `wal_level = logical`, no `REPLICA IDENTITY FULL`, and no stalled WAL replication slot risking disk exhaustion. One scheduled `auditstream verify --fix` per month creates the partitions.
- **Pool-safe human and AI-agent attribution:** Unpadded base64url trailing SQL comments carry humans, API keys, services, and AI agents (`onBehalfOf` nested actor, one level deep) through transaction-mode poolers (tested on PgBouncer, Supavisor and Neon; RDS Proxy is not tested) and without breaking out of SQL comments.
- **Tamper resistance enforced by PostgreSQL itself:** `auditstream.changes` is owned by a dedicated `NOLOGIN` role per database, written exclusively by `SECURITY DEFINER` triggers, and granted `SELECT`-only to the roles in `capture.app_roles` so `INSERT`, `UPDATE`, and `DELETE` tamper attempts fail with PostgreSQL `42501`.
- **Lossless pull-based export without a daemon:** `auditstream export` reads committed windows bounded by `xact_id >= cursor AND xact_id < pg_snapshot_xmin(pg_current_snapshot())`, flushing to JSON Lines or CSV before acknowledging the cursor — eliminating the missed-row bug inherent in naive `id > last_id` polling.
- **Direct SQL and migration coverage:** Because capture lives in PostgreSQL triggers, out-of-band SQL edits and migrations are captured automatically with `session_user`.

## Operating Context

- **Evaluation surface:** `auditstream.dev` — calm static Astro site in a light theme (default) and a dark theme that the reader can choose, with a single Retina CSS/SVG capture visual and lazy Pagefind client-side documentation search.
- **Database environments:** PostgreSQL 15 through 19 (self-hosted, Docker, Neon, Supabase Supavisor, PgBouncer 1.26 transaction mode).
- **Application stacks:** TypeScript ESM on Node.js 22.12+, Bun, Deno, and Cloudflare Workers (`nodejs_als`); Prisma 7.1+ (`@prisma/adapter-pg` + SQL comments plugin); Drizzle 0.45.2+ and 1.0 release candidate driver wrappers and `auditComment()`; Hono, Express, and Next.js 16 route/action wrappers.
- **Day-2 rituals:** Generating migrations (`auditstream init --migrations prisma|drizzle|sql`), gating CI deployments (`auditstream verify --format json`), pre-creating future monthly partitions (`auditstream verify --fix`), inspecting record diffs (`auditstream history`), and scheduled or on-demand exports (`auditstream export --format jsonl|csv --cursor-file ...`) with optional export-time field redaction.

## Capabilities and Constraints

- **Supported databases:** PostgreSQL 15–19 (verified identically across 15.20, 16.15, 17.12, 18.7, and 19.0). PostgreSQL 14 is EOL and unsupported.
- **Trigger strategy:** Statement-level `INSERT` and `DELETE` (`REFERENCING NEW/OLD TABLE`), row-level `UPDATE` (no-op writes are skipped inside the function), and statement-level `TRUNCATE`. Excluded columns (such as `password_hash`) are stripped before storage; updates touching only excluded columns record nothing.
- **Contract (`spec` v0.2):** Actor `type` MUST be `user | api_key | ai_agent | service | system`; `id` MUST be present; `onBehalfOf` MAY nest one actor one level deep; serialized actor + context JSON MUST NOT exceed 512 bytes (`<= 683` unpadded base64url chars); IDs-only by default (no names, emails, or IPs in SQL comments); malformed payloads NEVER abort the application write (`actor = NULL`, `actor_source = 'invalid'`).
- **Actor resolution precedence:** `1. set_config('auditstream.actor')` (explicit transaction override) → `2. /*auditstream='…'*/` trailing SQL comment → `3. request.jwt.claims` `sub` (Supabase/PostgREST) → `4. NULL` actor (`db_user = session_user`).
- **Distribution & supply chain:** Single static Rust binary (`unsafe_code = forbid`) distributed via shell/PowerShell installers, Homebrew (`auditstream/tap/auditstream`), npm (`auditstream`), and multi-arch distroless Docker (`ghcr.io/auditstream/auditstream`); SLSA provenance attested, SonarCloud A, MIT license (no CLA, no DCO).
- **Honest limits & deferred scope:**
  - Single-statement bulk `UPDATE` is captured row by row to preserve primary-key correlation; `/docs/benchmarks/` has the measured rate.
  - Aurora DSQL is unsupported (no triggers). CockroachDB is unsupported and not tested.
  - Prisma Accelerate is not tested; callers use `auditTransaction()` (`set_config` fallback).
  - AWS RDS Proxy is not tested.
  - Planned, demand-gated and excluded work is in `/docs/roadmap/`. The MCP server is a non-goal.

## Brand Commitments

- **Name:** `Auditstream` (`auditstream`, `auditstream.dev`).
- **Voice:** Technical, direct, calm, and evidence-first. State exact measurements, hardware/software context, and honest engineering limits; avoid marketing hyperbole and walls of prose.
- **Existing identity asset:** Three-bar architectural ledger-and-conduit mark (`public/favicon.svg`, `src/components/BrandMark.astro`).
- **Zero fabricated proof:** Never invent customer logos, testimonials, enterprise case studies, or pricing tiers.

## Evidence on Hand

- **Measurements:** `/docs/benchmarks/` (`src/content/docs/benchmarks.md`) is the source of every benchmark figure of the site. Each figure there links to raw output that is committed in `auditstream/bench/results` or `auditstream-js/bench/results`, with the command that produced it. Do not copy figures into this file.
- **Facts about versions, files and links:** `scripts/check-facts.mjs` checks them in CI against the released versions, and CI runs the snippets, the quick starts and the install commands of the pages.
- **Absences (must not be fabricated):** No named customer testimonials, production company logos, third-party press quotes, or commercial pricing plans exist.

## Product Principles

1. **Capture in PostgreSQL, not application code:** Triggers guarantee every mutation — ORM, raw SQL, or migration — enters the ledger atomically inside the same transaction.
2. **Zero mandatory infrastructure:** Never require a background consumer daemon or logical replication slot to ship a reliable audit trail.
3. **Pool safety by construction:** Favor stateless per-statement trailing SQL comments over session-pinning configuration whenever the driver permits.
4. **Evidence over claims:** Pair every performance claim with its method, its raw output, and honest engineering ceilings.
5. **Minimal, fast, and inspectable:** Ship static binaries, zero-bloat ESM adapters, and calm static documentation that loads instantaneously with minimal client JavaScript.

## Accessibility & Inclusion

- Target WCAG 2.1 AA contrast (`>= 4.5:1` normal text, `>= 3:1` large text and UI components) across both the light and the dark palette, including syntax highlighting, diff highlights, and status badges.
- Full keyboard operability: skip-to-content link, roving-tabindex tablists, focus-trapped search modal, keyboard-scrollable tables, and no conflicting bare single-character shortcuts (WCAG 2.1.4).
- Respect `prefers-reduced-motion: reduce` by disabling all keyframe animations and showing the complete settled capture visual at full contrast.
