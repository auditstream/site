---
title: Security
description: What PostgreSQL enforces, what is not guaranteed, where personal data lives, and how the code is checked.
section: Reference
order: 7.5
eyebrow: REFERENCE · SECURITY
---

The history lives in the same PostgreSQL database as your data. This page says what that protects and what it does not; the [full security model](https://github.com/auditstream/auditstream/blob/main/docs/explanation/security-model.md) has the details and an operator checklist.

## Enforced by PostgreSQL

- **The application role cannot change history.** It reads the history and appends events with `log_event()`; a write to `auditstream.changes` fails with `ERROR 42501`. This holds while the role is not a superuser, has no `CREATEROLE`, owns no audited table and is not a member of the owner role. [`auditstream verify`](/docs/cli/#verify) reports each of these, and every migration revokes the privileges it did not grant.
- **Nobody logs in as the owner.** A `NOLOGIN` role per database owns the history and the capture functions, which run as that role with a pinned `search_path`.
- **`db_user` is authenticated.** It is the role that PostgreSQL authenticated for the session.

## Not guaranteed

- **Superusers and the migration role can change history.** So can any role that can act as the owner role. Owners of audited tables can disable their triggers, and DDL such as `DROP TABLE` is not recorded.
- **`auditstream verify` checks configuration, not past edits.** It reports what would allow tampering, such as grants, members of the owner role, or extra triggers, as it stands when it runs. It cannot see rows already changed, or a trigger disabled and enabled again between two runs; ship pgAudit `ddl`, `role` and `misc_set` logs off the host for that.
- **The actor is asserted.** The user or AI agent in `actor` is what your application sends: derive it from a session your server has verified.
- **Nothing is signed inside the database.** For evidence that a superuser cannot rewrite, export the history often to write-once storage, such as S3 Object Lock. Signed export manifests are planned ([#112](https://github.com/auditstream/auditstream/issues/112)).

## Personal data

- The history stores each changed row before and after the change, in `auditstream.changes`. Name secrets and personal columns in `capture.exclude` (`init --exclude`), and they are never stored.
- Redaction at export (`[[export.redaction.rules]]`) masks or removes top-level keys in the output of `export` and `history`. It removes nothing from the history, and it never covers `record_id`: use surrogate primary keys.
- An actor sent in a SQL comment appears in `pg_stat_activity`, the server logs and `pg_stat_statements`. Send IDs, not names or e-mail addresses.
- To keep history for a limited time, drop old monthly partitions. The [LGPD and GDPR guide](https://github.com/auditstream/auditstream/blob/main/docs/how-to/lgpd-and-gdpr-compliance.md) covers retention and erasure requests.

## Supply-chain security

| Check | Live results |
| :--- | :--- |
| **SonarCloud**: bugs, vulnerabilities and test coverage | [Engine](https://sonarcloud.io/project/overview?id=auditstream_auditstream) · [JS SDK](https://sonarcloud.io/project/overview?id=auditstream_auditstream-js) |
| **CodeQL**: code scanning | [Engine](https://github.com/auditstream/auditstream/actions/workflows/github-code-scanning/codeql) · [JS SDK](https://github.com/auditstream/auditstream-js/actions/workflows/github-code-scanning/codeql) · [Python SDK](https://github.com/auditstream/auditstream-python/actions/workflows/github-code-scanning/codeql) |
| **OpenSSF Scorecard**: pinned dependencies, branch protection, token permissions, signed releases | [Engine](https://scorecard.dev/viewer/?uri=github.com/auditstream/auditstream) · [JS SDK](https://github.com/auditstream/auditstream-js/actions/workflows/scorecard.yml) |
| **Provenance**: build attestations of the CLI, its container image and the packages | [CLI and image](https://github.com/auditstream/auditstream/attestations) · [npm](https://www.npmjs.com/package/@auditstream/node) · [PyPI](https://pypi.org/project/auditstream-sdk/#files) |
| **Memory safety**: `unsafe_code = "forbid"` in the engine | [`Cargo.toml`](https://github.com/auditstream/auditstream/blob/main/Cargo.toml) |

## Vulnerability disclosure

Report security issues privately, through [GitHub private vulnerability reporting](https://github.com/auditstream/auditstream/security/advisories/new) or to `security@auditstream.dev`. The [security policy](https://github.com/auditstream/auditstream/security/policy) says what to include.
