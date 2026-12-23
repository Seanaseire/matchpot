# Contributing

Contributions that improve correctness, accessibility, performance, documentation, or catalogue quality are welcome.

## Before starting

- Open an issue for substantial features or behaviour changes.
- Keep changes focused. Avoid unrelated refactors.
- Do not add secrets, production identifiers, copied web pages, or generated build output.
- Paint submissions belong in the application review flow unless the change corrects a maintained source file.
- Matches must continue to come from the colour algorithm rather than a submitted conversion table.

## Development

Follow the setup in `README.md`. Pure domain code belongs in `src/lib`; database reads belong in `src/server/queries`; components do not call Prisma directly.

Next.js 16 differs from older examples. Consult the version-matched documentation in `node_modules/next/dist/docs/` before changing framework behaviour.

## Tests

Run the checks relevant to your change and, before a pull request:

```sh
npm run verify
npm run test:integration
npm run test:e2e
```

Database tests require the local Docker PostgreSQL service. Test database guards refuse remote hosts and databases without the expected disposable suffix.

## Style

- TypeScript is strict.
- Preserve accessible labels, visible focus and non-colour status indicators.
- Keep mobile and desktop behaviour intentional; the layout changes at the `md` breakpoint.
- Add tests for bug fixes and security boundaries.
- Explain why in comments, not what the code already says.

## Data changes

Document a source URL, licence or provenance statement, retrieval date where relevant, and any transformation used. Do not commit complete copied web pages when an extracted factual dataset is sufficient.

## Security

Do not report vulnerabilities in public issues. Follow `SECURITY.md`.
