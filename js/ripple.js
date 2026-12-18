/*
 * ============================================================================
 * SUBTLE WATER-DROP RIPPLE EFFECT (js/ripple.js)
 * ============================================================================
 * Renders delicate, concentric, decelerating water-drop ripples wherever the
 * user clicks or taps on the screen — across all themes (dark, bright,
 * starry, cyberpunk).
 *
 * DESIGN & PERFORMANCE:
 *   - Uses an on-demand `requestAnimationFrame` loop: sleeps at 0% CPU when
 *     no ripples are active, wakes immediately on `pointerdown`, and halts
 *     automatically as soon as the final ring fades out.
 *   - Pre-allocated ring pool prevents garbage-collection stutter.
 *   - Theme-adaptive subtle stroke colors so ripples feel native on every
 *     theme without distracting from reading.
 *   - Caps DPR at 2 (1.5 on narrow mobile screens) and honors
 *     `prefers-reduced-motion: reduce`.
 * ============================================================================
 */

(function () {
  const canvas = document.getElementById("ripple-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  /*
   * --------------------------------------------------------------------------
   * TUNING CONSTANTS (Adjust feel, size, or subtlety here)
   * --------------------------------------------------------------------------
   */
  const CONFIG = {
    POOL_SIZE: 10,
    MAX_DT: 0.05,
    DURATION_SEC: 1.05,     /* Total graceful fade duration per drop */
    OUTER_RADIUS: 68,       /* Final radius of primary ring (px) */
    INNER_RADIUS: 42,       /* Final radius of trailing secondary ring (px) */
    BASE_ALPHA: 0.28,       /* Kept whisper-light so text stays crystal clear */
    LINE_WIDTH: 1.15
  };

  /* Theme-matched delicate water-surface reflection colors (RGB tuples) */
  const THEME_COLORS = {
    dark:      { primary: [164, 196, 255], secondary: [226, 236, 250] },
    bright:    { primary: [29,  78,  216], secondary: [59,  130, 246] },
    starry:    { primary: [191, 217, 255], secondary: [255, 224, 125] },
    cyberpunk: { primary: [0,   229, 255], secondary: [255, 158, 44]  }
  };

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0;
  let height = 0;
  let dpr = 1;
  let animationId = null;
  let lastTime = 0;
  let cursor = 0;

  /* Pre-allocated pool of water-drop ripple events */
  const pool = Array.from({ length: CONFIG.POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    age: 0,
    duration: CONFIG.DURATION_SEC,
    outerR: CONFIG.OUTER_RADIUS,
    innerR: CONFIG.INNER_RADIUS,
    primaryRgb: THEME_COLORS.dark.primary,
    secondaryRgb: THEME_COLORS.dark.secondary
  }));

  /* Gentle cubic ease-out mimics surface tension slowing an expanding wave */
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const dprLimit = width < 640 ? 1.5 : 2;
    dpr = Math.min(window.devicePixelRatio || 1, dprLimit);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  function getActivePalette() {
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    return THEME_COLORS[theme] || THEME_COLORS.dark;
  }

  function spawnRipple(x, y) {
    if (reducedMotionQuery.matches || document.hidden) return;
    if (width === 0 || height === 0) resize();

    const palette = getActivePalette();
    const r = pool[cursor];
    cursor = (cursor + 1) % pool.length;

    r.active = true;
    r.x = x;
    r.y = y;
    r.age = 0;
    r.duration = CONFIG.DURATION_SEC;
    r.outerR = CONFIG.OUTER_RADIUS + (Math.random() * 14 - 7);
    r.innerR = CONFIG.INNER_RADIUS + (Math.random() * 10 - 5);
    r.primaryRgb = palette.primary;
    r.secondaryRgb = palette.secondary;

    if (animationId === null) {
      lastTime = performance.now();
      animationId = window.requestAnimationFrame(renderFrame);
    }
  }

  /*
   * On-Demand Animation Loop
   * Draws active concentric ripples and immediately stops when all finish.
   */
  function renderFrame(now) {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DT);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    let anyActive = false;

    for (let i = 0; i < pool.length; i++) {
      const r = pool[i];
      if (!r.active) continue;

      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        r.active = false;
        continue;
      }
      anyActive = true;

      /* 1. Primary expanding water wave */
      const e1 = easeOutCubic(t);
      const radius1 = 4 + r.outerR * e1;
      const alpha1 = CONFIG.BASE_ALPHA * Math.pow(1 - t, 1.85);
      const pr = r.primaryRgb;

      ctx.strokeStyle = `rgba(${pr[0]}, ${pr[1]}, ${pr[2]}, ${alpha1.toFixed(3)})`;
      ctx.lineWidth = CONFIG.LINE_WIDTH * (1 - t * 0.45);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius1, 0, Math.PI * 2);
      ctx.stroke();

      /* 2. Delayed trailing concentric wave (starts at 14% progress) */
      if (t > 0.14) {
        const t2 = (t - 0.14) / 0.86;
        const e2 = easeOutCubic(t2);
        const radius2 = 2 + r.innerR * e2;
        const alpha2 = (CONFIG.BASE_ALPHA * 0.72) * Math.pow(1 - t2, 1.9);
        const sr = r.secondaryRgb;

        ctx.strokeStyle = `rgba(${sr[0]}, ${sr[1]}, ${sr[2]}, ${alpha2.toFixed(3)})`;
        ctx.lineWidth = CONFIG.LINE_WIDTH * 0.8 * (1 - t2 * 0.5);
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius2, 0, Math.PI * 2);
        ctx.stroke();
      }

      /* 3. Whisper-soft water-drop surface glint at initial impact */
      if (t < 0.24) {
        const tg = t / 0.24;
        const ga = (CONFIG.BASE_ALPHA * 0.55) * (1 - tg);
        ctx.fillStyle = `rgba(${pr[0]}, ${pr[1]}, ${pr[2]}, ${ga.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.2 + tg * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (anyActive) {
      animationId = window.requestAnimationFrame(renderFrame);
    } else {
      animationId = null;
      ctx.clearRect(0, 0, width, height);
    }
  }

  /*
   * Event Listeners
   */
  resize();
  window.addEventListener("pointerdown", (event) => {
    spawnRipple(event.clientX, event.clientY);
  }, { passive: true });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 140);
  }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && animationId !== null) {
      window.cancelAnimationFrame(animationId);
      animationId = null;
      for (let i = 0; i < pool.length; i++) pool[i].active = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  });
})();
