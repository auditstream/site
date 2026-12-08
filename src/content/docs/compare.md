---
title: Comparisons
description: When to pick another tool, when Auditstream is not a fit, and how it compares with pgAudit, CDC, temporal tables, ORM history libraries and hosted audit logs.
section: Reference
order: 11
eyebrow: REFERENCE · COMPARISONS
---

Auditstream records row changes with PostgreSQL triggers, in the transaction that writes them, with the user or AI agent that your application names.

## Pick another tool if

- **You must log reads, DDL or role changes:** [pgAudit](https://github.com/pgaudit/pgaudit#readme) writes those statements to the PostgreSQL server log, with the database role, but no row diffs.
- **Nothing may run in your write transaction:** [Debezium](https://debezium.io/documentation/reference/stable/connectors/postgresql.html) streams row changes from the WAL through Kafka Connect. [Bemi](https://github.com/pgstack-io/bemi-io#readme) did too, with app context; its open-source worker is archived, and Bemi is now PgStack.
- **You want each row as it was at a point in time:** [temporal_tables](https://github.com/arkhipov/temporal_tables#readme) keeps old row versions with the period each was current, but not who changed them. PostgreSQL itself [has no system-time tables](https://www.postgresql.org/docs/current/ddl-temporal-tables.html).
- **Every write goes through one ORM:** [django-simple-history](https://django-simple-history.readthedocs.io/en/latest/user_tracking.html) and [PaperTrail](https://github.com/paper-trail-gem/paper_trail#readme) record each save, and can record the request's user. Raw SQL, `psql`, Django's `QuerySet.update()` and Rails' `update_all` skip them.
- **You want a hosted audit log for your customers:** [WorkOS Audit Logs](https://workos.com/docs/audit-logs) stores the events your app sends to its API and streams them to your SIEM. It sees no database writes.
- **You want to own the triggers:** Write them in PL/pgSQL, along with the partitions, an export cursor and drift checks.

## Not a fit if

- Your database is not PostgreSQL 15–19.
- Your writes are CPU-bound, or you run large single-statement UPDATEs ([Performance](#performance)).
- History must resist superusers and the migration role: in the same database, they can change it. Export it to write-once storage ([Security](/docs/security/)).
- The user must be proven, not asserted: the actor is what your application sends ([Security](/docs/security/)).
- Your Python code writes through asyncpg or Django: the [Python SDK](/docs/python/) does not support them yet, so you set the actor in SQL yourself.

## At a glance

| Tool | Records | Who |
| :--- | :--- | :--- |
| **Auditstream** | Row diffs of every write | App user or AI agent, and the database role |
| pgAudit | SQL statements, reads and DDL | Database role |
| supa_audit (archived) | Old and new row | Supabase auth user |
| temporal_tables | Old row versions | Not recorded |
| Your own triggers | What you write | What you write |
| Debezium | Row changes from the WAL | Not built in |
| Bemi (archived) | Row changes from the WAL | App context from its ORM packages |
| django-simple-history, PaperTrail | Saves through the ORM | Request user |
| WorkOS Audit Logs | Events your app sends | What your app sends |

**Licenses:** Auditstream MIT · pgAudit PostgreSQL License · supa_audit and Debezium Apache-2.0 · temporal_tables BSD-2-Clause · Bemi worker SSPL-1.0, ORM packages LGPL-3.0 · django-simple-history BSD-3-Clause · PaperTrail MIT · WorkOS hosted service.

Sources: the links above, [supa_audit](https://github.com/supabase/supa_audit) and [its Supabase auth test](https://github.com/supabase/supa_audit/blob/main/test/sql/detect_supabase.sql), [django-simple-history on queryset updates](https://django-simple-history.readthedocs.io/en/latest/common_issues.html), [Rails on skipping callbacks](https://guides.rubyonrails.org/active_record_callbacks.html#skipping-callbacks).

## Performance

Capture runs in your write transaction, as supa_audit, temporal_tables and your own triggers do. Debezium and Bemi read the changes from the WAL instead, ORM libraries write from your app, and WorkOS is a hosted API. When commits wait for the disk, the wait hides the cost. When the CPU is the limit, single-row writes lose {{bench.cpuLoss}} of their throughput, and a single-statement bulk UPDATE runs at {{bench.bulkUpdate}}. Method and raw outputs: [Benchmarks & Limits](/docs/evidence/).
