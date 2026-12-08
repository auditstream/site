---
title: Benchmarks & Limits
description: PostgreSQL 19.0 and PgBouncer 1.26 benchmarks of the released CLI, 500k-row CLI timings, Node 26 adapter micro-benchmarks, raw outputs, and honest limits.
section: Reference
order: 10
eyebrow: REFERENCE · BENCHMARKS
---

The engine figures are of CLI 0.2.5, except the 500,000-event run of 0.2.6 (2026-12-02), and the SDK figures are of 0.7.1, measured on 2026-12-01. Every table links to its raw output, and the results of [0.2.5](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.5) and [0.2.6](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.6) have the commands. Each engine run stops at the first failed transaction or missing history row.

<div class="docs-kpis">
  <div class="docs-kpi">
    <div class="docs-kpi-val">−71% to −83%</div>
    <div class="docs-kpi-label">Single-row writes when the CPU is the limit</div>
  </div>
  <div class="docs-kpi">
    <div class="docs-kpi-val">{{bench.pooledTxShort}} tx</div>
    <div class="docs-kpi-label">PgBouncer 1.26 · 0&nbsp;failed · 0&nbsp;leaks in the mixed test</div>
  </div>
  <div class="docs-kpi">
    <div class="docs-kpi-val">{{bench.lookup}}</div>
    <div class="docs-kpi-label">Lookup in 500k events · {{bench.lookupQps}} QPS</div>
  </div>
  <div class="docs-kpi">
    <div class="docs-kpi-val">{{bench.bulkUpdate}}</div>
    <div class="docs-kpi-label">Bulk UPDATE, captured row by row</div>
  </div>
</div>

## Engine benchmarks

<dl class="docs-spec-grid" aria-label="Benchmark environment">
  <div class="docs-spec-item">
    <dt>Host &amp; Run Date</dt>
    <dd>
      <strong>AMD Ryzen 9 9950X3D · 2026-12-01</strong>
      <span>8 CPUs (Linux) · 31 GiB RAM · NVMe, btrfs on LUKS</span>
    </dd>
  </div>
  <div class="docs-spec-item">
    <dt>PostgreSQL 19.0</dt>
    <dd>
      <strong>Docker postgres:19</strong>
      <span>shared_buffers=512MB · max_wal_size=4GB</span>
    </dd>
  </div>
  <div class="docs-spec-item">
    <dt>PgBouncer 1.26.1</dt>
    <dd>
      <strong>edoburu/pgbouncer:v1.26.1-p0</strong>
      <span>POOL_MODE=transaction · 64 clients → 8 server conns</span>
    </dd>
  </div>
  <div class="docs-spec-item">
    <dt>Builds Tested</dt>
    <dd>
      <strong>CLI v0.2.5 · TS SDK v0.7.1 · Spec v0.2.1</strong>
      <span>published binary · Node v26.12.0</span>
    </dd>
  </div>
</dl>

### Capture cost

Capture runs inside the writing transaction, so its cost depends on what limits your writes. With the CPU as the limit (`tmpfs`, `fsync=off`, 4 clients, median of three 10 s samples, [raw output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/memory-c4.md)):

| Workload | Without capture | With capture | Difference |
| :--- | ---: | ---: | ---: |
| Single-row UPDATE, comment | 206,883 tps | **55,143 tps** | **−73%** (+13.3 µs/row) |
| Single-row UPDATE, `set_config` | 206,883 tps | **35,379 tps** | **−83%** (+23.4 µs/row) |
| Single-row INSERT, comment | 216,185 tps | **62,683 tps** | **−71%** (+11.3 µs/row) |
| 10k bulk INSERT | 12.6 ms | **55.3 ms** | +4.3 µs/row |
| 10k bulk UPDATE | 19.1 ms | **261.0 ms** | +24.2 µs/row |

When commits wait for the disk (`fsync=on`, 16 clients, [raw output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/durable-rows.txt)), the disk of this machine varies more than capture costs. Twelve pairs, with and without capture in turn:

| Statement | Without capture, median (range) | With capture, median (range) | Pairs, median (range) |
| :--- | ---: | ---: | ---: |
| Single-row UPDATE | 5,698 tps (2,616–7,518) | 6,236 tps (2,517–7,313) | −1.4% (−63% to +106%) |
| Single-row INSERT | 6,483 tps (3,796–7,571) | 6,520 tps (1,890–7,324) | −3.5% (−72% to +86%) |

They show that the cost is smaller than the variation of the disk, not what it is. Earlier versions of this page gave +3.2% and −7% for such runs.

### Actor size, wide tables & bulk statements

`tmpfs`, `-M prepared`, median of three 10 s samples ([raw output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/workloads-memory.txt)):

| Single-row UPDATE | Clients | Without capture | With capture | Throughput | +µs/row |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 2 columns, 29-byte actor | 32 | 311,762 tps | **78,527 tps** | −75% | +9.5 µs |
| 2 columns, 29-byte actor | 64 | 296,759 tps | **71,670 tps** | −76% | +10.6 µs |
| 2 columns, 368-byte AI agent | 32 | 309,623 tps | **65,010 tps** | −79% | +12.2 µs |
| 2 columns, 368-byte AI agent | 64 | 296,103 tps | **59,938 tps** | −80% | +13.3 µs |
| 15 columns, 29-byte actor | 16 | 271,587 tps | **65,477 tps** | −76% | +11.6 µs |
| 15 columns, 368-byte AI agent | 16 | 270,453 tps | **56,278 tps** | −79% | +14.1 µs |
| 15 columns, 368-byte AI agent | 32 | 297,829 tps | **57,415 tps** | −81% | +14.1 µs |
| 15 columns, only excluded `password_hash` (no event) | 16 | 271,393 tps | **160,293 tps** | −41% | +2.6 µs |

Statements of one client with the 368-byte AI agent:

| Bulk statement (`tmpfs`) | Without capture | With capture | Captured | +µs/row |
| :--- | ---: | ---: | ---: | ---: |
| **INSERT of 100,000 rows** (statement-level) | 66.7 ms | **414.0 ms** | **241,561/s** | +3.5 µs |
| **DELETE of 10,000 rows** (statement-level) | 1.6 ms | **38.2 ms** | **262,033/s** | +3.7 µs |
| **UPDATE of 10,000 rows** (row-level) | 13.4 ms | **407.1 ms** | **24,564/s** | +39.4 µs |
| **UPDATE of 100,000 rows** (row-level) | 134.9 ms | **3,988 ms** | **25,074/s** | +38.5 µs |
| **UPDATE of 100,000 rows**, actor in `set_config` | 135.2 ms | **1,978 ms** | **50,561/s** | +18.4 µs |

### PgBouncer 1.26

Transaction mode with 64 clients on 8 server connections (8× oversubscribed), 15 s per run on `tmpfs` ([raw output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/pgbouncer-64-clients.txt)): **4,007,327 captured tx**, **0 failed**, **0 without their event**.

| Protocol | Comment | `set_config` | Speedup | Captured (0 failed) |
| :--- | ---: | ---: | ---: | ---: |
| `simple` | **59,816.7 tps** | 26,490.9 tps | **2.26×** | 1,291,370 tx |
| `extended` | **56,066.2 tps** | 24,249.5 tps | **2.31×** | 1,201,572 tx |
| `prepared` | **70,779.9 tps** | 30,442.5 tps | **2.33×** | 1,514,385 tx |

> **Mixed leak test (`extended`):** **499,749 interleaved tx** (249,840 `set_config` + 249,909 without an actor) on the same server connections, **0 leaks**: every transaction without an actor recorded none, and every `set_config` one recorded `set_config`. **0 failed**. The six other runs (4,007,327 tx; **4,507,076 tx** with this one) give every transaction the same actor, so they show that each transaction is recorded with its transport, not that actors stay apart. Comments run more transactions because a single statement needs no `BEGIN … COMMIT` that holds a server connection.

### 500k-row CLI scale

The published CLI 0.2.6 on 500,000 events (329 MB in 3 monthly partitions, `fsync=on`, [raw output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.6/scale-500k.txt)):

| Operation | Result | Notes |
| :--- | ---: | :--- |
| `export` JSONL (`--batch-size 5000`) | **220,638/s** | 141.8 MB/s, 2.27 s, 321.4 MB, 30-digit `numeric` values kept |
| `export` JSONL, one masked and one removed column | **185,756/s** | 108.0 MB/s, 2.69 s |
| `export` CSV (`--batch-size 5000`) | **200,680/s** | 106.1 MB/s, 2.49 s, 264.4 MB |
| One lookup, as `history --record-id` queries | **0.113 ms** | `EXPLAIN (ANALYZE, BUFFERS)`: 3 to 4 shared buffer hits per partition through `changes_record_idx`, sorted, `LIMIT 50` |
| The same lookup from 16 clients | **178,354 QPS** | 0.090 ms average, 1,781,607 queries in 10 s, 0 failures |
| `history --record-id` (100 runs) | **5.7 ms** p50 | 5.9 ms p95, 8.3 ms p99, with process start and connection |
| `verify` / `status` (100 runs) | **53.8 / 57.6 ms** p50 | 59.1 / 102.1 ms p95, with process start and connection |

With 0.2.5 the lookup rows measured `WHERE record_id = …` alone, which its hash index served: 0.054 ms and 224,843 QPS ([raw output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/scale-500k.txt)). The index of 0.2.6 needs the table in the query, so they now measure what the CLI sends ([ADR-0008](https://github.com/auditstream/auditstream/blob/main/docs/decisions/0008-history-lookup-index.md#amendment-b-tree-on-a-hash-of-table-and-key)).

These 500,000 events are one transaction. Until 0.2.4 `export` sorted the rest of such a transaction for each batch, and took 20 times as long ([#282](https://github.com/auditstream/auditstream/pull/282)).

## Adapter micro-benchmarks

`pnpm bench` on Node v26.12.0 with `@auditstream/node` 0.7.1 and a 340-byte AI agent, median of 15 samples ([output and script](https://github.com/auditstream/auditstream-js/blob/main/bench/results/0.7.1.md)):

| Operation | Cached for the scope of `audit.as()` | Not cached |
| :--- | ---: | ---: |
| `encodeScope()` | **7.7 ns** | 3,759 ns |
| `setConfigValue()` | **9.9 ns** | 2,147 ns |
| `tagSql()`, user | **71.4 ns** | 1,026 ns |
| `tagSql()`, AI agent | **77.0 ns** | — |

| Operation | Time |
| :--- | ---: |
| `isTagged()`, untagged SQL of 5,222 characters | **8.4 ns** |
| `decodeScope()`, user | **1,610 ns** |
| `decodeScope()`, AI agent and context | **5,195 ns** |
| `decodeScope()`, invalid actor type | **1,177 ns** |
| `parseExportRecord()`, 30-digit `numeric` | **9,629 ns** |

## Cloud pooler matrix

| Platform | Status | Verification details |
| :--- | :---: | :--- |
| **PostgreSQL&nbsp;15&#8288;–&#8288;19** | **Pass** | Identical 17/17 audit rows on 15.20, 16.15, 17.12, 18.7, and 19.0; matching tamper denials, `DEFAULT`-partition checks, and `xid8` cursor behavior ([CI](https://github.com/auditstream/auditstream/blob/main/.github/workflows/poolers.yml), on every change and every week) |
| **PgBouncer&nbsp;1.26.1** | **Pass** | Transaction mode, 0.2.5, 2026-12-01: **4,507,076** tx at 8× oversubscription (**0 failed**, each recorded with its transport; **0 leaks** in the 499,749-transaction mixed test, [output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/pgbouncer-64-clients.txt)); in CI on PostgreSQL 15–19, and with Prisma and Drizzle in the CI of the SDK |
| **Neon** (PostgreSQL&nbsp;18.7) | **Pass** | 0.2.9, 2026-12-08, by the `Poolers (cloud)` workflow: SQL suite, 16 and 160 `pgbench` clients, 0 failed transactions, 0 actor leaks ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.9/poolers)). 0.2.3, 2026-11-30: 1,200 clients over at most 774 server sessions, 0 actor leaks ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.3/poolers)). HTTP and WebSocket drivers on 2026-11-24 with the pre-release SQL |
| **Supabase Supavisor** | **Pass**, except named prepared statements | 0.2.9, 2026-12-08, PostgreSQL 17.12, by the `Poolers (cloud)` workflow: SQL suite, `simple` and `extended`, 16 and 150 clients, 0 failed transactions, 0 actor leaks ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.9/poolers)). 0.2.3, 2026-11-30: 150 clients over at most 16 server sessions, 0 actor leaks ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.3/poolers)). Prisma 7.10 and Drizzle on 2026-11-24 with the pre-release SQL |

## Honest limits

- **Bulk single-statement UPDATE ({{bench.bulkUpdate}}):** Captured row by row (+39 µs/row with a 368-byte actor in a comment, +18 µs in `set_config`), while INSERT and DELETE are captured per statement ({{bench.bulkInsert}} and {{bench.bulkDelete}}), because transition tables cannot safely correlate changed PKs.
- **What limits your writes:** Capture costs CPU. It takes {{bench.cpuLoss}} of single-row throughput when the CPU is the limit. When commits wait for the disk, the wait hides it.
- **Excluded columns:** An UPDATE of an excluded column only writes no event, but its trigger still runs (−41% when the CPU is the limit).
- **Aurora DSQL:** Unsupported. [The SQL it supports](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-postgresql-compatibility-supported-sql-subsets.html) has no `CREATE TRIGGER`, and AWS [recommends application logic instead of triggers](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-postgresql-compatibility-migration-guide.html).
- **CockroachDB:** Unsupported and not tested; it [has no `TRUNCATE` triggers](https://www.cockroachlabs.com/docs/stable/triggers#known-limitations).
- **Prisma Accelerate:** Not tested; use `auditTransaction()` (`set_config`), which does not depend on SQL comments.
- **AWS RDS Proxy:** Not tested. [AWS documents](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-pinning.html) that `set_config(..., true)` pins the session and names no rule about comments for PostgreSQL.

## Reproduce

The scripts are in the repositories, and [the results](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.5) have the commands:

- Capture: [`bench/capture`](https://github.com/auditstream/auditstream/tree/main/bench/capture) and `cargo xtask bench`
- 500,000 events: [`bench/scale`](https://github.com/auditstream/auditstream/tree/main/bench/scale)
- PgBouncer, Neon, and Supavisor: [`bench/poolers`](https://github.com/auditstream/auditstream/tree/main/bench/poolers)
- TypeScript SDK: [`pnpm bench`](https://github.com/auditstream/auditstream-js/blob/main/scripts/bench.mjs)
