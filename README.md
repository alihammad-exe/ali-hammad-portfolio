# Ali Hammad — Portfolio

A minimalist, technical-manual inspired personal portfolio built with plain HTML, CSS, and Vanilla JavaScript—designed for zero-build deployment on **GitHub Pages** and custom domains.

## File Structure

- `index.html` — Main single-page application with separate tabbed views (`[About]`, `[Projects]`, `[Research]`, `[Open Source]`, `[Experience]`).
- `404.html` — Fallback page for GitHub Pages.
- `.nojekyll` — Disables Jekyll processing on GitHub Pages.
- `assets/profile.jpg` — Profile portrait.
- `css/themes.css` — Color and scene tokens for **Dark**, **Bright**, **Starry**, and **Cyberpunk**.
- `css/styles.css` — Layout, `Inter` / `JetBrains Mono` / `Newsreader` typography, wavy link animations, and scene overlays.
- `js/themes.js` — **Theme Registry**: add or rename themes here without touching HTML.
- `js/data.js` — **Content Config**: edit your bio, public repositories, research papers, open-source contributions, and experience.
- `js/starfield.js` — Multi-layered twinkling stars + shooting-star meteor canvas for the **Starry** theme.
- `js/cyberpunk.js` — Blade Runner 2049 / Neo-Tokyo neon rain scene for the **Cyberpunk** theme.
- `js/jazz.js` — Self-contained 3-minute atmospheric saxophone nu-jazz / deep-house engine (optional `CUSTOM_AUDIO_URL` slot for your own MP3).
- `js/app.js` — Theme manager, tab-view router (opens sections separately without scrolling), and safe DOM renderers.

## How to Add a New Theme

1. Open `css/themes.css`, copy one `[data-theme="..."] { ... }` block, rename it (for example, `[data-theme="solarized"]`), and adjust the CSS variables.
2. Open `js/themes.js` and add a matching object inside `THEME_REGISTRY`:
   ```js
   {
     id: "solarized",
     label: "Solarized",
     title: "Custom solarized theme",
     useStarfield: false
   }
   ```
3. Refresh the page—the new theme button appears automatically in the top bar.

## How to Add a New Research Paper Later

1. Push your research paper and code to a public repository under `https://github.com/alihammad-exe`.
2. Open `js/data.js` and add a new object to `PORTFOLIO_DATA.research` with `githubRepo` pointing to that repository and your detailed notes inside `writeup: [ ... ]`.

## Deploying to GitHub Pages & Custom Domain

1. Push all files from this folder to a GitHub repository (e.g. `alihammad-exe.github.io` or `portfolio`).
2. In **Settings -> Pages -> Build and deployment**, set Source to **Deploy from a branch** (`main`, `/ (root)`).
3. To attach a live custom domain, enter your domain under **Settings -> Pages -> Custom domain** (which creates a `CNAME` file) and configure your registrar's `A` / `CNAME` DNS records pointing to GitHub Pages.
