/*
 * ============================================================================
 * EXTENSIBLE THEME REGISTRY (js/themes.js)
 * ============================================================================
 * Defines every theme available in the top theme switcher.
 *
 * HOW TO ADD A NEW THEME:
 *   1. Add `[data-theme="your-id"] { ... }` in `css/themes.css`.
 *   2. Add a new object to `THEME_REGISTRY` below with:
 *        - id: exact string matching `data-theme="..."` in CSS
 *        - label: button text displayed in the top bar
 *        - title: tooltip shown when hovering the button
 *        - scene: "none" | "starry" | "cyberpunk" (controls background canvas)
 *   No HTML changes are needed—`js/app.js` renders buttons from this list.
 * ============================================================================
 */

const THEME_REGISTRY = [
  {
    id: "dark",
    label: "Dark",
    title: "Simple, minimal dark notebook theme",
    scene: "none"
  },
  {
    id: "bright",
    label: "Bright",
    title: "Blueprint drafting-paper theme",
    scene: "none"
  },
  {
    id: "starry",
    label: "Starry",
    title: "Animated starry night sky with shooting stars",
    scene: "starry"
  },
  {
    id: "cyberpunk",
    label: "Cyberpunk",
    title: "Blade Runner inspired futuristic neon rain scene",
    scene: "cyberpunk"
  },
  {
    id: "winter-arc",
    label: "Winter Arc",
    title: "Winter night with colorful icicle lights and ASCII snow",
    scene: "winter-arc"
  }
];
