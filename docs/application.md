# Application functionality

Matchpot helps model painters compare colours across brands and organise paint schemes.

## Search and matching

The main search accepts paint names, product codes, brand names and aliases, or hex colours. Paint pages show exact and close matches from other brands. Results can be filtered by brand, owned paints, metallic or non-metallic finish, and transparent paint types.

Matches are always calculated from colour distance. Users can submit paint records for moderation but cannot submit or edit matches.

When a paint has no compatible close matches, Matchpot shows the nearest compatible paints as "Not close" and may show same-colour paints of a different type separately.

## Colour pages and harmonies

A hex search opens a colour page with the nearest catalogue paints. Paint and colour pages can produce complementary, split-complementary, analogous, triadic and square harmonies. Near-grey colours do not receive hue-based harmonies.

## Palette generator

The palette generator creates two to ten colours. It supports random palettes and harmony-based palettes, starting from a catalogue paint or arbitrary colour.

Users can:

- Lock colours before regenerating
- Add, remove and reorder colours
- Include or exclude brands
- Restrict generation to their collection
- Compare a slot with nearby compatible paints
- Pick a colour from the screen or a local photo
- Copy a shareable palette URL
- Save palettes into projects

Images selected for colour picking stay in the browser and are not uploaded.

## Accounts and projects

Authentication is passwordless, using email links and optionally Google. A username completes the account after first login.

Projects are private by default and contain multiple saved palettes. Projects have an optional description. Palette colours can carry private notes. Owners can edit names, colours, order and notes, or reopen a palette in the generator.

## Collection

A private collection records paints the user owns. It supports search, individual additions, CSV import and CSV export. Match results identify owned paints, and projects can compare their colours against owned alternatives.

## Community

A project can be made public at a stable `/p/<slug>` address and listed in Explore. Public projects are read-only. Signed-in users can save a private copy or report a project. Owners control whether palette notes are public.

## Paint submissions and moderation

Signed-in users can submit a missing paint and track or withdraw pending submissions. Administrators can correct, approve or reject submissions. Approved paints are marked as community-sourced and unverified.

Administrators also review project reports, colour reports and user accounts. Administrator access is checked at both page and data-access boundaries.

## Account controls

Users can download their collection, review account information and delete their account. Account deletion removes login methods, sessions, projects, palettes, collection items and submissions; reports are retained without the reporter identity as described in the privacy policy.
