# Catalogue sources and limitations

Matchpot does not treat manufacturer charts as measured physical paint samples. Catalogue colours are community or chart-derived, marked `unverified`, and intended as a practical starting point.

## Miniature Paints

Most files in `data/raw/` come from the [Miniature Paints](https://github.com/Arcturus5404/miniature-paints) repository maintained by the Miniature Painter Pro team.

- Licence: MIT
- Copyright: Copyright (c) 2022 Rick Fleuren
- Licence text: `data/raw/LICENSE-miniature-paints.txt`
- Matchpot source value: `miniature-paints`

The repository states that paint information was collected from public sources but does not identify an original source for every colour. Matchpot therefore stores these values with `confidence: "unverified"`.

The imported brand files are listed in `RAW_BRANDS` in `scripts/lib/raw.ts`. Pantone and RAL colour standards are excluded because they are not paint ranges, and Creature is excluded because it substantially duplicates Monument Pro Acryl.

## Citadel additions

`data/raw/Citadel_Additions.md` contains 33 colours missing from the community Citadel file. They derive from Games Workshop web colours published in the SimoGecko CitadelColours table. That table did not state a licence when the values were collected.

Shade and Contrast entries in that source provide dark and light swatch endpoints. The additions use the same interpolation position as existing paints of those ranges. Matchpot stores them with source `gw-official` and confidence `unverified`.

## Warhammer Tone Pro

`data/raw/Warhammer_Tone_Pro.md` contains 150 colours sampled from the publicly displayed Warhammer Tone Pro range chart. Each value is the median of a patch inside the printed swatch. The file header records the sampling method.

Matchpot stores these values with source `gw-tone-pro-chart` and confidence `unverified`. No claim is made that the manufacturer chart is covered by Matchpot's MIT licence.

## Humbrol conversion data

`data/calibration/humbrol-tamiya.json` contains Tamiya-to-Humbrol conversion pairs extracted from Humbrol's public conversion table. The JSON records the source URL and retrieval date. The original complete webpage is not redistributed.

`npm run calibrate` compares those manufacturer choices with Matchpot's CIEDE2000 ranking and writes `data/calibration/humbrol-tamiya.md`.

## Data-quality exclusions

`npm run data:check` applies the rules in `src/lib/data-quality.ts` and writes `data/excluded.md`.

Rows are excluded when they are not colours, such as thinners, mediums, varnishes and clear coats, or when their values appear to be page-background or placeholder colours. The current catalogue keeps 9,888 paints and excludes 150 rows.

## Known limitations

- Manufacturers generally publish charts and product images rather than measured Lab, RGB or hex values.
- Some source values are obvious display approximations, including pure primary colours and near-white page backgrounds.
- Finish and paint type are inferred from brand, range, name and code when the source does not provide them.
- Translucent paints are sampled inconsistently. Citadel shades may represent a thin coat over white while another brand's wash represents the bottle colour. Those values are not directly comparable.
- A screen colour cannot represent opacity, pigment behaviour, surface finish, thinning, undercoat or lighting.

See `THIRD_PARTY_NOTICES.md` for licensing and trademark notices.
