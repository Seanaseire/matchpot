# Paint list CSV

The format for importing paints into a collection (My collection, Add paints, Import a list). It is designed so people and AI tools can write it the same way every time. The reader and the matching rules are in `src/lib/paint-list.ts`; the instructions the site copies for an AI tool are `paintListInstructions()` there.

## Format

```
brand,name,code,range
Citadel,Macragge Blue,,Base
Vallejo,Flat Red,70.957,Model Color
Tamiya,Flat Black,XF-1,
```

| Column | Needed | What it holds |
| --- | --- | --- |
| `brand` | Yes | The maker, as Matchpot names it (Citadel, Vallejo, Army Painter...). Aliases work too: Games Workshop, GW, Mr Color and so on (`RAW_BRANDS` aliases). |
| `name` | Yes | The name as printed, without the brand or code: `Macragge Blue`. |
| `code` | No | The maker's code as printed: `70.957`, `XF-1`, `WP1101`. The surest way to find a paint. |
| `range` | No | The product line: `Base`, `Air`, `Model Color`, `Speedpaint`. Chooses between paints of the same name. |

Rules for writers: the header line first, exactly as above; one paint per line with all four fields (empty ones keep their comma); double quotes around a field with a comma in it, with `""` for a quote inside; nothing else in the file.

## Downloading a collection

Settings has Download CSV (`GET /api/collection`, signed in only), which writes the collection in this format with `writePaintList`: sorted by brand, range and name, with a byte order mark and CRLF line endings so spreadsheets read it as UTF-8. Fields beginning with `=`, `+`, `-`, `@`, tab or a line break are prefixed with `'` so spreadsheets do not run them as formulas. Every catalogue paint written this way reads back as the same paint. A collection over 3,000 paints has to be imported in more than one file.

## What the reader accepts

More than writers should produce: columns in any order and any letter case, extra columns (ignored), no header (the documented order is assumed), blank lines, a byte order mark, and code fences around the list. Lines without a brand or a name are skipped. At most 3,000 paints and 400,000 characters per file.

## How lines are matched

1. The brand, by name or alias, ignoring case and punctuation. Unknown brand: not found.
2. The code, if given, ignoring case and punctuation (`70957` finds `70.957`).
3. Otherwise, or if the code finds nothing, the name, ignoring case, punctuation and a possessive s (`Bugman's Glow` finds `Bugman Glow`).
4. If several paints are left (a code shared by several paints is narrowed by the name first), the range narrows them: the same range first, then one containing the other, so `Speedpaint Set` does not pick `Speedpaint Set 2.0`. If that still leaves several, the everyday pot is taken over Air, Spray, primer and discontinued versions, and the line is shown as guessed.
5. If nothing matched exactly, the closest paint is suggested ("Did you mean…?"), with a tick box:
   - a brand within a typo or two ("Citdel" for Citadel);
   - the brand repeated at the start of the name ("Citadel Nuln Oil");
   - a typo, counting a swap of neighbouring letters as one change ("Orgyn Camo" for Ogryn Camo);
   - an extra or missing word, where one name contains the other and the shorter has at least 5 letters ("Leadbelcher Metal" for Leadbelcher).

   Similarity runs from 0 to 1 (`similarity()`): 0.85 and up is ticked to add, 0.7 to 0.85 is shown unticked, and below 0.7 the line is not found. A made-up name ("Purple Unicorn") or a single short word ("Blue") stays not found.

The check shows found, guessed, suggested and not-found lines, with reasons, before anything is added. Ticked suggestions are added with the rest. Paints already in the collection, and repeated lines, are added once. The collection limit (3,000) applies.
