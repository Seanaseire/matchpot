# Data model

Update this page in the same change as any edit to `prisma/schema.prisma`.

## Tables

| Table | Holds | Notes |
| --- | --- | --- |
| `Brand` | One row per brand | `id` is a slug (for example `citadel`, `army-painter`, `mr-hobby`, `pro-acryl`; the full list is `RAW_BRANDS` in `scripts/lib/raw.ts`), used in URLs and the brand filter. `aliases` holds other names search accepts, for example "Games Workshop" and "Warhammer" for Citadel. |
| `Range` | A brand's ranges | Names as given by the source, for example `Base`, `Acrylics Mini Flat`. Unique per brand. |
| `User`, `Account`, `Session`, `VerificationToken` | Accounts (Auth.js) | Field names are fixed by the Prisma adapter. `User.username` is null until /welcome; `User.role` is USER or ADMIN, set only with `scripts/grant-admin.ts` (the admin pages cannot grant or remove it). `User.disabledAt` is set when an admin disables the account: it cannot log in (the `signIn` callback in `src/lib/auth.ts`), its sessions and unused log-in links are deleted, and nothing else is removed. Sessions are stored in the database. |
| `RateLimit` | Short-lived abuse-control counters | One fixed-window count per HMAC-keyed scope and caller. The key never contains a plain email address, account id or IP address. Expired rows are removed opportunistically. |
| `Paint` | One row per paint | `id` is a slug of brand and code, or brand and name when there is no code. Used in `/paints/[id]`. |
| `Project` | A user's project, for example one army | Private to its owner (`userId`, deleted with the user) unless `isPublic`. `description` is optional plain text up to 2000 characters (line breaks kept), edited on the project page, shown on the public page, and copied with the project. Holds several palettes. Limit 100 per user. `slug` is set the first time it is made public and kept, so `/p/<slug>` links survive going private and back. `showNotes` controls whether colour notes show publicly. `publishedAt` orders /explore. `hiddenAt` is set when an admin hides it: it goes private and the owner cannot make it public again until an admin allows it. |
| `Report` | A report of a public project | `reason` up to 500 characters, `status` OPEN or RESOLVED. One open report per account per project; project and paint reports share a limit of 20 open reports per account. `reporterId` becomes null when the reporter is deleted; the report goes with the project. Hiding a project resolves its open reports. |
| `PaintSubmission` | A paint a user suggests | `status` PENDING, APPROVED or REJECTED. `brandId` and `paintId` are not foreign keys (reseeding replaces brands). `brandId` is null for a brand not listed yet, named in `newBrand`; approving creates the brand. `reviewNote` is shown to the submitter. `reviewedById` becomes null if that admin is deleted. Deleted with the submitter. At most 20 pending per account. |
| `PaintReport` | A report that a paint's colour looks wrong | From the flag on paint pages. `issue` is too-light, too-dark, wrong-colour or other (`src/lib/paint-report.ts`); `suggestedHex` and `note` (up to 500) are optional, and "other" needs a note. `paintId` is not a foreign key (reseeding replaces paints). One open report per account per paint; project and paint reports share a limit of 20 open reports per account. `status` is OPEN or RESOLVED, reviewed on /admin/colours. `reporterId` becomes null when the reporter is deleted. |
| `CollectionItem` | A paint a user owns | Key is (`userId`, `paintId`), so a paint is in a collection at most once. `paintId` is not a foreign key, for the same reason as `Palette.paintIds`. Private to the owner. Limit 3000 per user. |
| `Palette` | A saved palette in a project | `paintIds` is an ordered array of 2 to 10 paint ids. These are deliberately not foreign keys: `db:seed` replaces all paints, and a paint that disappears drops out of the palette when shown (counted as `missing`) instead of deleting it. `harmony` records the generator's harmony, if any. `notes` is JSON `{ paintId: note }`, up to 250 characters each, read only by the project page; notes for paints no longer in `paintIds` are dropped on the next change. Limit 50 per project. |

## Paint columns worth knowing

- `hex` is uppercase `#RRGGBB`.
- `labL`, `labA`, `labB` are worked out from `hex` when the paint is saved. Matching reads these, never `hex`.
- `type` is one of paint, primer, wash, contrast, ink, glaze, effect. `finish` is one of matt, satin, gloss, metallic, or null where it does not apply (washes, contrast). Neither is in the source. Both are worked out by `inferAttributes` in `src/lib/attributes.ts` from the brand, range, name and code. Null never counts as a mismatch.
- Matching rules: paint and primer match each other. Other types only match their own type. Metallic never matches non-metallic. Matt, satin and gloss match each other, and rows show the finish.
- `containers` lists every format the paint is sold in, from pot, dropper, flip-top bottle, screw-top bottle, spray, marker, jar, tin and tube (for example `{spray,jar}`); the paint page shows them as "Spray can, Jar". Worked out by `inferContainers` in `src/lib/containers.ts` from the brand and range, brand by brand from the manufacturers' listings. Done for every brand. AK Real Colors bottles are droppers (AK's Real Colors dossier; the RC Markers, codes RCM, are separate products not in the catalogue) and Mr Paint is screw-top bottles. Sources were the manufacturers' listings (Citadel and Tone Pro pots; Vallejo, Humbrol, Reaper, Scale75, Pro Acryl, Green Stuff World, Foundry and Army Painter droppers or pots; Liquitex tubes and 946ml jars; Tamiya, Mr Hobby, Vallejo and Humbrol sprays), and the rest were filled in by the site owner: Tamiya LP and Mr Hobby bottles as jar, Army Painter Quickshade as tin, and the flip-top and screw-top bottles. Empty for brands not covered; the paint page then leaves the "Bottle" row out. Matching ignores it.
- `source` and `confidence` record where the colour came from. Imported colours are `miniature-paints`, `gw-tone-pro-chart` for Warhammer Tone Pro, or `gw-official` for the Citadel additions; paints from approved submissions are `community`. All are `unverified`.

## What is not stored

Matches. They are computed by `findMatches` in `src/lib/colour/match.ts` each time, so nobody can edit them.

## Indexes

Beyond the primary and unique keys, each index exists for a query or a cascade that would
otherwise read a whole table. Postgres does not index a foreign key on its own.

| Table | Index | For |
| --- | --- | --- |
| `Paint` | `brandId`, `code` | Brand pages and code lookups. |
| `Project` | `userId, updatedAt` | A user's projects, newest first. |
| `Project` | `isPublic, publishedAt` | /explore. |
| `Palette` | `projectId, createdAt` | A project's palettes. |
| `Report` | `status, createdAt` | The admin queue. |
| `Report` | unique partial `projectId, reporterId` where status is OPEN | Database enforcement of one open report per account per project. |
| `Report` | `projectId, status` | Resolving a project's open reports when it is hidden, and the one-open-report-per-account check. |
| `PaintSubmission` | `status, createdAt`, `userId, createdAt` | The admin queue, and a user's own submissions. |
| `PaintReport` | `status, createdAt`, `paintId` | The admin queue, and the duplicate check. |
| `PaintReport` | unique partial `paintId, reporterId` where status is OPEN | Database enforcement of one open report per account per paint. |
| `RateLimit` | `resetAt` | Opportunistic deletion of expired counters. |
| `Session`, `Account`, `Report.reporterId`, `PaintReport.reporterId`, `PaintSubmission.reviewedById` | the foreign key alone | Deleting an account cascades or nulls across all of these, and an admin disabling an account deletes its sessions by `userId`. |

`CollectionItem` needs no extra index: its primary key is `([userId, paintId])`, and `userId`
leads it. The same goes for `Range`, whose `([brandId, name])` unique key leads with `brandId`.

`Paint.rangeId` is deliberately **not** indexed. The only thing that reads it is the seed, which
deletes ranges with no paints, and by that point the imported paints are already gone, so it reads
a nearly empty table. Indexing it would cost a write on every one of the 9,888 rows a reseed
inserts, for no read.

Note for a future reseed at scale: these were all created with a plain `CREATE INDEX`, which locks
writes on the table. The tables were tiny when it ran. Use `CREATE INDEX CONCURRENTLY` by hand if
one of them ever gets large.

## Loading data

`npm run db:seed` replaces the imported paints (every source named in `RAW_BRANDS`, `miniature-paints` unless a brand says otherwise) with the contents of `data/raw/`, leaving out the rows listed in `data/excluded.md`. Brands are upserted, and ranges left with no paints are removed. Paints with source `community` are kept; if an imported paint now has the same id, the community one stays (`skipDuplicates`). Brands and their aliases are set in `RAW_BRANDS` in `scripts/lib/raw.ts`.

The other way paints get in is an approved submission: `approveSubmission` in `src/server/actions/admin.ts` creates the paint, its range if new, and Lab values, with an id from `paintIdFor` in `src/lib/submissions.ts`.
