# Matchpot

[Matchpot](https://matchpot.io) finds exact and close colour matches between model-paint brands. Search by paint name, product code, brand, or hex colour, then compare matches calculated with CIEDE2000.

The catalogue currently contains 9,888 paints across 32 brands. Matchpot also includes colour harmonies, a palette generator, private paint collections, saved projects, public project sharing, and moderated community paint submissions.

## Features

- Exact and close cross-brand paint matching
- Search by name, code, brand alias, or hex value
- Filters for brand, paint type, finish, and owned paints
- Complementary, split-complementary, analogous, triadic, and square harmonies
- Palette generation with locking, reordering, brand inclusion and exclusion, and nearest-paint comparison
- Browser-only colour picking from the screen or a photo
- Passwordless email and optional Google authentication
- Private projects, palette notes, paint collections, and CSV import/export
- Read-only public project pages and community exploration
- Moderated paint submissions, reports, and administrator tools
- Responsive light and dark themes with keyboard and screen-reader support

## Technology

- Next.js 16 App Router and React 19
- TypeScript in strict mode
- Tailwind CSS 4
- Prisma and PostgreSQL
- Auth.js database sessions
- Zod validation
- Vitest and Playwright

Versions are pinned in `package.json`.

## Local development

### Requirements

- Node.js 26 or later
- Docker

### Setup

```sh
npm install
cp .env.example .env.local
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000.

On Windows PowerShell, use `copy .env.example .env.local` and the `.cmd` forms (`npm.cmd`, `npx.cmd`) if script execution policy blocks the PowerShell shims.

Email login links are printed to the development server terminal when no Resend key is configured. The photo colour picker reads images into a browser canvas and never uploads them.

## Validation

```sh
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run test:e2e
npm run verify
```

Integration and browser tests use disposable local databases whose names must contain `test` or `e2e`. The test guards refuse remote database hosts.

## Project structure

```text
src/app/             Pages and API route handlers
src/components/      React UI components
src/lib/             Pure domain logic, validation, colour maths and helpers
src/server/          Database queries, server actions and palette services
prisma/              Schema, migrations and catalogue seed
scripts/             Data, calibration and administration utilities
tests/               Unit, integration and browser tests
data/                Catalogue sources, provenance and generated reports
docs/                Application architecture, design and functionality
```

## How matching works

Paint colours are stored in CIE Lab. Matchpot calculates CIEDE2000 distance at request time and does not store or accept submitted matches.

- Distance at or below 2: exact match
- Distance above 2 and at or below 8: close match
- Paint and primer can match each other
- Wash, contrast, ink, glaze and effect paints match only their own type
- Metallic paints never match non-metallic paints
- Matt, satin and gloss are mutually compatible
- Unknown attributes do not count as mismatches

A lightness index skips paints that cannot mathematically fall within the requested distance while preserving the same results as a full scan.

## Documentation

- [Application functionality](docs/application.md)
- [Architecture](docs/architecture.md)
- [Design](docs/design.md)
- [Data model](docs/data-model.md)
- [Paint-list CSV format](docs/paint-list-csv.md)
- [Catalogue sources and limitations](data/SOURCES.md)

## Data and attribution

Most catalogue data comes from the MIT-licensed [Miniature Paints](https://github.com/Arcturus5404/miniature-paints) repository. Additional manufacturer-derived values are documented with their provenance in `data/SOURCES.md`.

The Matchpot source code and original documentation are licensed under the MIT License. Catalogue files retain their source licences or provenance statements. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Colour values are community or chart-derived and are marked unverified. They should be treated as a starting point rather than a substitute for testing physical paint.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report security vulnerabilities privately according to [SECURITY.md](SECURITY.md), not through a public issue.

## Licence

Matchpot code and original documentation are available under the [MIT License](LICENSE).
