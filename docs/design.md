# Design

Matchpot's interface follows a quiet, colour-first direction.

## Principles

- Paint colours carry the visual weight; controls remain restrained.
- The background is off-white in light mode, with a corresponding dark theme.
- Search fields are underlined rather than boxed.
- Toolbars use text and icon actions without card borders.
- Small actions use labelled icon buttons with tooltips; primary actions keep text labels.
- Status and meaning never rely on colour alone.

## Responsive layout

Desktop begins at the `md` breakpoint. Phone and desktop layouts are designed separately where their needs differ rather than forcing one arrangement to scale mechanically.

The shared `Page` component provides the standard full-height shell, header and page padding. The home grid, palette generator, authentication pages and admin layout use purpose-specific shells.

## Home page

The home page fills the viewport with real catalogue paints arranged into a seeded colour gradient. Every load chooses a new set. Paint names appear on wider screens and are tinted to sit within each tile. The logo and header controls float over the grid, while a frosted search panel remains the focus.

## Paint and colour pages

The selected colour runs edge to edge within its panel. Transparent paint types use a white-to-colour gradient to communicate their behaviour. Match lists include text labels, symbols and numerical difference values.

## Palette generator

On desktop, palette colours form draggable columns. On touch and keyboard interfaces, explicit move controls provide the same ordering operation. Nearest-paint comparisons stack above a colour on desktop and replace the slot temporarily on phones.

## Typography

The Matchpot wordmark uses Kaushan Script, loaded through `next/font`. All other text uses the system font stack.

## Accessibility

- Inputs and icon controls have accessible names.
- Keyboard focus remains visible.
- Text contrast targets at least 4.5:1.
- Dialogs manage focus and close with Escape.
- Reduced-motion preferences disable nonessential movement.
- Interactive colour tiles are excluded from the tab order where search provides the accessible path to every paint.
