---
title: Benchmarks & Limits
description: What capture costs per row, what limits your writes, which poolers pass the test suite, and the limits of Auditstream.
section: Reference
order: 10
eyebrow: REFERENCE · BENCHMARKS
---

Capture runs inside the writing transaction, so it costs CPU. When commits wait for the disk, the wait hides that cost. Each figure names its release and date, and links its raw output.

<div class="docs-kpis">
  <div class="docs-kpi">
    <div class="docs-kpi-val">{{bench.cpuLoss}}</div>
    <div class="docs-kpi-label">Single-row throughput lost when the CPU is the limit</div>
  </div>
  <div class="docs-kpi">
    <div class="docs-kpi-val">{{bench.pooledTxShort}} tx</div>
    <div class="docs-kpi-label">PgBouncer 1.26 · 0&nbsp;failed · 0&nbsp;actor leaks</div>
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

## Capture cost

Throughput or time without and with capture. CLI 0.2.5 on PostgreSQL 19.0, 2026-12-01, with data on `tmpfs` and `fsync=off`, so the CPU was the limit, except in the disk row.

| Write | Without | With | Cost |
| :--- | :--- | :--- | :--- |
| Single-row UPDATE, actor in a comment | 206,883 tps | 55,143 tps | −73%, +13.3 µs/row |
| Single-row UPDATE, actor in `set_config` | 206,883 tps | 35,379 tps | −83%, +23.4 µs/row |
| Single-row INSERT, actor in a comment | 216,185 tps | 62,683 tps | −71%, +11.3 µs/row |
| Single-row UPDATE, commits wait for the disk | 5,698 tps | 6,236 tps | Hidden by the disk |
| INSERT of 100,000 rows, one statement | 66.7 ms | 414.0 ms | 241,561 rows/s |
| DELETE of 10,000 rows, one statement | 1.6 ms | 38.2 ms | 262,033 rows/s |
| UPDATE of 100,000 rows, one statement | 134.9 ms | 3,988 ms | 25,074 rows/s |

The disk row is the median of 12 alternating pairs; single pairs ranged from −63% to +106%, so capture costs less than the disk varies. Raw output: [single rows, 4 clients](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/memory-c4.md) · [disk pairs, 16 clients](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/durable-rows.txt) · [bulk statements, 1 client, 368-byte actor](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/workloads-memory.txt).

## History at 500,000 events

CLI 0.2.6 on PostgreSQL 19.0 with `fsync=on`, 2026-12-02: 500,000 events, 329 MB in three monthly partitions ([raw output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.6/scale-500k.txt)).

- One lookup, as `auditstream history --record-id` sends it: 0.113 ms, or 178,354 per second from 16 clients.
- The whole `history` command, with process start: 5.7 ms (median).
- `export` to JSONL: 220,638 events/s.

## Poolers and PostgreSQL versions

| Setup | Result | Run |
| :--- | :--- | :--- |
| PostgreSQL 15–19 through PgBouncer 1.26 | **Pass:** 17 of 17 audit rows, 3 of 3 tamper attempts denied, 0 actor leaks | [CI](https://github.com/auditstream/auditstream/actions/workflows/poolers.yml), daily and on engine pull requests |
| PgBouncer 1.26.1, 64 clients on 8 connections | **Pass:** 4,507,076 tx, 0 failed; 0 leaks in 499,749 mixed tx | 0.2.5, 2026-12-01 ([output](https://github.com/auditstream/auditstream/blob/main/bench/results/0.2.5/pgbouncer-64-clients.txt)) |
| Neon pooler, PostgreSQL 18.7 | **Pass:** 16 and 160 clients, 0 failed, 0 wrong actors | 0.2.9, 2026-12-08 ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.9/poolers)) |
| Supabase Supavisor, PostgreSQL 17.12 | **Pass**, except named prepared statements: Supavisor rejects them with or without Auditstream | 0.2.9, 2026-12-08 ([output](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.9/poolers)) |
| AWS RDS Proxy | Not tested: `set_config(..., true)` [pins the session](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-pinning.html) | — |

## Limits

- **CPU:** Single-row writes lose {{bench.cpuLoss}} of their throughput when the CPU is the limit.
- **Bulk UPDATE:** One UPDATE statement is captured row by row, at {{bench.bulkUpdate}}: +38.5 µs per row with the actor in a comment, +18.4 µs with `set_config`. Bulk INSERT and DELETE are captured per statement, at {{bench.bulkInsert}} and {{bench.bulkDelete}}.
- **Excluded columns:** An UPDATE that changes only excluded columns writes no event, but its trigger still runs: −41% when the CPU is the limit.
- **Other engines:** PostgreSQL 15–19 only. For Aurora DSQL, AWS [advises application logic instead of triggers](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-postgresql-compatibility-migration-guide.html). CockroachDB is not tested and [has no `TRUNCATE` triggers](https://www.cockroachlabs.com/docs/stable/triggers#known-limitations).

## Method and raw results

- **Host:** AMD Ryzen 9 9950X3D with 8 CPUs, 31 GiB of memory and an NVMe disk, with PostgreSQL 19.0 in Docker (`postgres:19`, `shared_buffers=512MB`, `max_wal_size=4GB`). The Neon and Supavisor runs came from a GitHub runner.
- **Checks:** Every run fails on a failed transaction or a row missing from the history.
- **Commands and outputs:** In the READMEs of [0.2.5](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.5), [0.2.6](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.6) and [the 0.2.9 pooler runs](https://github.com/auditstream/auditstream/tree/main/bench/results/0.2.9/poolers). The scripts are in [`bench/`](https://github.com/auditstream/auditstream/tree/main/bench); [the evidence handbook](https://github.com/auditstream/auditstream/blob/main/docs/handbook/evidence.md) lists earlier experiments.
- **TypeScript SDK:** Adapter timings, such as `tagSql()`, are in [its `bench/results`](https://github.com/auditstream/auditstream-js/tree/main/bench/results).
