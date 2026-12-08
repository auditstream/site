# auditstream.dev

[![CI][ci-badge]][ci-url] [![MIT License][license-badge]][license-url]

Source for the [Auditstream](https://auditstream.dev) website and documentation — built with Astro 5 (static output), Content Collections (`src/content/docs/`), build-time Shiki dual-theme highlighting, and Pagefind static search.

## Repositories

| Repository | Role |
| :--- | :--- |
| [`auditstream/auditstream`](https://github.com/auditstream/auditstream) | Rust CLI & engine (`init`, `status`, `verify`, `history`, `export`), generated PostgreSQL triggers, and normative `spec/` |
| [`auditstream/auditstream-js`](https://github.com/auditstream/auditstream-js) | ESM-only TypeScript adapters (`@auditstream/node`, `@auditstream/prisma`, `@auditstream/drizzle`) and runnable examples |
| [`auditstream/auditstream-lab`](https://github.com/auditstream/auditstream-lab) | Integrated tests of the published CLI and SDK against real PostgreSQL and poolers |
| [`auditstream/.github`](https://github.com/auditstream/.github) | Organization profile and reusable workflows |

## Development

Requires Node.js 22.12+ and pnpm 12+.

```bash
pnpm install
pnpm dev       # local dev server on http://localhost:4321
pnpm check     # types, evergreen pages, current versions, and security.txt
pnpm build     # static build + Pagefind search index in dist/
pnpm preview   # preview dist/ locally (including live Pagefind search)
```

CI runs what the pages show. `snippets/` compiles and runs the TypeScript with the published SDK and runs the Python, `scripts/run-quickstart.mjs` runs each tab of the home page, `scripts/run-demo.mjs` runs the local demo of Getting Started and the plain SQL page, `scripts/run-install.mjs` installs the CLI on macOS and Windows, and `scripts/run-export.mjs` runs it there against PostgreSQL. A new TypeScript or Python snippet needs a line in `snippets/run.mjs`.

The navigation lives in one file, `src/data/nav.ts`: the sidebar groups and their order (which also give the Previous/Next order and the sections of `llms.txt`), the top nav, the footer, and the quick links of search and the 404 page. A page under `src/content/docs/` that the sidebar does not list fails the build. When you rename a page, add a 301 from its old URL to `public/_redirects`.

Other sites link to sections of these pages, so an old `#anchor` keeps working. When you rename a heading, or move a section to another page, add its old anchor to `src/data/old-anchors.json`, under the page where the old link now lands (after `_redirects`). A heading id on that page gets an empty `<div id>` just before the heading, at build time; a path such as `/docs/security/#supply-chain-security` sends the reader to that page. After `pnpm build`, `scripts/check-links.mjs` checks every internal link and every old anchor in `dist/`.

The build writes `/llms.txt` and `/llms-full.txt` from the same pages for coding agents, and `scripts/check-llms.mjs` checks them. The rules for agents are in `src/lib/llms.ts`.

The versions that the pages show and the headline benchmark figures live in one file, `src/data/facts.json`. Pages write `{{cli}}`, `{{sdk}}`, `{{python}}`, `{{spec}}` or `{{bench.lookup}}`, and the build fills them in (`src/lib/facts.mjs`). After a release, update `src/data/facts.json` and `snippets/package.json`; after a new benchmark run, update `src/data/facts.json` and Benchmarks & Limits.

`pnpm check` keeps the pages evergreen. `scripts/check-evergreen.mjs` fails on an Auditstream version or a date written in a page: name neither, or put a run's version and date on Benchmarks & Limits, next to its output. `scripts/check-facts.mjs` checks `src/data/facts.json` and the snippets against the registries; the `Facts` workflow runs it every Monday, so a release that the site misses fails even when nobody edits the site.

### Notes, warnings and tables

A blockquote that opens with bold text is a note. Put `[!WARNING]` on its first line to make it a warning; keep warnings for security and data-loss rules, so that they stand out:

```markdown
> **Why `wrapPrisma()`?** Prisma sends the queries of concurrent transactions…

> [!WARNING]
> **Prepared statement rule:** Never set `statementNameGenerator` on `PrismaPg`…
```

`[!NOTE]` works too, and any other marker fails the build. A blockquote that opens with neither stays a quotation. The build turns notes and warnings into an `<aside>` with a visible "Note" or "Warning" label (`src/lib/rehype-content.mjs`); llms.txt keeps the Markdown as written.

In a table, the first column names the row: the build makes it the row header. Below 640px, a table of three or more columns shows each row as a card, with the row header on top and each value next to its column header, so keep headers short.

## Deployment

Deploy `dist/` as a static site (Cloudflare Pages, Netlify, or GitHub Pages):

- **Build command:** `pnpm build`
- **Output directory:** `dist`

[ci-badge]: https://img.shields.io/github/actions/workflow/status/auditstream/site/ci.yml?branch=main&style=flat&label=CI
[ci-url]: https://github.com/auditstream/site/actions/workflows/ci.yml
[license-badge]: https://img.shields.io/github/license/auditstream/site?style=flat
[license-url]: LICENSE
