# Deslopify UI Report — Ali Hammad Portfolio

## Screenshot Note
Headless Edge/Chrome inside this sandboxed environment could not write `before.png` / `after.png` image files to disk, so the audit and verification were performed directly against the rendered DOM/CSS sources and programmatic WCAG contrast checks.

---

## Audit Summary (15 of 21 patterns found, 15 fixed)

| # | Pattern | Where Found | What Changed |
| --- | --- | --- | --- |
| 1 | **Colored stripe on rounded cards** | `css/styles.css` (`.blueprint-note` `border-left: 3px solid var(--accent)`) | Removed the left accent bar and card box; replaced with a plain `.stack-line` paragraph. |
| 2 | **Borders around every block** | `css/styles.css` (`.entry-card`, `.tech-pill`, `.repos-banner`, `.blueprint-note`) | Replaced nested boxed cards/pills/banners with open editorial rows separated by hairline bottom dividers (`border-bottom: 1px solid var(--border-color)`). Kept borders only on interactive controls (`.theme-switcher`, `.writeup-toggle`). |
| 3 | **Colored italic text for accent** | `index.html`, `css/styles.css` (`.editorial-serif` / `Newsreader` italic on `.prose-lead`), `js/app.js` | Removed the `Newsreader` italic font import and `.editorial-serif` class; unified prose in `Inter`. |
| 4 | **All caps label above every heading** | `index.html` (`SEC_01 // OVERVIEW` .. `SEC_05 // TIMELINE`, `EMAIL:`, `GITHUB:`, `THEME: DARK`) | Deleted all `SEC_01 // ...` eyebrow tags; converted `Email:`, `GitHub:`, and footer labels to normal case. |
| 5 | **Badges and dots that mean nothing** | `js/data.js` & `js/app.js` (`PRJ_001`, `RES_001`, `OSS_001`, `EXP_001`, bordered `.tech-pill` chips) | Removed synthetic ID badges (`PRJ_001`, etc.) and bordered tag pills; rendered stack/topics as plain dot-separated metadata (`Python · OpenCV · dlib · SQLite`). |
| 6 | **Monospace labels and inputs** | `index.html`, `css/styles.css`, `js/app.js` (`.mono` on role, contact labels, theme buttons, footer, actions) | Set UI labels, role, theme buttons, action links, and footer in `Inter`; kept `JetBrains Mono` only for `[About]`-style bracket nav and dates/statuses. |
| 8 | **Long titles full of nouns** | `js/data.js` (`knn_classifier_py — Pure Python...`, `TitanLock (Automatic_PC_Locker) — Anti-Tamper...`) | Tightened titles to concise names (`knn_classifier_py`, `BLINK Attendance System`, `TitanLock (Automatic_PC_Locker)`, `ISO Voice Assistant`) and started project descriptions with action verbs. |
| 11 | **Overstuffed screens** | `index.html` & `js/app.js` (dashed `.repos-banner` box, boxed `aboutNote` block) | Replaced the dashed banner box with a single clean intro sentence + inline GitHub link, and turned `aboutNote` into a plain stack line. |
| 14 | **Glass cards** | `css/themes.css` (`rgba(...)` translucent card backgrounds on Bright, Starry, and Cyberpunk) | Replaced translucent card boxes with open background-free rows and solid `--bg-surface` tokens on controls. |
| 15 | **Same radius and shadow on everything** | `css/themes.css` & `css/styles.css` (uniform `--card-radius` and `--shadow-card` across cards, banners, notes) | Removed static card shadows; kept distinct geometry for circular avatar (`50%`), bordered theme/action buttons (`4px–6px`), and flat list rows. |
| 16 | **Light gray text on white / low-contrast muted text** | `css/themes.css` (`--text-muted`: `#6b7280` on Bright = `4.21:1`; `#6b7687` on Dark = `3.81:1`) | Raised `--text-muted` contrast to `7.11:1` on Bright (`#4b5563`) and `6.30:1` on Dark (`#8b95a5`). All themes now exceed `6.3:1` for every text token. |
| 17 | **Animation and motion with nothing to say** | `css/styles.css` (`nebulaDrift` infinite orb loop, infinite `squiggleSlide` loop) & `js/starfield.js` | Removed `nebulaDrift` and infinite `squiggleSlide`; added `@media (prefers-reduced-motion: reduce)` support in both CSS and `js/starfield.js`. Kept the Starry canvas engine because the user explicitly requested an animated starry sky theme. |
| 18 | **Heavy appear animations on every block** | `css/styles.css` (staggered `cardStaggerIn` delays `0.04s–0.16s` + `translateY(-2px)` card hover lift) | Removed staggered card animations and static card hover lift; kept a single `180ms` tab-view fade (`viewFadeIn`). |
| 20 | **Purple gradients** | `css/styles.css` (radial indigo/magenta gradient blobs on Starry `body::before` and Cyberpunk `body::after`) | Removed radial gradient blobs so background layers remain clean and legible. |
| 21 | **Glow, neon and grid lines on dark** | `css/themes.css` & `css/styles.css` (`--accent-glow`, `h1` `text-shadow`, dark-mode grid lines in Starry/Cyberpunk, scanline overlay, `+` corner marks) | Removed box/text glows, removed grid lines on all dark themes (keeping the subtle drafting grid solely on the light Bright blueprint theme), removed scanlines over text, and removed `+` card corner marks. |

### Patterns Not Present (6 of 21)
- **#7 Numbers written as words** — Already uses digits (`128-D`, `2026`).
- **#9 Emoji as icons** — None present.
- **#10 Placeholders instead of avatars, logos and images** — Uses the user's real portrait (`assets/profile.jpg`).
- **#12 Visual metaphors explained with labels** — None present.
- **#13 Demos made of text** — No fake text-only demo section.
- **#19 Proof nobody can check** — No fake testimonials, user counts, or customer logos.

---

## Files Changed
- [index.html](file:///d:/portfolio/index.html)
- [404.html](file:///d:/portfolio/404.html)
- [css/themes.css](file:///d:/portfolio/css/themes.css)
- [css/styles.css](file:///d:/portfolio/css/styles.css)
- [js/data.js](file:///d:/portfolio/js/data.js)
- [js/app.js](file:///d:/portfolio/js/app.js)
- [js/starfield.js](file:///d:/portfolio/js/starfield.js)

---

## What Only You Can Provide
1. **Real project screenshots or short recordings** for `BLINK`, `TitanLock`, or `ISO` (optional, if you later want visual previews inside **My Projects**).
2. **Published paper PDF / arXiv links** (`paperUrl` in [js/data.js](file:///d:/portfolio/js/data.js)) once your formal manuscripts are ready.
3. **Custom live domain** (`CNAME` file / GitHub Pages settings) when connecting your domain.
