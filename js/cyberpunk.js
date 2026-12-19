/*
 * ============================================================================
 * BLADE RUNNER / NEO-TOKYO SCENE ENGINE (js/cyberpunk.js)
 * ============================================================================
 * High-performance, zero-dependency Canvas 2D renderer targeting 60 FPS on CPU
 * for the "cyberpunk" theme.
 *
 * 5-LAYER PARALLAX DEPTH STACK (BACK -> FRONT):
 *   1. Atmospheric sky gradient, drifting smog clouds & rare cloud flashes
 *   2. Far brutalist arcology skyline (offscreen cached) + blinking beacons
 *   3. Midground Neo-Tokyo skyline, vertical Japanese neon signs & holograms
 *   4. Aerial AV/spinner traffic ribbons & volumetric sweeping searchlights
 *   5. 3-layer interactive rain, light-beam catch, ripples, steam & film grain
 *
 * PERFORMANCE RULES:
 *   - Device pixel ratio capped at 2; debounced resize without flicker
 *   - Delta-time physics clamped to <= 0.05s
 *   - All heavy glows, skylines, signs, holograms & grain cached offscreen once
 *   - Zero `ctx.shadowBlur` calls inside per-frame loops
 *   - Pre-allocated particle pools for rain, ripples, steam, clicks & sparks
 *   - Full `visibilitychange` pause, `prefers-reduced-motion` static frame, and
 *     clean `destroy()` teardown on theme switch
 * ============================================================================
 */

(function () {
  const canvas = document.getElementById("cyberpunk-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  /*
   * --------------------------------------------------------------------------
   * TUNING CONSTANTS (Edit these values to customize scene density & mood)
   * --------------------------------------------------------------------------
   */
  const CONFIG = {
    DPR_CAP: 1.5,
    MAX_DT: 0.05,
    RESIZE_DEBOUNCE_MS: 140,

    /* Rain layer counts (scaled modestly on narrow mobile viewports) */
    RAIN_FAR_COUNT: 110,
    RAIN_MID_COUNT: 76,
    RAIN_NEAR_COUNT: 34,
    RAIN_SLANT: -0.17,
    CURSOR_WIND_RADIUS: 135,
    CURSOR_WIND_FORCE: 240,

    /* City elements */
    SIGN_COUNT_DESKTOP: 10,
    SIGN_COUNT_MOBILE: 4,
    BILLBOARD_COUNT_DESKTOP: 3,
    BILLBOARD_COUNT_MOBILE: 1,
    AV_LANE_COUNT: 3,
    AV_PER_LANE: 3,

    /* Volumetric searchlights */
    SEARCHLIGHT_SPEED: 0.24,
    SEARCHLIGHT_CURSOR_STRENGTH: 0.22,

    /* Atmospheric pacing (seconds) */
    LIGHTNING_MIN_SEC: 15,
    LIGHTNING_MAX_SEC: 30,
    GLITCH_MIN_SEC: 6,
    GLITCH_MAX_SEC: 12,

    /* Particle pool capacities */
    RIPPLE_POOL_SIZE: 48,
    STEAM_POOL_SIZE: 14,
    CLICK_RIPPLE_POOL_SIZE: 6,
    SPARK_POOL_SIZE: 40,

    /* Subtle cinema film grain alpha */
    GRAIN_ALPHA: 0.036,

    /* Japanese vertical neon sign vocabulary */
    JP_WORDS: [
      "電脳", "未来", "ネオン", "東京", "サイバー",
      "夜光", "電気", "屋台", "信号", "記憶"
    ],

    /* CJK-safe font stack across Windows / macOS / Linux */
    JP_FONT_STACK: '"Yu Gothic", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Meiryo", sans-serif'
  };

  /*
   * --------------------------------------------------------------------------
   * COLOR PALETTE (Blade Runner 2049 / Rainy Shinjuku at 02:00 AM)
   * --------------------------------------------------------------------------
   */
  const PALETTE = {
    cyan: [0, 229, 255],
    teal: [24, 240, 216],
    crimson: [255, 42, 109],
    coral: [255, 59, 92],
    amber: [255, 158, 44],
    gold: [255, 190, 85],
    redBeacon: [255, 54, 72],
    warmWin: "rgba(255, 190, 105, ",
    coolWin: "rgba(110, 220, 255, "
  };

  const SIGN_THEMES = [
    { rgb: PALETTE.cyan, hex: "#00e5ff", border: "rgba(0, 229, 255, 0.55)" },
    { rgb: PALETTE.crimson, hex: "#ff2a6d", border: "rgba(255, 42, 109, 0.55)" },
    { rgb: PALETTE.amber, hex: "#ff9e2c", border: "rgba(255, 158, 44, 0.55)" },
    { rgb: PALETTE.teal, hex: "#18f0d8", border: "rgba(24, 240, 216, 0.5)" },
    { rgb: PALETTE.coral, hex: "#ff3b5c", border: "rgba(255, 59, 92, 0.5)" }
  ];

  /*
   * --------------------------------------------------------------------------
   * RUNTIME STATE & PRE-ALLOCATED POOLS
   * --------------------------------------------------------------------------
   */
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");

  let active = false;
  let running = false;
  let listenersBound = false;
  let animationId = null;
  let resizeTimer = null;
  let lastTime = 0;
  let elapsed = 0;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let horizonY = 0;

  /* Pointer tracking (desktop fine pointer only) */
  let pointerX = 0;
  let pointerY = 0;
  let pointerActive = false;
  let pointerVelX = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;
  let lastRawPointerX = 0;

  /* Offscreen caches */
  let bgSkyCanvas = null;
  let farSkylineCanvas = null;
  let midSkylineCanvas = null;
  let puddleBaseCanvas = null;
  let grainPattern = null;
  let fogSprites = [];
  let glowSprites = {};

  /* Scene objects */
  let beacons = [];
  let signs = [];
  let billboards = [];
  let avTraffic = [];
  let searchlights = [];
  let lightning = { timer: 18, intensity: 0, x: 0.5, y: 0.22, secondaryDone: false };
  let tabPulse = 0;

  /* Pre-allocated particle pools (zero per-frame allocations) */
  let rainPool = [];
  let ripplePool = [];
  let rippleCursor = 0;
  let steamPool = [];
  let clickRipplePool = [];
  let clickRippleCursor = 0;
  let sparkPool = [];
  let sparkCursor = 0;

  /*
   * --------------------------------------------------------------------------
   * UTILITY HELPERS
   * --------------------------------------------------------------------------
   */
  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function createOffscreen(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function rgbStr(rgb, a) {
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
  }

  /* Checks if a click hit an interactive UI element (links, buttons, tabs) */
  function isInteractiveTarget(target) {
    if (!target || !target.closest) return false;
    return Boolean(
      target.closest('a, button, input, textarea, select, [role="tab"], [role="button"], .theme-switcher')
    );
  }

  /*
   * --------------------------------------------------------------------------
   * OFFSCREEN SPRITE CACHES (Glows, Fog, Film Grain)
   * --------------------------------------------------------------------------
   */
  function buildGlowSprite(rgb, size) {
    const c = createOffscreen(size, size);
    const gctx = c.getContext("2d");
    const r = size * 0.5;
    const grad = gctx.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, rgbStr(rgb, 1));
    grad.addColorStop(0.22, rgbStr(rgb, 0.52));
    grad.addColorStop(0.55, rgbStr(rgb, 0.14));
    grad.addColorStop(1, rgbStr(rgb, 0));
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    return c;
  }

  function buildSharedSprites() {
    glowSprites = {
      cyan: buildGlowSprite(PALETTE.cyan, 128),
      teal: buildGlowSprite(PALETTE.teal, 128),
      crimson: buildGlowSprite(PALETTE.crimson, 128),
      amber: buildGlowSprite(PALETTE.amber, 128),
      gold: buildGlowSprite(PALETTE.gold, 128),
      red: buildGlowSprite(PALETTE.redBeacon, 64),
      white: buildGlowSprite([235, 248, 255], 64)
    };

    /* Soft drifting smog/fog clouds */
    fogSprites = [PALETTE.cyan, PALETTE.amber, PALETTE.crimson].map((rgb) => {
      const c = createOffscreen(320, 140);
      const fctx = c.getContext("2d");
      fctx.save();
      fctx.scale(1, 0.44);
      const grad = fctx.createRadialGradient(160, 160, 10, 160, 160, 155);
      grad.addColorStop(0, rgbStr(rgb, 0.22));
      grad.addColorStop(0.55, rgbStr(rgb, 0.08));
      grad.addColorStop(1, rgbStr(rgb, 0));
      fctx.fillStyle = grad;
      fctx.fillRect(0, 0, 320, 320);
      fctx.restore();
      return c;
    });

    /* Seamless 128x128 monochrome film grain tile */
    const grain = createOffscreen(128, 128);
    const nctx = grain.getContext("2d");
    const img = nctx.createImageData(128, 128);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    nctx.putImageData(img, 0, 0);
    grainPattern = ctx.createPattern(grain, "repeat");
  }

  /*
   * --------------------------------------------------------------------------
   * LAYER 1 CACHE: Atmospheric Sky Gradient & Horizon Smog Glow
   * --------------------------------------------------------------------------
   */
  function buildSkyCache() {
    bgSkyCanvas = createOffscreen(width, height);
    const sctx = bgSkyCanvas.getContext("2d");

    /* Deep blue-black zenith -> midnight teal -> hazy smog horizon */
    const sky = sctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#02050c");
    sky.addColorStop(0.32, "#071422");
    sky.addColorStop(0.64, "#0d2635");
    sky.addColorStop(0.84, "#24111c");
    sky.addColorStop(0.92, "#2c1b18");
    sky.addColorStop(1, "#06090f");
    sctx.fillStyle = sky;
    sctx.fillRect(0, 0, width, height);

    /* Subtle localized smog pollution glows biased toward flanks */
    const addHaze = (cx, cy, r, rgb, a) => {
      const g = sctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, rgbStr(rgb, a));
      g.addColorStop(1, rgbStr(rgb, 0));
      sctx.fillStyle = g;
      sctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    };

    addHaze(width * 0.14, horizonY * 0.94, width * 0.34, PALETTE.cyan, 0.16);
    addHaze(width * 0.86, horizonY * 0.92, width * 0.34, PALETTE.amber, 0.15);
    addHaze(width * 0.28, horizonY * 0.98, width * 0.24, PALETTE.crimson, 0.12);
    addHaze(width * 0.72, horizonY * 0.98, width * 0.24, PALETTE.teal, 0.08);

    /* Bake subtle monochrome film grain ONCE into sky cache (zero per-frame overhead) */
    if (grainPattern) {
      sctx.save();
      sctx.globalAlpha = CONFIG.GRAIN_ALPHA;
      sctx.fillStyle = grainPattern;
      sctx.fillRect(0, 0, width, height);
      sctx.restore();
    }
  }

  /*
   * --------------------------------------------------------------------------
   * LAYER 2 CACHE: Far Brutalist Arcology Skyline + Blinking Aviation Beacons
   * --------------------------------------------------------------------------
   */
  function buildFarSkyline() {
    const padX = 24;
    farSkylineCanvas = createOffscreen(width + padX * 2, height);
    const bctx = farSkylineCanvas.getContext("2d");
    beacons = [];

    let x = 0;
    const totalW = width + padX * 2;
    const centerLeft = width * 0.3 + padX;
    const centerRight = width * 0.7 + padX;

    while (x < totalW) {
      const bw = rand(56, 138);
      const inCenter = x + bw * 0.5 > centerLeft && x + bw * 0.5 < centerRight;
      /* Keep center slightly lower so reading area feels open & atmospheric */
      const maxH = inCenter ? height * 0.38 : height * 0.62;
      const minH = inCenter ? height * 0.2 : height * 0.32;
      const bh = rand(minH, maxH);
      const topY = horizonY - bh;

      bctx.fillStyle = "#08121f";

      /* Sloped Tyrell-style brutalist megastructure or stepped tower */
      const style = Math.random();
      if (style < 0.3) {
        const inset = bw * rand(0.14, 0.28);
        bctx.beginPath();
        bctx.moveTo(x, horizonY);
        bctx.lineTo(x + inset, topY);
        bctx.lineTo(x + bw - inset, topY);
        bctx.lineTo(x + bw, horizonY);
        bctx.closePath();
        bctx.fill();
      } else {
        bctx.fillRect(x, topY, bw, bh);
        /* Stepped upper tier */
        if (Math.random() < 0.65) {
          const tw = bw * rand(0.42, 0.7);
          const th = rand(18, 52);
          const tx = x + (bw - tw) * rand(0.15, 0.85);
          bctx.fillRect(tx, topY - th, tw, th);

          /* Spire antenna + aviation warning beacon */
          if (Math.random() < 0.65) {
            const sx = tx + tw * 0.5;
            const sh = rand(22, 54);
            bctx.fillRect(sx - 1, topY - th - sh, 2, sh);
            beacons.push({
              x: sx - padX,
              y: topY - th - sh,
              phase: rand(0, Math.PI * 2),
              speed: rand(1.1, 2.2),
              size: rand(14, 22)
            });
          }
        }
      }

      /* Faint cyan/amber edge rim highlight on select brutalist silhouettes */
      if (Math.random() < 0.4) {
        bctx.fillStyle = Math.random() < 0.5 ? "rgba(0, 229, 255, 0.08)" : "rgba(255, 158, 44, 0.07)";
        bctx.fillRect(x, topY, 1.5, bh * 0.75);
      }

      x += bw - rand(4, 18);
    }

    /* Aerial perspective haze fade along bottom of far skyline */
    const haze = bctx.createLinearGradient(0, horizonY - height * 0.28, 0, horizonY);
    haze.addColorStop(0, "rgba(13, 38, 53, 0)");
    haze.addColorStop(1, "rgba(19, 34, 48, 0.55)");
    bctx.fillStyle = haze;
    bctx.fillRect(0, horizonY - height * 0.28, totalW, height * 0.28);
  }

  /*
   * --------------------------------------------------------------------------
   * LAYER 3 CACHE: Midground Neo-Tokyo Skyline with Irregular Window Grids
   * --------------------------------------------------------------------------
   */
  function buildMidSkyline() {
    const padX = 36;
    midSkylineCanvas = createOffscreen(width + padX * 2, height);
    const mctx = midSkylineCanvas.getContext("2d");

    const totalW = width + padX * 2;
    const centerLeft = width * 0.28 + padX;
    const centerRight = width * 0.72 + padX;
    let x = 0;

    while (x < totalW) {
      const bw = rand(48, 114);
      const midX = x + bw * 0.5;
      const inCenter = midX > centerLeft && midX < centerRight;

      const bh = inCenter
        ? rand(height * 0.14, height * 0.27)
        : rand(height * 0.28, height * 0.58);
      const topY = horizonY - bh;

      mctx.fillStyle = "#050911";
      mctx.fillRect(x, topY, bw, bh);

      /* Subtle structural rim border */
      mctx.fillStyle = "rgba(0, 229, 255, 0.06)";
      mctx.fillRect(x, topY, bw, 1);

      /* Rooftop AC / mechanical units */
      if (Math.random() < 0.75) {
        const uw = bw * rand(0.22, 0.48);
        const uh = rand(6, 16);
        mctx.fillStyle = "#070c16";
        mctx.fillRect(x + rand(4, bw - uw - 4), topY - uh, uw, uh);
      }

      /* Irregular procedural window clusters (avoiding uniform checkerboard) */
      const cols = Math.floor((bw - 12) / 9);
      const rows = Math.floor((bh - 18) / 11);
      const dominantWarm = Math.random() < 0.58;
      const buildingDim = inCenter ? 0.35 : 0.78;

      for (let r = 0; r < rows; r++) {
        /* Occasional dark mechanical/service floor */
        if (Math.random() < 0.28) continue;
        const rowLitBias = Math.random() < 0.32 ? 0.55 : 0.16;

        for (let c = 0; c < cols; c++) {
          if (Math.random() > rowLitBias) continue;
          const wx = x + 6 + c * 9;
          const wy = topY + 10 + r * 11;
          const ww = Math.random() < 0.25 ? 6 : 4;
          const wh = 4;

          const useWarm = Math.random() < (dominantWarm ? 0.75 : 0.25);
          const alpha = rand(0.14, 0.44) * buildingDim;
          mctx.fillStyle = (useWarm ? PALETTE.warmWin : PALETTE.coolWin) + alpha.toFixed(3) + ")";
          mctx.fillRect(wx, wy, ww, wh);
        }
      }

      x += bw + rand(-8, 12);
    }

    /* Wet haze grounding lower street line */
    const streetHaze = mctx.createLinearGradient(0, horizonY - 60, 0, horizonY);
    streetHaze.addColorStop(0, "rgba(10, 18, 30, 0)");
    streetHaze.addColorStop(1, "rgba(16, 12, 22, 0.7)");
    mctx.fillStyle = streetHaze;
    mctx.fillRect(0, horizonY - 60, totalW, 60);
  }

  /*
   * --------------------------------------------------------------------------
   * VERTICAL JAPANESE NEON SIGNS (Pre-rendered Halo + Core Canvases)
   * --------------------------------------------------------------------------
   * Uses `shadowBlur` ONCE during offscreen sprite creation — never per frame!
   */
  function buildNeonSignSprite(word, theme, fontSize) {
    const chars = Array.from(word);
    const pad = 28;
    const cellH = Math.round(fontSize * 1.18);
    const boxW = Math.round(fontSize * 1.65);
    const boxH = chars.length * cellH + 18;
    const totalW = boxW + pad * 2;
    const totalH = boxH + pad * 2;

    /* 1. Blurred neon outer halo canvas */
    const haloCanvas = createOffscreen(totalW, totalH);
    const hctx = haloCanvas.getContext("2d");
    hctx.font = `700 ${fontSize}px ${CONFIG.JP_FONT_STACK}`;
    hctx.textAlign = "center";
    hctx.textBaseline = "middle";

    /* Frame glow */
    hctx.shadowColor = theme.hex;
    hctx.shadowBlur = 20;
    hctx.strokeStyle = rgbStr(theme.rgb, 0.9);
    hctx.lineWidth = 2.6;
    hctx.strokeRect(pad, pad, boxW, boxH);

    /* Character glow (double pass for lush neon tube bleed) */
    hctx.fillStyle = rgbStr(theme.rgb, 0.95);
    chars.forEach((ch, idx) => {
      const cy = pad + 9 + cellH * (idx + 0.5);
      hctx.fillText(ch, pad + boxW * 0.5, cy);
    });
    hctx.shadowBlur = 9;
    chars.forEach((ch, idx) => {
      const cy = pad + 9 + cellH * (idx + 0.5);
      hctx.fillText(ch, pad + boxW * 0.5, cy);
    });

    /* 2. Sharp white-hot inner neon tube core canvas */
    const coreCanvas = createOffscreen(totalW, totalH);
    const cctx = coreCanvas.getContext("2d");
    cctx.fillStyle = "rgba(8, 12, 22, 0.65)";
    cctx.fillRect(pad + 1, pad + 1, boxW - 2, boxH - 2);

    cctx.strokeStyle = theme.border;
    cctx.lineWidth = 1.4;
    cctx.strokeRect(pad, pad, boxW, boxH);

    cctx.font = `700 ${fontSize}px ${CONFIG.JP_FONT_STACK}`;
    cctx.textAlign = "center";
    cctx.textBaseline = "middle";
    cctx.fillStyle = "#fff8f0";
    chars.forEach((ch, idx) => {
      const cy = pad + 9 + cellH * (idx + 0.5);
      cctx.fillText(ch, pad + boxW * 0.5, cy);
    });

    return { haloCanvas, coreCanvas, w: totalW, h: totalH };
  }

  function initSigns() {
    signs = [];
    const isDesktop = width >= 940;
    const count = isDesktop ? CONFIG.SIGN_COUNT_DESKTOP : CONFIG.SIGN_COUNT_MOBILE;
    const safeLeft = Math.max(20, (width - 740) * 0.5 - 12);
    const safeRight = Math.min(width - 20, (width + 740) * 0.5 + 12);

    for (let i = 0; i < count; i++) {
      const word = CONFIG.JP_WORDS[i % CONFIG.JP_WORDS.length];
      const theme = SIGN_THEMES[i % SIGN_THEMES.length];
      const fontSize = isDesktop ? Math.round(rand(15, 22)) : Math.round(rand(12, 15));
      const sprite = buildNeonSignSprite(word, theme, fontSize);

      const leftSide = i % 2 === 0;
      let sx;
      if (isDesktop) {
        const minX = leftSide ? 8 : safeRight - 10;
        const maxX = leftSide ? safeLeft - sprite.w * 0.72 : width - sprite.w * 0.72;
        sx = maxX > minX ? rand(minX, maxX) : leftSide ? 12 : width - sprite.w;
      } else {
        sx = leftSide ? -8 + rand(0, 12) : width - sprite.w + 8 - rand(0, 12);
      }

      const sy = rand(height * 0.14, horizonY - sprite.h * 0.92);
      signs.push({
        sprite,
        theme,
        x: sx,
        y: Math.max(12, sy),
        baseAlpha: isDesktop ? rand(0.68, 0.9) : rand(0.32, 0.45),
        flickerCapable: i === 0 || i === 3, /* Realistic faulty ballast on 1-2 signs */
        flickerTimer: rand(2.5, 6.5),
        flickerActive: 0,
        alpha: 1,
        depth: rand(0.65, 1.0)
      });
    }
  }

  /*
   * --------------------------------------------------------------------------
   * HOLOGRAPHIC BILLBOARDS (Offscreen Base + Animated Scan/Glitch Slices)
   * --------------------------------------------------------------------------
   */
  function buildBillboardSprite(w, h, theme, jpLabel, glyphType) {
    const c = createOffscreen(w, h);
    const bctx = c.getContext("2d");

    /* Translucent smoked holographic backing */
    const bg = bctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, rgbStr(theme.rgb, 0.18));
    bg.addColorStop(1, rgbStr(theme.rgb, 0.05));
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, w, h);

    /* Fine horizontal scanlines pre-baked into sprite */
    bctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    for (let y = 0; y < h; y += 3) {
      bctx.fillRect(0, y, w, 1);
    }

    /* Corner bracket reticles */
    bctx.strokeStyle = rgbStr(theme.rgb, 0.85);
    bctx.lineWidth = 1.6;
    const br = 11;
    bctx.beginPath();
    bctx.moveTo(0, br); bctx.lineTo(0, 0); bctx.lineTo(br, 0);
    bctx.moveTo(w - br, 0); bctx.lineTo(w, 0); bctx.lineTo(w, br);
    bctx.moveTo(0, h - br); bctx.lineTo(0, h); bctx.lineTo(br, h);
    bctx.moveTo(w - br, h); bctx.lineTo(w, h); bctx.lineTo(w, h - br);
    bctx.stroke();

    /* Minimalist geometric icon (cyber-eye / hex / waveform) */
    const gx = w * 0.3;
    const gy = h * 0.5;
    bctx.strokeStyle = rgbStr(theme.rgb, 0.9);
    bctx.lineWidth = 1.4;
    if (glyphType === 0) {
      /* Concentric aperture */
      bctx.beginPath();
      bctx.arc(gx, gy, Math.min(w, h) * 0.24, 0, Math.PI * 2);
      bctx.stroke();
      bctx.beginPath();
      bctx.arc(gx, gy, Math.min(w, h) * 0.11, 0, Math.PI * 2);
      bctx.fillStyle = rgbStr(theme.rgb, 0.65);
      bctx.fill();
    } else if (glyphType === 1) {
      /* Hexagon node */
      const rad = Math.min(w, h) * 0.24;
      bctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k - Math.PI / 6;
        const px = gx + Math.cos(ang) * rad;
        const py = gy + Math.sin(ang) * rad;
        if (k === 0) bctx.moveTo(px, py);
        else bctx.lineTo(px, py);
      }
      bctx.closePath();
      bctx.stroke();
    } else {
      /* Minimalist signal bar set */
      for (let b = 0; b < 5; b++) {
        const bh = (b === 2 ? 0.44 : b === 1 || b === 3 ? 0.3 : 0.18) * h;
        bctx.fillStyle = rgbStr(theme.rgb, 0.72);
        bctx.fillRect(gx - 18 + b * 8, gy - bh * 0.5, 4, bh);
      }
    }

    /* Japanese holographic header + abstract UI readout bars */
    bctx.fillStyle = "#fff9f0";
    bctx.font = `700 ${Math.round(h * 0.25)}px ${CONFIG.JP_FONT_STACK}`;
    bctx.textAlign = "left";
    bctx.textBaseline = "middle";
    bctx.fillText(jpLabel, w * 0.52, h * 0.4);

    bctx.fillStyle = rgbStr(theme.rgb, 0.55);
    bctx.fillRect(w * 0.52, h * 0.62, w * 0.36, 2.5);
    bctx.fillStyle = rgbStr(theme.rgb, 0.3);
    bctx.fillRect(w * 0.52, h * 0.72, w * 0.24, 2);

    return c;
  }

  function initBillboards() {
    billboards = [];
    const isDesktop = width >= 980;
    const count = isDesktop ? CONFIG.BILLBOARD_COUNT_DESKTOP : CONFIG.BILLBOARD_COUNT_MOBILE;
    const safeLeft = Math.max(20, (width - 740) * 0.5 - 24);
    const safeRight = Math.min(width - 20, (width + 740) * 0.5 + 24);

    const defs = [
      { label: "電脳", theme: SIGN_THEMES[0], glyph: 0 },
      { label: "未来", theme: SIGN_THEMES[2], glyph: 1 },
      { label: "東京", theme: SIGN_THEMES[1], glyph: 2 }
    ];

    for (let i = 0; i < count; i++) {
      const def = defs[i % defs.length];
      const bw = isDesktop ? Math.min(182, Math.max(122, (width - 780) * 0.42)) : 124;
      const bh = Math.round(bw * 0.48);
      const sprite = buildBillboardSprite(bw, bh, def.theme, def.label, def.glyph);

      let bx;
      let by;
      if (isDesktop) {
        if (i === 0) {
          bx = clamp(safeLeft - bw - 12, 16, width - bw - 16);
          by = height * 0.24;
        } else if (i === 1) {
          bx = clamp(safeRight + 12, 16, width - bw - 16);
          by = height * 0.18;
        } else {
          bx = clamp(safeRight + 18, 16, width - bw - 16);
          by = horizonY - bh - 56;
        }
      } else {
        bx = width - bw - 12;
        by = 18;
      }

      billboards.push({
        sprite,
        theme: def.theme,
        x: bx,
        y: by,
        w: bw,
        h: bh,
        baseAlpha: isDesktop ? 0.62 : 0.28,
        scanPos: Math.random(),
        scanSpeed: rand(0.18, 0.3),
        glitchTimer: rand(CONFIG.GLITCH_MIN_SEC, CONFIG.GLITCH_MAX_SEC),
        glitchRemaining: 0,
        bobPhase: rand(0, Math.PI * 2)
      });
    }
  }

  /*
   * --------------------------------------------------------------------------
   * LAYER 4: Aerial AV/Spinner Traffic & Volumetric Searchlights
   * --------------------------------------------------------------------------
   */
  function initTrafficAndLights() {
    avTraffic = [];
    for (let lane = 0; lane < CONFIG.AV_LANE_COUNT; lane++) {
      const dir = lane % 2 === 0 ? 1 : -1;
      const laneY = height * (0.2 + lane * 0.13);
      const depth = 0.45 + lane * 0.26;
      for (let i = 0; i < CONFIG.AV_PER_LANE; i++) {
        const trailLen = 14;
        const trail = [];
        const startX = rand(0, width);
        for (let t = 0; t < trailLen; t++) {
          trail.push({ x: startX, y: laneY });
        }
        avTraffic.push({
          x: startX,
          y: laneY,
          baseY: laneY,
          dir,
          depth,
          speed: rand(26, 48) * (0.65 + depth * 0.6),
          wobblePhase: rand(0, Math.PI * 2),
          trail,
          trailHead: 0,
          trailTick: 0,
          headSprite: dir > 0 ? glowSprites.cyan : glowSprites.gold
        });
      }
    }

    searchlights = [
      {
        originXRatio: 0.16,
        baseAngle: -Math.PI * 0.38,
        amp: 0.22,
        speed: CONFIG.SEARCHLIGHT_SPEED * 0.85,
        phase: 0.6,
        spread: 0.072,
        rgb: PALETTE.cyan,
        alpha: 0.072,
        currentAngle: -Math.PI * 0.38,
        angleVel: 0,
        tracksCursor: false
      },
      {
        originXRatio: 0.82,
        baseAngle: -Math.PI * 0.62,
        amp: 0.2,
        speed: CONFIG.SEARCHLIGHT_SPEED,
        phase: 2.1,
        spread: 0.088,
        rgb: PALETTE.amber,
        alpha: 0.088,
        currentAngle: -Math.PI * 0.62,
        angleVel: 0,
        tracksCursor: true /* Lead spotlight tracks desktop cursor with spring damping */
      },
      {
        originXRatio: 0.54,
        baseAngle: -Math.PI * 0.5,
        amp: 0.18,
        speed: CONFIG.SEARCHLIGHT_SPEED * 0.62,
        phase: 4.3,
        spread: 0.055,
        rgb: PALETTE.crimson,
        alpha: 0.042,
        currentAngle: -Math.PI * 0.5,
        angleVel: 0,
        tracksCursor: false
      }
    ];
  }

  /*
   * --------------------------------------------------------------------------
   * LAYER 5: Pre-Allocated Rain, Ripples, Steam, Click Flare & Sparks Pools
   * --------------------------------------------------------------------------
   */
  function buildPuddleCache() {
    const stripH = Math.max(54, Math.round(height - horizonY));
    puddleBaseCanvas = createOffscreen(width, stripH);
    const pctx = puddleBaseCanvas.getContext("2d");
    const g = pctx.createLinearGradient(0, 0, 0, stripH);
    g.addColorStop(0, "rgba(10, 14, 24, 0.88)");
    g.addColorStop(0.25, "rgba(6, 9, 16, 0.94)");
    g.addColorStop(1, "rgba(3, 4, 8, 0.98)");
    pctx.fillStyle = g;
    pctx.fillRect(0, 0, width, stripH);

    /* Thin wet specular sheen line along horizon */
    const sheen = pctx.createLinearGradient(0, 0, width, 0);
    sheen.addColorStop(0, "rgba(0, 229, 255, 0.2)");
    sheen.addColorStop(0.32, "rgba(255, 42, 109, 0.16)");
    sheen.addColorStop(0.68, "rgba(255, 158, 44, 0.2)");
    sheen.addColorStop(1, "rgba(0, 229, 255, 0.16)");
    pctx.fillStyle = sheen;
    pctx.fillRect(0, 0, width, 1.5);
  }

  function resetDrop(d, randomY) {
    const isNear = d.layer === 2;
    const isMid = d.layer === 1;
    d.x = rand(-80, width + 180);
    d.y = randomY ? rand(-40, height) : rand(-90, -10);
    d.vxOffset = 0;
    if (isNear) {
      d.speed = rand(760, 1040);
      d.length = rand(34, 52);
      d.baseAlpha = rand(0.18, 0.34);
      d.lineW = 1.35;
    } else if (isMid) {
      d.speed = rand(490, 680);
      d.length = rand(20, 32);
      d.baseAlpha = rand(0.11, 0.22);
      d.lineW = 1.0;
    } else {
      d.speed = rand(280, 410);
      d.length = rand(10, 17);
      d.baseAlpha = rand(0.05, 0.11);
      d.lineW = 0.7;
    }
    const cPick = Math.random();
    d.rgb = cPick < 0.62 ? PALETTE.cyan : cPick < 0.85 ? PALETTE.amber : PALETTE.crimson;
  }

  function initPools() {
    const scale = width < 640 ? 0.62 : 1;
    const farN = Math.round(CONFIG.RAIN_FAR_COUNT * scale);
    const midN = Math.round(CONFIG.RAIN_MID_COUNT * scale);
    const nearN = Math.round(CONFIG.RAIN_NEAR_COUNT * scale);

    rainPool = [];
    for (let i = 0; i < farN; i++) {
      const d = { layer: 0, x: 0, y: 0, vxOffset: 0, speed: 0, length: 0, baseAlpha: 0, lineW: 0.7, rgb: PALETTE.cyan };
      resetDrop(d, true);
      rainPool.push(d);
    }
    for (let i = 0; i < midN; i++) {
      const d = { layer: 1, x: 0, y: 0, vxOffset: 0, speed: 0, length: 0, baseAlpha: 0, lineW: 1, rgb: PALETTE.cyan };
      resetDrop(d, true);
      rainPool.push(d);
    }
    for (let i = 0; i < nearN; i++) {
      const d = { layer: 2, x: 0, y: 0, vxOffset: 0, speed: 0, length: 0, baseAlpha: 0, lineW: 1.35, rgb: PALETTE.amber };
      resetDrop(d, true);
      rainPool.push(d);
    }

    ripplePool = Array.from({ length: CONFIG.RIPPLE_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, rx: 0, maxRx: 0, alpha: 0, rgb: PALETTE.cyan
    }));

    steamPool = Array.from({ length: CONFIG.STEAM_POOL_SIZE }, (_, idx) => ({
      x: idx % 2 === 0 ? rand(24, width * 0.24) : rand(width * 0.76, width - 24),
      baseX: 0,
      y: rand(horizonY - 20, height),
      size: rand(120, 210),
      speedY: rand(12, 24),
      driftPhase: rand(0, Math.PI * 2),
      alpha: rand(0.035, 0.085),
      spriteIdx: idx % 2 === 0 ? 1 : 0
    }));
    steamPool.forEach((s) => { s.baseX = s.x; });

    clickRipplePool = Array.from({ length: CONFIG.CLICK_RIPPLE_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, radius: 0, maxRadius: 120, alpha: 0, rgb: PALETTE.cyan
    }));

    sparkPool = Array.from({ length: CONFIG.SPARK_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.5, rgb: PALETTE.amber
    }));
  }

  function spawnRipple(x, y, rgb, isNear) {
    const r = ripplePool[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripplePool.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.rx = 2;
    r.maxRx = isNear ? rand(18, 30) : rand(9, 17);
    r.alpha = isNear ? 0.42 : 0.24;
    r.rgb = rgb;
  }

  function triggerClickBurst(cx, cy) {
    const cr = clickRipplePool[clickRippleCursor];
    clickRippleCursor = (clickRippleCursor + 1) % clickRipplePool.length;
    const rgb = Math.random() < 0.5 ? PALETTE.cyan : PALETTE.amber;
    cr.active = true;
    cr.x = cx;
    cr.y = cy;
    cr.radius = 6;
    cr.maxRadius = 115;
    cr.alpha = 0.72;
    cr.rgb = rgb;

    /* Scatter nearby raindrops laterally */
    for (let i = 0; i < rainPool.length; i++) {
      const d = rainPool[i];
      const dx = d.x - cx;
      const dy = d.y - cy;
      const distSq = dx * dx + dy * dy;
      if (distSq < 150 * 150 && distSq > 1) {
        const dist = Math.sqrt(distSq);
        const push = (1 - dist / 150) * 320;
        d.vxOffset += (dx / dist) * push;
      }
    }

    /* Emit a small pool of cooling neon sparks */
    for (let s = 0; s < 10; s++) {
      const sp = sparkPool[sparkCursor];
      sparkCursor = (sparkCursor + 1) % sparkPool.length;
      const ang = rand(0, Math.PI * 2);
      const spd = rand(50, 170);
      sp.active = true;
      sp.x = cx;
      sp.y = cy;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = Math.sin(ang) * spd - 40;
      sp.life = 0;
      sp.maxLife = rand(0.28, 0.58);
      sp.rgb = s % 2 === 0 ? rgb : PALETTE.gold;
    }
  }

  /*
   * --------------------------------------------------------------------------
   * FULL SCENE INITIALIZATION / REBUILD
   * --------------------------------------------------------------------------
   */
  function initScene() {
    width = window.innerWidth;
    height = window.innerHeight;
    /* Cap DPR lower for locked 60 FPS across laptops & phones */
    const dprLimit = width < 640 ? 1.25 : CONFIG.DPR_CAP;
    dpr = Math.min(window.devicePixelRatio || 1, dprLimit);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    horizonY = Math.round(height * 0.87);

    if (!glowSprites.cyan) {
      buildSharedSprites();
    }
    buildSkyCache();
    buildFarSkyline();
    buildMidSkyline();
    buildPuddleCache();
    initSigns();
    initBillboards();
    initTrafficAndLights();
    initPools();

    smoothPointerX = width * 0.5;
    smoothPointerY = height * 0.45;
  }

  /*
   * --------------------------------------------------------------------------
   * GEOMETRY CHECK: Point inside volumetric searchlight cone?
   * --------------------------------------------------------------------------
   */
  function isInsideSearchlight(px, py, light) {
    const ox = width * light.originXRatio;
    const oy = height * 1.04;
    const dx = px - ox;
    const dy = py - oy;
    if (dy > 0) return false;
    const ang = Math.atan2(dy, dx);
    const diff = Math.abs(ang - light.currentAngle);
    return diff < light.spread * 0.92;
  }

  /*
   * --------------------------------------------------------------------------
   * PER-FRAME RENDERER
   * --------------------------------------------------------------------------
   */
  function drawFrame(dt, animate) {
    if (animate) {
      elapsed += dt;
      tabPulse = Math.max(0, tabPulse - dt * 1.8);
    }

    /* Smoothly ease pointer for parallax (returns calmly to center on touch/idle) */
    const targetPX = pointerActive ? pointerX : width * 0.5;
    const targetPY = pointerActive ? pointerY : height * 0.45;
    if (animate) {
      const ease = 1 - Math.exp(-dt * 4.5);
      smoothPointerX += (targetPX - smoothPointerX) * ease;
      smoothPointerY += (targetPY - smoothPointerY) * ease;
      pointerVelX *= Math.exp(-dt * 6);
    }
    const normX = (smoothPointerX / Math.max(1, width)) - 0.5;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* ---- LAYER 1: Atmospheric Sky & Drifting Smog ---- */
    ctx.drawImage(bgSkyCanvas, 0, 0);

    /* Rare distant electrical / substation flash behind clouds */
    if (animate) {
      lightning.timer -= dt;
      if (lightning.timer <= 0) {
        lightning.intensity = rand(0.11, 0.19);
        lightning.x = rand(0.18, 0.82);
        lightning.y = rand(0.12, 0.3);
        lightning.timer = rand(CONFIG.LIGHTNING_MIN_SEC, CONFIG.LIGHTNING_MAX_SEC);
      } else if (lightning.intensity > 0) {
        lightning.intensity = Math.max(0, lightning.intensity - dt * 0.42);
      }
    }
    if (lightning.intensity > 0.004) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = lightning.intensity;
      const lr = Math.max(width, height) * 0.45;
      ctx.drawImage(glowSprites.cyan, width * lightning.x - lr, height * lightning.y - lr, lr * 2, lr * 2);
      ctx.restore();
    }

    /* Drifting low-altitude smog banks */
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 3; i++) {
      const sp = fogSprites[i];
      const fx = ((elapsed * (6 + i * 2.5) + i * width * 0.38) % (width + 520)) - 260;
      const fy = horizonY - 120 - i * 44;
      ctx.globalAlpha = 0.24 - i * 0.04;
      ctx.drawImage(sp, fx, fy, 420, 140);
    }
    ctx.restore();

    /* ---- LAYER 2: Far Brutalist Arcology Skyline + Blinking Beacons ---- */
    const farShiftX = -normX * 10 - 24;
    ctx.drawImage(farSkylineCanvas, farShiftX, 0);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < beacons.length; i++) {
      const b = beacons[i];
      const pulse = animate ? (Math.sin(elapsed * b.speed + b.phase) * 0.5 + 0.5) : 0.7;
      const a = 0.14 + pulse * pulse * 0.65;
      const bx = b.x + farShiftX + 24;
      ctx.globalAlpha = a;
      ctx.drawImage(glowSprites.red, bx - b.size * 0.5, b.y - b.size * 0.5, b.size, b.size);
    }
    ctx.restore();

    /* ---- LAYER 3: Volumetric Searchlights (behind mid skyline for depth) ---- */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const beamReach = Math.max(width, height) * 1.4;
    for (let i = 0; i < searchlights.length; i++) {
      const sl = searchlights[i];
      const ox = width * sl.originXRatio;
      const oy = height * 1.04;
      let targetAngle = sl.baseAngle + Math.sin(elapsed * sl.speed + sl.phase) * sl.amp;

      if (sl.tracksCursor && pointerActive) {
        const cursorAngle = Math.atan2(smoothPointerY - oy, smoothPointerX - ox);
        const clampedCursor = clamp(cursorAngle, -Math.PI * 0.86, -Math.PI * 0.14);
        targetAngle = targetAngle * (1 - CONFIG.SEARCHLIGHT_CURSOR_STRENGTH) +
          clampedCursor * CONFIG.SEARCHLIGHT_CURSOR_STRENGTH;
      }

      if (animate) {
        /* Spring-damped angle update */
        const stiffness = 14;
        const damping = 5.2;
        const accel = (targetAngle - sl.currentAngle) * stiffness - sl.angleVel * damping;
        sl.angleVel += accel * dt;
        sl.currentAngle += sl.angleVel * dt;
      } else {
        sl.currentAngle = targetAngle;
      }

      const x1 = ox + Math.cos(sl.currentAngle - sl.spread) * beamReach;
      const y1 = oy + Math.sin(sl.currentAngle - sl.spread) * beamReach;
      const x2 = ox + Math.cos(sl.currentAngle + sl.spread) * beamReach;
      const y2 = oy + Math.sin(sl.currentAngle + sl.spread) * beamReach;

      const grad = ctx.createLinearGradient(ox, oy, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
      grad.addColorStop(0, rgbStr(sl.rgb, sl.alpha * (1 + tabPulse * 0.35)));
      grad.addColorStop(0.5, rgbStr(sl.rgb, sl.alpha * 0.35));
      grad.addColorStop(1, rgbStr(sl.rgb, 0));

      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.restore();

    /* ---- Midground Neo-Tokyo Skyline ---- */
    const midShiftX = -normX * 22 - 36;
    ctx.drawImage(midSkylineCanvas, midShiftX, 0);

    /* ---- Vertical Japanese Neon Signs ---- */
    for (let i = 0; i < signs.length; i++) {
      const s = signs[i];
      let a = s.baseAlpha;

      if (animate && s.flickerCapable) {
        s.flickerTimer -= dt;
        if (s.flickerTimer <= 0) {
          s.flickerActive = rand(0.14, 0.36);
          s.flickerTimer = rand(3.5, 9.5);
        }
        if (s.flickerActive > 0) {
          s.flickerActive -= dt;
          a *= Math.random() < 0.45 ? 0.18 : 0.72;
        }
      }
      if (tabPulse > 0.05 && i % 3 === 0) {
        a = Math.min(1, a + tabPulse * 0.18);
      }

      const drawX = s.x - normX * 26 * s.depth;
      const drawY = s.y;

      /* Additive halo blit */
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = a * 0.72;
      ctx.drawImage(s.sprite.haloCanvas, drawX, drawY);
      ctx.restore();

      /* Sharp inner neon tube blit */
      ctx.save();
      ctx.globalAlpha = a;
      ctx.drawImage(s.sprite.coreCanvas, drawX, drawY);
      ctx.restore();
    }

    /* ---- Floating Holographic Billboards ---- */
    for (let i = 0; i < billboards.length; i++) {
      const bb = billboards[i];
      if (animate) {
        bb.scanPos = (bb.scanPos + bb.scanSpeed * dt) % 1;
        bb.bobPhase += dt * 0.8;
        bb.glitchTimer -= dt;
        if (bb.glitchTimer <= 0) {
          bb.glitchRemaining = rand(0.18, 0.28);
          bb.glitchTimer = rand(CONFIG.GLITCH_MIN_SEC, CONFIG.GLITCH_MAX_SEC);
        }
        if (bb.glitchRemaining > 0) {
          bb.glitchRemaining -= dt;
        }
      }

      const drawX = bb.x - normX * 30;
      const drawY = bb.y + (animate ? Math.sin(bb.bobPhase) * 2.5 : 0);
      const isGlitching = bb.glitchRemaining > 0 || tabPulse > 0.15;

      ctx.save();
      ctx.globalAlpha = bb.baseAlpha + tabPulse * 0.18;

      if (isGlitching) {
        /* 4 horizontal slice tears */
        const slices = 4;
        const sh = bb.h / slices;
        for (let k = 0; k < slices; k++) {
          const off = (Math.random() - 0.5) * 14;
          ctx.drawImage(bb.sprite, 0, k * sh, bb.w, sh, drawX + off, drawY + k * sh, bb.w, sh);
        }
      } else {
        ctx.drawImage(bb.sprite, drawX, drawY);
      }

      /* Animated vertical refresh bar sweep */
      const sweepY = drawY + bb.scanPos * bb.h;
      ctx.fillStyle = rgbStr(bb.theme.rgb, 0.28);
      ctx.fillRect(drawX, sweepY, bb.w, 3);
      ctx.restore();
    }

    /* ---- LAYER 4: Aerial AV/Spinner Traffic Lanes ---- */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < avTraffic.length; i++) {
      const av = avTraffic[i];
      if (animate) {
        av.wobblePhase += dt * 1.4;
        av.x += av.dir * av.speed * dt;
        av.y = av.baseY + Math.sin(av.wobblePhase) * 2.2;

        if (av.dir > 0 && av.x > width + 100) {
          av.x = -100;
          for (let t = 0; t < av.trail.length; t++) { av.trail[t].x = av.x; av.trail[t].y = av.y; }
        } else if (av.dir < 0 && av.x < -100) {
          av.x = width + 100;
          for (let t = 0; t < av.trail.length; t++) { av.trail[t].x = av.x; av.trail[t].y = av.y; }
        }

        av.trailTick += dt;
        if (av.trailTick >= 0.032) {
          av.trailTick = 0;
          av.trailHead = (av.trailHead + 1) % av.trail.length;
          av.trail[av.trailHead].x = av.x;
          av.trail[av.trailHead].y = av.y;
        }
      }

      const px = av.x - normX * 20 * av.depth;
      const py = av.y;

      /* Tapering crimson taillight ribbon */
      const len = av.trail.length;
      ctx.lineWidth = 1.1 * av.depth + 0.5;
      for (let t = 0; t < len - 1; t++) {
        const idxA = (av.trailHead - t + len) % len;
        const idxB = (av.trailHead - t - 1 + len) % len;
        const aX = av.trail[idxA].x - normX * 20 * av.depth;
        const aY = av.trail[idxA].y;
        const bX = av.trail[idxB].x - normX * 20 * av.depth;
        const bY = av.trail[idxB].y;
        if (Math.abs(aX - bX) > 80) continue;
        ctx.strokeStyle = rgbStr(PALETTE.crimson, (1 - t / len) * 0.55 * av.depth);
        ctx.beginPath();
        ctx.moveTo(aX, aY);
        ctx.lineTo(bX, bY);
        ctx.stroke();
      }

      /* Forward headlight glow */
      const hs = 12 * av.depth + 6;
      ctx.globalAlpha = 0.72 * av.depth;
      ctx.drawImage(av.headSprite, px - hs * 0.5, py - hs * 0.5, hs, hs);
    }
    ctx.restore();

    /* ---- LAYER 5: Lower Wet Asphalt Reflections, Steam & Ripples ---- */
    const stripH = height - horizonY;
    if (stripH > 0 && puddleBaseCanvas) {
      ctx.drawImage(puddleBaseCanvas, 0, horizonY);

      /* Inverted shimmering neon reflection pools under signs */
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < signs.length; i++) {
        const s = signs[i];
        const rx = s.x + s.sprite.w * 0.5 - normX * 26 * s.depth;
        const shimmer = animate ? 0.85 + Math.sin(elapsed * 2.1 + i * 1.7) * 0.15 : 0.9;
        const sp = s.theme.rgb === PALETTE.crimson
          ? glowSprites.crimson
          : s.theme.rgb === PALETTE.amber
            ? glowSprites.amber
            : glowSprites.cyan;
        ctx.globalAlpha = 0.14 * s.baseAlpha * shimmer;
        ctx.drawImage(sp, rx - 68, horizonY - 6, 136, stripH + 22);
      }
      ctx.restore();
    }

    /* Warm vent steam puffs rising near bottom corners */
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < steamPool.length; i++) {
      const st = steamPool[i];
      if (animate) {
        st.y -= st.speedY * dt;
        st.driftPhase += dt * 0.65;
        st.x = st.baseX + Math.sin(st.driftPhase) * 18;
        if (st.y < horizonY - 120) {
          st.y = height + 30;
        }
      }
      const fade = clamp((st.y - (horizonY - 120)) / 140, 0, 1);
      ctx.globalAlpha = st.alpha * fade;
      ctx.drawImage(fogSprites[st.spriteIdx], st.x - st.size * 0.5, st.y - st.size * 0.25, st.size, st.size * 0.5);
    }
    ctx.restore();

    /* Expanding elliptical puddle ripple rings */
    for (let i = 0; i < ripplePool.length; i++) {
      const rp = ripplePool[i];
      if (!rp.active) continue;
      if (animate) {
        rp.rx += dt * 36;
        rp.alpha -= dt * 0.62;
        if (rp.alpha <= 0 || rp.rx >= rp.maxRx) {
          rp.active = false;
          continue;
        }
      }
      ctx.strokeStyle = rgbStr(rp.rgb, rp.alpha);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.rx, rp.rx * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    /* ---- 3-Layer Interactive Rain (Batched by layer & color: ~6 draw calls total) ---- */
    const batches = [
      { w: 0.7,  color: "rgba(0, 229, 255, 0.085)", paths: [] },
      { w: 0.7,  color: "rgba(255, 158, 44, 0.075)", paths: [] },
      { w: 1.0,  color: "rgba(0, 229, 255, 0.17)",  paths: [] },
      { w: 1.0,  color: "rgba(255, 158, 44, 0.16)", paths: [] },
      { w: 1.0,  color: "rgba(255, 42, 109, 0.15)", paths: [] },
      { w: 1.35, color: "rgba(0, 229, 255, 0.27)",  paths: [] },
      { w: 1.35, color: "rgba(255, 158, 44, 0.27)", paths: [] },
      { w: 1.35, color: "rgba(180, 245, 255, 0.44)", paths: [] } /* lit by searchlight / cursor */
    ];

    const windR2 = CONFIG.CURSOR_WIND_RADIUS * CONFIG.CURSOR_WIND_RADIUS;
    const dampX = animate ? Math.exp(-dt * 4.5) : 1;

    for (let i = 0; i < rainPool.length; i++) {
      const d = rainPool[i];
      if (animate) {
        if (pointerActive && d.layer >= 1) {
          const dx = d.x - smoothPointerX;
          const dy = d.y - smoothPointerY;
          const distSq = dx * dx + dy * dy;
          if (distSq < windR2 && distSq > 4) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / CONFIG.CURSOR_WIND_RADIUS) * CONFIG.CURSOR_WIND_FORCE;
            d.vxOffset += (dx / dist) * force * dt + pointerVelX * 0.12 * dt;
          }
        }
        d.vxOffset *= dampX;
        d.x += (d.speed * CONFIG.RAIN_SLANT + d.vxOffset) * dt;
        d.y += d.speed * dt;

        if (d.layer >= 1 && d.y >= horizonY && d.y < height - 4) {
          if (Math.random() < (d.layer === 2 ? 0.08 : 0.025)) {
            spawnRipple(d.x, rand(horizonY + 4, height - 6), d.rgb, d.layer === 2);
          }
        }
        if (d.y > height + 40) {
          resetDrop(d, false);
        }
      }

      const vxRatio = CONFIG.RAIN_SLANT + d.vxOffset / Math.max(200, d.speed);
      const tailX = d.x - d.length * vxRatio;
      const tailY = d.y - d.length;

      let bIdx = 0;
      if (d.layer === 0) {
        bIdx = d.rgb === PALETTE.amber ? 1 : 0;
      } else if (d.layer === 1) {
        bIdx = d.rgb === PALETTE.amber ? 3 : d.rgb === PALETTE.crimson ? 4 : 2;
      } else {
        let lit = false;
        if (pointerActive) {
          const cdx = d.x - smoothPointerX;
          const cdy = d.y - smoothPointerY;
          lit = (cdx * cdx + cdy * cdy < 8100);
        }
        if (!lit && (isInsideSearchlight(d.x, d.y, searchlights[0]) || isInsideSearchlight(d.x, d.y, searchlights[1]))) {
          lit = true;
        }
        bIdx = lit ? 7 : (d.rgb === PALETTE.amber ? 6 : 5);
      }
      batches[bIdx].paths.push(d.x, d.y, tailX, tailY);
    }

    ctx.lineCap = "round";
    for (let b = 0; b < batches.length; b++) {
      const batch = batches[b];
      const pts = batch.paths;
      if (pts.length === 0) continue;
      ctx.strokeStyle = batch.color;
      ctx.lineWidth = batch.w;
      ctx.beginPath();
      for (let j = 0; j < pts.length; j += 4) {
        ctx.moveTo(pts[j], pts[j + 1]);
        ctx.lineTo(pts[j + 2], pts[j + 3]);
      }
      ctx.stroke();
    }

    /* Click flare ripples & cooling micro-sparks */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < clickRipplePool.length; i++) {
      const cr = clickRipplePool[i];
      if (!cr.active) continue;
      if (animate) {
        cr.radius += dt * 210;
        cr.alpha -= dt * 1.3;
        if (cr.alpha <= 0 || cr.radius >= cr.maxRadius) {
          cr.active = false;
          continue;
        }
      }
      ctx.strokeStyle = rgbStr(cr.rgb, cr.alpha);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, cr.radius, 0, Math.PI * 2);
      ctx.stroke();

      const gs = cr.radius * 1.4;
      const sp = cr.rgb === PALETTE.amber ? glowSprites.amber : glowSprites.cyan;
      ctx.globalAlpha = cr.alpha * 0.26;
      ctx.drawImage(sp, cr.x - gs * 0.5, cr.y - gs * 0.5, gs, gs);
      ctx.globalAlpha = 1;
    }

    for (let i = 0; i < sparkPool.length; i++) {
      const sp = sparkPool[i];
      if (!sp.active) continue;
      if (animate) {
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sp.active = false;
          continue;
        }
        sp.vy += 260 * dt;
        sp.vx *= Math.exp(-dt * 2.2);
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
      const a = 1 - sp.life / sp.maxLife;
      ctx.fillStyle = rgbStr(sp.rgb, a);
      ctx.fillRect(sp.x - 1, sp.y - 1, 2.2, 2.2);
    }
    ctx.restore();
  }

  /*
   * --------------------------------------------------------------------------
   * LOOP & LIFECYCLE MANAGEMENT
   * --------------------------------------------------------------------------
   */
  function loop(now) {
    if (!running) return;
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DT);

    drawFrame(dt, true);
    animationId = window.requestAnimationFrame(loop);
  }

  function startLoop() {
    if (!active || running || reducedMotionQuery.matches || document.hidden) return;
    running = true;
    lastTime = performance.now();
    animationId = window.requestAnimationFrame(loop);
  }

  function stopLoop() {
    running = false;
    if (animationId !== null) {
      window.cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  /*
   * --------------------------------------------------------------------------
   * SCOPED EVENT LISTENERS (Cleanly Bound / Unbound on Start & Stop)
   * --------------------------------------------------------------------------
   */
  function onResize() {
    if (!active) return;
    /* Ignore tiny mobile address-bar height-only jitter while scrolling */
    const nextW = window.innerWidth;
    const nextH = window.innerHeight;
    if (!finePointerQuery.matches && nextW === width && Math.abs(nextH - height) < 110) {
      return;
    }
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (!active) return;
      initScene();
      if (reducedMotionQuery.matches || !running) {
        drawFrame(0, false);
      }
    }, CONFIG.RESIZE_DEBOUNCE_MS);
  }

  function onPointerMove(e) {
    if (!active || !finePointerQuery.matches) return;
    if (e.pointerType && e.pointerType !== "mouse") return;
    pointerActive = true;
    pointerVelX = clamp((e.clientX - lastRawPointerX) * 8, -220, 220);
    lastRawPointerX = e.clientX;
    pointerX = e.clientX;
    pointerY = e.clientY;
  }

  function onPointerLeave() {
    pointerActive = false;
    pointerVelX = 0;
  }

  function onPointerDown(e) {
    if (!active || reducedMotionQuery.matches) return;
    if (isInteractiveTarget(e.target)) return;
    triggerClickBurst(e.clientX, e.clientY);
  }

  function onVisibilityChange() {
    if (!active) return;
    if (document.hidden) {
      stopLoop();
    } else if (!reducedMotionQuery.matches) {
      startLoop();
    }
  }

  function onReducedMotionChange() {
    if (!active) return;
    if (reducedMotionQuery.matches) {
      stopLoop();
      drawFrame(0, false);
    } else {
      startLoop();
    }
  }

  function bindListeners() {
    if (listenersBound) return;
    listenersBound = true;
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (reducedMotionQuery.addEventListener) {
      reducedMotionQuery.addEventListener("change", onReducedMotionChange);
    }
  }

  function unbindListeners() {
    if (!listenersBound) return;
    listenersBound = false;
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("mouseleave", onPointerLeave);
    window.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (reducedMotionQuery.removeEventListener) {
      reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
    }
  }

  /*
   * --------------------------------------------------------------------------
   * PUBLIC CONTROLLER API (Exposed to js/app.js)
   * --------------------------------------------------------------------------
   */
  window.CyberpunkController = {
    start() {
      if (active) return;
      active = true;
      pointerActive = false;
      tabPulse = 0;
      initScene();
      bindListeners();
      drawFrame(0, false);
      if (!reducedMotionQuery.matches && !document.hidden) {
        startLoop();
      }
    },
    pulse() {
      if (!active || reducedMotionQuery.matches) return;
      tabPulse = 1;
      for (let i = 0; i < billboards.length; i++) {
        billboards[i].glitchRemaining = rand(0.16, 0.24);
      }
    },
    stop() {
      active = false;
      stopLoop();
      clearTimeout(resizeTimer);
      resizeTimer = null;
      unbindListeners();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    destroy() {
      this.stop();
      bgSkyCanvas = null;
      farSkylineCanvas = null;
      midSkylineCanvas = null;
      puddleBaseCanvas = null;
      signs = [];
      billboards = [];
      rainPool = [];
    }
  };
})();
