---
title: CLI & Day-2 Operations
description: Set up capture, keep partitions ahead, check drift in CI, and read or export the history.
section: Operate
order: 6
eyebrow: OPERATE · CLI
---

The `auditstream` CLI is a single binary. It reads `./auditstream.toml` and connects to the database in `AUDITSTREAM_DATABASE_URL`; use `sslmode=verify-full` for a remote host. Data goes to stdout, logs to stderr.

This page covers the everyday tasks. Every flag is in the [CLI reference](https://github.com/auditstream/auditstream/tree/main/docs/reference/cli).

## Set up capture

`init` reads your tables and writes a migration for Prisma, Drizzle, plain SQL or Alembic. It saves your choices in `auditstream.toml`.

```bash
auditstream init \
  --migrations prisma \
  --table public.invoice \
  --table public.users \
  --exclude public.users.password_hash \
  --app-role app_user
```

- `--exclude` keeps a column, such as a password hash, out of the history.
- `--app-role` names the role your application connects as. It can read the history and call `log_event()`.
- `--dry-run` prints the migration and writes nothing.

Without `--migrations`, `init` detects the format from your project. Apply the migration with your usual tool, on a direct connection, not through a pooler.

### When your schema changes

When you add or remove an audited table or rename an excluded column, update `capture.tables` or `capture.exclude` and run `init` again. Run it also after you change how an audited table is partitioned, and after you upgrade the CLI. It writes one new migration and leaves the earlier ones alone. When nothing changed, it prints `up to date`.

<div id="verify" class="anchor-alias"></div>

## Keep partitions ahead and check drift

The history is stored in monthly partitions, and no daemon creates them. Schedule `verify --fix` at least once a month, as your migration role, on a direct connection. It creates partitions four months ahead, then runs every check:

```bash
auditstream verify --fix
```

In CI, run `verify` without `--fix`. It exits `1` on errors such as a missing, disabled or outdated trigger, an unsafe privilege, or an extra trigger or rule that could tamper with the history. It checks the database as it is when it runs: it does not detect rows that were already edited. See [all findings](https://github.com/auditstream/auditstream/blob/main/docs/reference/cli/verify.md#checks-and-finding-kinds).

The setup action installs a pinned CLI and checks its SHA-256:

```yaml
- uses: actions/checkout@v4
  with:
    persist-credentials: false

- uses: auditstream/auditstream/actions/setup@auditstream-v{{cli}}
  with:
    version: "{{cli}}"

- name: Verify PostgreSQL audit trail health
  env:
    AUDITSTREAM_DATABASE_URL: ${{ secrets.AUDITSTREAM_VERIFY_URL }}
  run: auditstream verify --format json
```

Point `AUDITSTREAM_VERIFY_URL` at a read-only role named `auditstream_verify`. [Check triggers in CI](https://github.com/auditstream/auditstream/blob/main/docs/how-to/verify-in-ci.md#least-privilege-verification-role) has the SQL that creates it.

For a quick overview of which tables are captured and how many months are ready, run `auditstream status`. It exits `0` whenever it can read the database.

## Read the history

`history` prints recent changes, newest first. Filter by table, record, actor, tenant or time:

```bash
auditstream history --table public.invoice --record-id 1
```

Default output, wrapped here to fit:

```text
OCCURRED_AT                  OP      TABLE           RECORD_ID
  ACTOR                                   ACTOR_SOURCE  CHANGED

2026-11-24T04:11:09.184000Z  UPDATE  public.invoice  {"id":1}
  ai_agent:billing-agent for user:usr_42  comment       status,paid_at

2026-11-24T04:08:12.004120Z  INSERT  public.invoice  {"id":1}
  user:usr_42                             comment       -
```

- `--diff` shows each changed field as `before -> after`.
- `--format json` prints one event per line, with the row images.
- `--tenant` matches the tenant that your application sends. It does not replace Row-Level Security.
- [Redaction rules](#configuration) apply here too. `--omit-payload` leaves the row images out.

## Export events

`export` writes committed events as JSON Lines or CSV. With a cursor file, each run continues where the last one stopped, so you can run it from cron:

```bash
auditstream export \
  --format jsonl \
  --output audit.jsonl \
  --cursor-file cursor.json
```

- Delivery is at least once: deduplicate on `event_id`.
- Resume with the same filters, format and output file. To start over, pass `--from-start` and a new output file.
- One export at a time can use a cursor file; the CLI locks it.

More in [Export incrementally](https://github.com/auditstream/auditstream/blob/main/docs/how-to/export-incrementally.md).

## Configuration

A flag wins over its environment variable, which wins over `auditstream.toml`. An unknown key exits `2`.

```toml
schema = "auditstream"

[capture]
tables = ["public.invoice", "public.users"]
exclude = ["public.users.password_hash"]   # never stored
app_roles = ["app_user"]

[migrations]
format = "prisma"             # "prisma", "drizzle", "sql" or "alembic"
dir = "prisma/migrations"

[export]
cursor_file = ".auditstream.cursor"
batch_size = 1000

[export.sink]
type = "jsonl"                # "jsonl" (default) or "csv"
path = "events.jsonl"         # omit to write to stdout

# Redaction in history and export: mask or remove top-level keys
[[export.redaction.rules]]
table = "public.invoice"      # "table", "schema.table" or "*"
columns = ["ssn", "tax_id"]
mode = "mask"                 # "mask" (default) or "remove"

[[export.redaction.rules]]
action = "invoice.exported"   # an application event, or "*"
columns = ["recipient_email"]
mode = "remove"
```

- Put secrets in `capture.exclude`, so they are never stored. Redaction runs only when events leave PostgreSQL through `history` or `export`.
- Redaction matches top-level keys only. `record_id` and nested keys are not redacted yet, so prefer surrogate primary keys.

Every key is in the [configuration reference](https://github.com/auditstream/auditstream/blob/main/docs/reference/config.md).

## Exit codes

Exit codes are part of the public contract. Errors go to stderr: one `error:` line, or one JSON record with `--log-format json`.

| Code | Meaning |
| ---: | :--- |
| **0** | Success, including an empty `history` or a closed stdout pipe |
| **1** | `verify` found problems at or above `--fail-on` |
| **2** | Bad flag, config key or redaction rule, or a cursor saved with other settings |
| **3** | PostgreSQL error, a failed `verify --fix`, or a cursor ahead of the database after a failover or restore |
| **4** | File error, a locked or corrupt cursor, or a closed stdout with `--cursor-file` |
| **5** | Redaction refused a malformed payload, or an internal error |
| **101** | Panic |
