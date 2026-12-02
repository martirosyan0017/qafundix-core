# QAFundix brand assets

The QAFundix logo: two corner brackets that lock together, white (or black) and orange, next to
the "QAFundix" wordmark with "ix" in orange. Flat shapes only: no gradients, glows, shadows or 3D.

| Colour   | Hex       | Use                                         |
| -------- | --------- | ------------------------------------------- |
| Orange   | `#F88818` | the orange bracket, "ix", accents           |
| Black    | `#0B0B0C` | logo on light backgrounds, dashboard header |
| Charcoal | `#1E1F23` | dark surfaces                               |
| White    | `#FFFFFF` | logo on dark backgrounds                    |

| Folder      | Files                                                                                                   | Use                               |
| ----------- | ------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `logo/`     | `qafundix-logo-on-dark` / `-on-light` (`.svg`, transparent `.png` 1600 px)                              | README, documents, slides         |
| `symbol/`   | `qafundix-symbol-on-dark` / `-on-light` (`.svg`, `.png` 512 px)                                         | avatars, app icons, small places  |
| `wordmark/` | `qafundix-wordmark-on-dark` / `-on-light` (`.svg`, `.png` 1200 px)                                      | where the symbol is already shown |
| `compact/`  | `qafundix-logo-compact-on-dark` / `-on-light` (`.svg`, `.png` 480 px)                                   | the dashboard header and footer   |
| `favicon/`  | `favicon.svg`, `favicon.ico` (16/32/48), `favicon-16/32/48.png`, `apple-touch-icon.png`, `icon-512.png` | browser tabs, bookmarks           |

"On dark" files have white parts for dark backgrounds; "on light" files have black parts.

All files are generated from [`src/report/brand.ts`](../../src/report/brand.ts) by
`npm run brand:assets`. Change the drawing there, never by editing these files, so the dashboard,
README and favicon stay identical.
