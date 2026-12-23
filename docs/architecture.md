# Architecture

## Layers

- `src/app/` contains Next.js pages, layouts and route handlers.
- `src/components/` contains React UI components.
- `src/lib/` contains pure domain logic, colour maths, validation and formatting. It does not import React, Next.js or Prisma.
- `src/server/queries/` contains database reads and returns limited data shapes.
- `src/server/actions/` contains authenticated mutations with validation and ownership checks.
- `prisma/` defines PostgreSQL storage and migrations.

## Catalogue loading

The full paint catalogue is held in memory per server instance. A small version query checks periodically whether paint, range or brand data changed. The cache shares in-flight loads and keeps serving the last valid value if a refresh fails.

Brands, ranges and paints load in a repeatable-read transaction so one catalogue snapshot cannot mix data from either side of a reseed.

## Colour matching

Hex colours are converted to CIE Lab when paints are imported or approved. Matching uses CIEDE2000.

A lightness-sorted index avoids evaluating paints that cannot fall within the requested CIEDE2000 threshold. Property and equivalence tests compare the fast path with a full scan.

Compatibility rules for paint type and metallic finish are applied before results are presented. Matching results are not stored.

## Authentication and authorization

Auth.js uses database sessions through the Prisma adapter. Session responses expose only the fields needed by the client. Disabled users have their sessions revoked and cannot sign in.

Server actions authenticate independently of page rendering. Project and palette operations derive the owner from the session and filter every read or write by that owner. Administrator reads and writes check the database-backed role at the data-access boundary.

## Abuse controls

A PostgreSQL-backed fixed-window limiter protects email login, public colour endpoints, imports and reports. Counter keys contain HMACs rather than raw email addresses, account IDs or IP addresses.

Quota-sensitive writes lock the owning account or project row inside a transaction, preventing parallel requests from racing project, palette, collection, submission and report limits.

## Security boundaries

- Prisma parameterizes database queries.
- User input is validated with Zod or bounded route parsers.
- Server Actions retain Next.js same-origin protections.
- Security headers block framing, external script injection and unnecessary browser capabilities.
- CSV exports neutralize spreadsheet formula prefixes.
- Development login links are printed only to the server terminal.
- Private downloads use `Cache-Control: private, no-store`.

## Testing

The unit suite covers pure logic and client components. Integration tests use a disposable local PostgreSQL database with real Prisma and Auth.js sessions. Playwright smoke-tests every route as the relevant visitor type.

Guard tests require every Server Action and route handler to have integration coverage.
