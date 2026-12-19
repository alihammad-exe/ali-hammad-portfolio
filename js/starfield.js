/*
 * ============================================================================
 * DEEP-SPACE STARRY SKY ENGINE (js/starfield.js)
 * ============================================================================
 * High-performance, zero-dependency Canvas 2D astrophotography backdrop for
 * the "starry" theme.
 *
 * VISUAL LAYERS (BACK -> FRONT):
 *   1. Deep cosmic gradient (#02040a -> #060d1e -> #0b1228) & Milky Way nebulae
 *   2. 4-layer parallax spectral starfield (O/B, A, F, G, K/M temperatures)
 *      with dual-sine scintillation, scroll-velocity streak elongation, and
 *      pre-rendered 4-point optical diffraction spikes on ~2% hero stars
 *   3. Subtle desktop cursor constellation edges connecting foreground stars
 *   4. 6 unique offscreen-cached irregular shaded asteroids with directional
 *      terminator lighting, ambient fill, rock speckle & procedural craters
 *   5. Radiant-aligned meteoroid shower, hero ablating bolides with cooling
 *      fragmentation sparks, and 1 rare slow distant comet (ion + dust tails)
 *   6. Interactive stardust ripple & shooting star burst on background click
 *
 * PERFORMANCE RULES:
 *   - DPR capped at 2; debounced resize without flicker
 *   - Delta-time physics clamped to <= 0.05s
 *   - Zero `ctx.shadowBlur` calls inside per-frame loops
 *   - Pre-allocated particle pools for meteors, sparks, and stardust ripples
 *   - Full `visibilitychange` pause, `prefers-reduced-motion` static frame, and
 *     clean `destroy()` teardown on theme switch
 * ============================================================================
 */

(function () {
  const canvas = document.getElementById("starfield");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  /*
   * --------------------------------------------------------------------------
   * TUNING CONSTANTS (Edit these values to customize space density & pacing)
   * --------------------------------------------------------------------------
   */
  const CONFIG = {
    DPR_CAP: 1.5,
    MAX_DT: 0.05,
    RESIZE_DEBOUNCE_MS: 140,

    /* Starfield density & parallax */
    STAR_AREA_PER_STAR: 4200,
    MAX_STARS: 300,
    HERO_STAR_RATIO: 0.022,
    PARALLAX_STRENGTH: 22,
    SCROLL_WARP_STRENGTH: 0.022,

    /* Desktop cursor constellation lines */
    CONSTELLATION_RADIUS: 148,
    CONSTELLATION_MAX_LINKS: 4,

    /* Drifting shaded rocky asteroids */
    ASTEROID_SPRITE_COUNT: 6,
    ASTEROID_COUNT_DESKTOP: 7,
    ASTEROID_COUNT_MOBILE: 4,
    ASTEROID_SPEED_MIN: 4.5,
    ASTEROID_SPEED_MAX: 13.5,

    /* Coherent radiant meteoroid shower (upper-right -> lower-left) */
    RADIANT_ANGLE_RAD: Math.PI * 0.78, /* ~140 deg (down-left) */
    RADIANT_SPREAD_RAD: 0.075,
    METEOR_MIN_SEC: 1.4,
    METEOR_MAX_SEC: 3.8,
    METEOR_POOL_SIZE: 16,

    /* Dramatic ablating hero bolide / fireball */
    BOLIDE_MIN_SEC: 7,
    BOLIDE_MAX_SEC: 15,
    SPARK_POOL_SIZE: 72,

    /* Rare distant slow comet */
    COMET_MIN_SEC: 24,
    COMET_MAX_SEC: 46,

    /* Stardust click ripples */
    RIPPLE_POOL_SIZE: 6
  };

  /*
   * --------------------------------------------------------------------------
   * SPECTRAL STAR TEMPERATURES (Astrophysical O/B, A, F, G, K/M palette)
   * --------------------------------------------------------------------------
   */
  const SPECTRAL = [
    { name: "OB", rgb: [191, 217, 255], weight: 0.18 }, /* #bfd9ff blue-white */
    { name: "A",  rgb: [255, 255, 255], weight: 0.30 }, /* #ffffff pure white */
    { name: "F",  rgb: [255, 244, 224], weight: 0.24 }, /* #fff4e0 warm-white */
    { name: "G",  rgb: [255, 228, 181], weight: 0.16 }, /* #ffe4b5 soft gold  */
    { name: "KM", rgb: [255, 203, 164], weight: 0.12 }  /* #ffcba4 pale amber */
  ];

  /* Single consistent directional light source (imaginary distant sun: upper-left) */
  const SUN_DIR_X = -0.707;
  const SUN_DIR_Y = -0.707;

  /*
   * --------------------------------------------------------------------------
   * RUNTIME STATE & CACHES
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

  /* Pointer & scroll tracking */
  let pointerX = 0;
  let pointerY = 0;
  let pointerActive = false;
  let pointerFade = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;
  let lastScrollY = 0;
  let scrollVel = 0;

  /* Offscreen caches */
  let bgSpaceCanvas = null;
  let nebulaCanvases = [];
  let starGlowSprites = [];
  let heroSpikeSprites = [];
  let bolideHeadSprite = null;
  let cometNucleusSprite = null;
  let asteroidSprites = [];

  /* Scene objects & pre-allocated pools */
  let stars = [];
  let foregroundIndices = [];
  let asteroids = [];
  let meteorPool = [];
  let meteorCursor = 0;
  let meteorTimer = 1.6;
  let bolideTimer = 8.5;
  let bolide = {
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1.8, flickerPhase: 0, sparkAccum: 0
  };
  let sparkPool = [];
  let sparkCursor = 0;
  let cometTimer = 14;
  let comet = {
    active: false, x: 0, y: 0, vx: 0, vy: 0, alpha: 0, life: 0, maxLife: 16
  };
  let ripplePool = [];
  let rippleCursor = 0;
  let tabPulse = 0;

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

  function pickSpectralIndex() {
    const r = Math.random();
    let acc = 0;
    for (let i = 0; i < SPECTRAL.length; i++) {
      acc += SPECTRAL[i].weight;
      if (r <= acc) return i;
    }
    return 1;
  }

  function isInteractiveTarget(target) {
    if (!target || !target.closest) return false;
    return Boolean(
      target.closest('a, button, input, textarea, select, [role="tab"], [role="button"], .theme-switcher')
    );
  }

  /*
   * --------------------------------------------------------------------------
   * OFFSCREEN SPRITE CACHES: Stars, Diffraction Spikes, Nebulae, Asteroids
   * --------------------------------------------------------------------------
   */
  function buildStarGlowSprite(rgb, size) {
    const c = createOffscreen(size, size);
    const gctx = c.getContext("2d");
    const r = size * 0.5;
    const g = gctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, "rgba(255, 255, 255, 1)");
    g.addColorStop(0.14, rgbStr(rgb, 0.85));
    g.addColorStop(0.38, rgbStr(rgb, 0.25));
    g.addColorStop(0.7, rgbStr(rgb, 0.05));
    g.addColorStop(1, rgbStr(rgb, 0));
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, size, size);
    return c;
  }

  /* Delicate 4-point optical diffraction spikes for ~2% brightest hero stars */
  function buildDiffractionSpikeSprite(rgb, size) {
    const c = createOffscreen(size, size);
    const sctx = c.getContext("2d");
    const r = size * 0.5;

    /* Base radial bloom */
    const g = sctx.createRadialGradient(r, r, 0, r, r, r * 0.58);
    g.addColorStop(0, "rgba(255, 255, 255, 1)");
    g.addColorStop(0.18, rgbStr(rgb, 0.72));
    g.addColorStop(0.5, rgbStr(rgb, 0.14));
    g.addColorStop(1, rgbStr(rgb, 0));
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, size, size);

    /* Horizontal spike */
    const hg = sctx.createLinearGradient(0, r, size, r);
    hg.addColorStop(0, rgbStr(rgb, 0));
    hg.addColorStop(0.42, rgbStr(rgb, 0.45));
    hg.addColorStop(0.5, "rgba(255, 255, 255, 0.95)");
    hg.addColorStop(0.58, rgbStr(rgb, 0.45));
    hg.addColorStop(1, rgbStr(rgb, 0));
    sctx.fillStyle = hg;
    sctx.fillRect(0, r - 0.8, size, 1.6);

    /* Vertical spike */
    const vg = sctx.createLinearGradient(r, 0, r, size);
    vg.addColorStop(0, rgbStr(rgb, 0));
    vg.addColorStop(0.42, rgbStr(rgb, 0.45));
    vg.addColorStop(0.5, "rgba(255, 255, 255, 0.95)");
    vg.addColorStop(0.58, rgbStr(rgb, 0.45));
    vg.addColorStop(1, rgbStr(rgb, 0));
    sctx.fillStyle = vg;
    sctx.fillRect(r - 0.8, 0, 1.6, size);

    return c;
  }

  /* Irregular shaded rocky asteroid with consistent terminator lighting & craters */
  function buildAsteroidSprite(size, seed) {
    const c = createOffscreen(size, size);
    const actx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;
    const baseR = size * 0.34;

    /* Deterministic pseudo-random helper per asteroid sprite */
    let s = seed * 9301 + 49297;
    const nextR = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };

    /* 1. Perturbed irregular polygon vertices */
    const verts = [];
    const count = 16;
    const p1 = nextR() * Math.PI * 2;
    const p2 = nextR() * Math.PI * 2;
    const p3 = nextR() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const harmonic =
        Math.sin(ang * 2 + p1) * 0.14 +
        Math.cos(ang * 3 + p2) * 0.1 +
        Math.sin(ang * 5 + p3) * 0.055;
      const jitter = (nextR() - 0.5) * 0.08;
      const r = baseR * (1 + harmonic + jitter);
      verts.push({
        x: cx + Math.cos(ang) * r,
        y: cy + Math.sin(ang) * r
      });
    }

    const traceRock = () => {
      actx.beginPath();
      for (let i = 0; i < count; i++) {
        const cur = verts[i];
        const next = verts[(i + 1) % count];
        const mx = (cur.x + next.x) * 0.5;
        const my = (cur.y + next.y) * 0.5;
        if (i === 0) {
          const prev = verts[count - 1];
          actx.moveTo((prev.x + cur.x) * 0.5, (prev.y + cur.y) * 0.5);
        }
        actx.quadraticCurveTo(cur.x, cur.y, mx, my);
      }
      actx.closePath();
    };

    /* 2. Clip inside irregular rocky silhouette for lighting, texture & craters */
    actx.save();
    traceRock();
    actx.clip();

    /* Directional terminator lighting from upper-left sun */
    const litX = cx + SUN_DIR_X * baseR * 0.72;
    const litY = cy + SUN_DIR_Y * baseR * 0.72;
    const rockGrad = actx.createRadialGradient(litX, litY, baseR * 0.08, cx - SUN_DIR_X * baseR * 0.25, cy - SUN_DIR_Y * baseR * 0.25, baseR * 1.45);
    rockGrad.addColorStop(0, "#b9c4d6");
    rockGrad.addColorStop(0.28, "#7b869b");
    rockGrad.addColorStop(0.55, "#3d4659");
    rockGrad.addColorStop(0.82, "#191e2c");
    rockGrad.addColorStop(1, "#101524");
    actx.fillStyle = rockGrad;
    actx.fillRect(0, 0, size, size);

    /* Procedural rocky mineral speckles & pits */
    for (let i = 0; i < 65; i++) {
      const ang = nextR() * Math.PI * 2;
      const dist = Math.sqrt(nextR()) * baseR * 1.05;
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist;
      const sr = nextR() * 2.2 + 0.6;
      const bright = nextR() > 0.58;
      actx.fillStyle = bright
        ? `rgba(215, 224, 240, ${(nextR() * 0.14 + 0.04).toFixed(3)})`
        : `rgba(8, 11, 20, ${(nextR() * 0.26 + 0.08).toFixed(3)})`;
      actx.beginPath();
      actx.arc(px, py, sr, 0, Math.PI * 2);
      actx.fill();
    }

    /* Procedural surface craters (dark sunward bowl + sunlit far rim) */
    const craterCount = 5 + Math.floor(nextR() * 4);
    for (let i = 0; i < craterCount; i++) {
      const ang = nextR() * Math.PI * 2;
      const dist = nextR() * baseR * 0.66;
      const crx = cx + Math.cos(ang) * dist;
      const cry = cy + Math.sin(ang) * dist;
      const crR = baseR * (0.1 + nextR() * 0.14);
      const tilt = nextR() * Math.PI;
      const squash = 0.65 + nextR() * 0.3;

      actx.save();
      actx.translate(crx, cry);
      actx.rotate(tilt);
      actx.scale(1, squash);

      /* Outer shallow bowl shadow */
      actx.fillStyle = "rgba(10, 14, 24, 0.42)";
      actx.beginPath();
      actx.arc(0, 0, crR, 0, Math.PI * 2);
      actx.fill();

      /* Sunlit opposing inner rim arc */
      actx.strokeStyle = "rgba(218, 228, 245, 0.34)";
      actx.lineWidth = 1.6;
      actx.beginPath();
      actx.arc(0, 0, crR * 0.96, -0.35, Math.PI * 0.65);
      actx.stroke();

      /* Deep inner sunward shadow crescent */
      actx.strokeStyle = "rgba(6, 8, 16, 0.62)";
      actx.lineWidth = 2.0;
      actx.beginPath();
      actx.arc(0, 0, crR * 0.9, Math.PI * 0.9, Math.PI * 1.8);
      actx.stroke();

      actx.restore();
    }

    /* Subtle cool ambient earthshine/starlight rim fill on dark edge */
    const amb = actx.createRadialGradient(
      cx - SUN_DIR_X * baseR * 0.85,
      cy - SUN_DIR_Y * baseR * 0.85,
      0,
      cx - SUN_DIR_X * baseR * 0.85,
      cy - SUN_DIR_Y * baseR * 0.85,
      baseR * 0.8
    );
    amb.addColorStop(0, "rgba(120, 155, 220, 0.16)");
    amb.addColorStop(1, "rgba(120, 155, 220, 0)");
    actx.fillStyle = amb;
    actx.fillRect(0, 0, size, size);

    /* Crisp sunlit rim highlight along upper-left edge */
    traceRock();
    actx.strokeStyle = "rgba(230, 238, 255, 0.28)";
    actx.lineWidth = 1.6;
    actx.stroke();

    actx.restore();
    return c;
  }

  /* Tilted Milky Way / nebula dust cloud sprite */
  function buildNebulaCloud(w, h, rgbA, rgbB, tiltRad) {
    const c = createOffscreen(w, h);
    const nctx = c.getContext("2d");

    nctx.save();
    nctx.translate(w * 0.5, h * 0.5);
    nctx.rotate(tiltRad);

    for (let i = 0; i < 14; i++) {
      const px = rand(-w * 0.28, w * 0.28);
      const py = rand(-h * 0.12, h * 0.12);
      const r = rand(w * 0.14, w * 0.28);
      const rgb = i % 2 === 0 ? rgbA : rgbB;
      const g = nctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, rgbStr(rgb, 0.24));
      g.addColorStop(0.5, rgbStr(rgb, 0.08));
      g.addColorStop(1, rgbStr(rgb, 0));
      nctx.fillStyle = g;
      nctx.beginPath();
      nctx.arc(px, py, r, 0, Math.PI * 2);
      nctx.fill();
    }

    /* Subtle dark interstellar dust lane carving through center */
    nctx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 6; i++) {
      const px = rand(-w * 0.24, w * 0.24);
      const py = rand(-h * 0.04, h * 0.04);
      const r = rand(w * 0.07, w * 0.13);
      const g = nctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(0,0,0,0.34)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      nctx.fillStyle = g;
      nctx.beginPath();
      nctx.arc(px, py, r, 0, Math.PI * 2);
      nctx.fill();
    }

    nctx.restore();
    return c;
  }

  function buildSharedSprites() {
    starGlowSprites = SPECTRAL.map((s) => buildStarGlowSprite(s.rgb, 36));
    heroSpikeSprites = SPECTRAL.map((s) => buildDiffractionSpikeSprite(s.rgb, 64));
    bolideHeadSprite = buildStarGlowSprite([255, 240, 190], 72);
    cometNucleusSprite = buildStarGlowSprite([210, 238, 255], 54);

    asteroidSprites = [];
    for (let i = 0; i < CONFIG.ASTEROID_SPRITE_COUNT; i++) {
      asteroidSprites.push(buildAsteroidSprite(128, i + 11));
    }

    nebulaCanvases = [
      buildNebulaCloud(860, 420, [42, 74, 143], [58, 45, 110], -0.42), /* sapphire + indigo-violet */
      buildNebulaCloud(680, 340, [28, 91, 110], [46, 60, 128], 0.34),  /* dusty teal + blue */
      buildNebulaCloud(620, 300, [68, 42, 108], [32, 76, 124], -0.18)  /* muted violet + sapphire */
    ];
  }

  /*
   * --------------------------------------------------------------------------
   * BACKGROUND CACHE: Deep Cosmic Gradient
   * --------------------------------------------------------------------------
   */
  function buildSpaceBg() {
    bgSpaceCanvas = createOffscreen(width, height);
    const bctx = bgSpaceCanvas.getContext("2d");
    const g = bctx.createLinearGradient(0, 0, width * 0.25, height);
    g.addColorStop(0, "#02040a");
    g.addColorStop(0.5, "#060d1e");
    g.addColorStop(1, "#0b1228");
    bctx.fillStyle = g;
    bctx.fillRect(0, 0, width, height);
  }

  /*
   * --------------------------------------------------------------------------
   * STARFIELD, ASTEROIDS & PARTICLE POOLS
   * --------------------------------------------------------------------------
   */
  function initStars() {
    const count = clamp(
      Math.floor((width * height) / CONFIG.STAR_AREA_PER_STAR),
      110,
      CONFIG.MAX_STARS
    );
    const depths = [0.2, 0.42, 0.7, 1.0];
    stars = [];
    foregroundIndices = [];

    for (let i = 0; i < count; i++) {
      const layer = Math.floor(Math.random() * 4);
      const depth = depths[layer];
      const specIdx = pickSpectralIndex();
      const isHero = layer >= 2 && Math.random() < CONFIG.HERO_STAR_RATIO * 2.2;

      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        layer,
        depth,
        specIdx,
        rgb: SPECTRAL[specIdx].rgb,
        radius: isHero ? rand(1.9, 2.7) : depth * rand(0.7, 1.45) + 0.25,
        baseAlpha: isHero ? rand(0.82, 0.98) : depth * rand(0.32, 0.55) + 0.16,
        freq1: rand(0.7, 2.1),
        freq2: rand(2.3, 4.4),
        phase1: rand(0, Math.PI * 2),
        phase2: rand(0, Math.PI * 2),
        driftY: depth * rand(1.8, 4.8),
        isHero
      });

      if (layer >= 2) {
        foregroundIndices.push(i);
      }
    }
  }

  /* Biases asteroid trajectories toward flanks / upper sky / lower corners */
  function spawnAsteroidPosition(initial) {
    const isDesktop = width >= 920;
    const fromLeft = Math.random() < 0.5;
    let x;
    let y;

    if (initial) {
      if (isDesktop) {
        /* Place outside the central reading column */
        const leftEdge = Math.max(40, (width - 740) * 0.5 - 24);
        const rightEdge = Math.min(width - 40, (width + 740) * 0.5 + 24);
        x = fromLeft ? rand(16, leftEdge) : rand(rightEdge, width - 16);
        y = rand(24, height - 24);
      } else {
        x = rand(12, width - 12);
        y = Math.random() < 0.5 ? rand(12, height * 0.22) : rand(height * 0.78, height - 12);
      }
    } else {
      x = fromLeft ? -72 : width + 72;
      y = rand(height * 0.08, height * 0.92);
    }

    return { x, y, fromLeft };
  }

  function initAsteroids() {
    const count = width >= 760 ? CONFIG.ASTEROID_COUNT_DESKTOP : CONFIG.ASTEROID_COUNT_MOBILE;
    asteroids = [];
    for (let i = 0; i < count; i++) {
      const spriteIdx = i % asteroidSprites.length;
      const depth = rand(0.28, 0.78);
      const scale = rand(0.22, 0.46) * (0.65 + depth * 0.65);
      const pos = spawnAsteroidPosition(true);
      const speed = rand(CONFIG.ASTEROID_SPEED_MIN, CONFIG.ASTEROID_SPEED_MAX) * (0.55 + depth * 0.7);
      const angle = pos.fromLeft ? rand(-0.22, 0.22) : Math.PI + rand(-0.22, 0.22);

      asteroids.push({
        sprite: asteroidSprites[spriteIdx],
        x: pos.x,
        y: pos.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        depth,
        size: Math.round(128 * scale),
        rotation: rand(0, Math.PI * 2),
        rotSpeed: rand(-0.18, 0.18),
        alpha: 0.34 + depth * 0.52
      });
    }
  }

  function initPools() {
    meteorPool = Array.from({ length: CONFIG.METEOR_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, len: 0, alpha: 0, life: 0, maxLife: 0.8, rgb: [191, 217, 255]
    }));

    sparkPool = Array.from({ length: CONFIG.SPARK_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.6, size: 1.5
    }));

    ripplePool = Array.from({ length: CONFIG.RIPPLE_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, radius: 0, maxRadius: 96, alpha: 0
    }));
  }

  /*
   * --------------------------------------------------------------------------
   * METEOROID SHOWER, BOLIDES, COMET & INTERACTIVE BURSTS
   * --------------------------------------------------------------------------
   */
  function spawnMeteor(originX, originY, speedScale, customAngle) {
    const m = meteorPool[meteorCursor];
    meteorCursor = (meteorCursor + 1) % meteorPool.length;
    const angle = customAngle !== undefined
      ? customAngle
      : CONFIG.RADIANT_ANGLE_RAD + rand(-CONFIG.RADIANT_SPREAD_RAD, CONFIG.RADIANT_SPREAD_RAD);
    const speed = rand(460, 740) * (speedScale || 1);

    m.active = true;
    m.x = originX !== undefined ? originX : rand(width * 0.18, width * 1.08);
    m.y = originY !== undefined ? originY : rand(-30, height * 0.38);
    m.vx = Math.cos(angle) * speed;
    m.vy = Math.sin(angle) * speed;
    m.len = rand(72, 130) * (speedScale || 1);
    m.life = 0;
    m.maxLife = rand(0.55, 0.98);
    m.alpha = rand(0.62, 0.9);
    m.rgb = Math.random() < 0.68 ? [191, 217, 255] : [255, 224, 172];
  }

  function spawnBolide() {
    const angle = CONFIG.RADIANT_ANGLE_RAD + rand(-0.04, 0.04);
    const speed = rand(520, 680);
    bolide.active = true;
    bolide.x = rand(width * 0.55, width * 1.04);
    bolide.y = rand(-24, height * 0.24);
    bolide.vx = Math.cos(angle) * speed;
    bolide.vy = Math.sin(angle) * speed;
    bolide.life = 0;
    bolide.maxLife = rand(1.15, 1.75);
    bolide.flickerPhase = rand(0, Math.PI * 2);
    bolide.sparkAccum = 0;
  }

  function emitBolideSpark(bx, by, bvx, bvy) {
    const sp = sparkPool[sparkCursor];
    sparkCursor = (sparkCursor + 1) % sparkPool.length;
    sp.active = true;
    sp.x = bx + rand(-3, 3);
    sp.y = by + rand(-3, 3);
    sp.vx = bvx * rand(0.12, 0.32) + rand(-42, 42);
    sp.vy = bvy * rand(0.12, 0.32) + rand(-36, 48);
    sp.life = 0;
    sp.maxLife = rand(0.32, 0.78);
    sp.size = rand(1.1, 2.3);
  }

  function spawnComet() {
    comet.active = true;
    comet.x = -90;
    comet.y = rand(height * 0.09, height * 0.24);
    comet.vx = rand(28, 42);
    comet.vy = rand(-1.5, 4.5);
    comet.life = 0;
    comet.maxLife = (width + 240) / comet.vx;
    comet.alpha = 0;
  }

  function triggerClickBurst(cx, cy) {
    const rp = ripplePool[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripplePool.length;
    rp.active = true;
    rp.x = cx;
    rp.y = cy;
    rp.radius = 6;
    rp.maxRadius = 92;
    rp.alpha = 0.65;

    /* 1-2 micro shooting stars along coherent radiant with slight fan */
    spawnMeteor(cx, cy, 0.78, CONFIG.RADIANT_ANGLE_RAD + rand(-0.18, 0.18));
    if (Math.random() < 0.65) {
      spawnMeteor(cx, cy, 0.66, CONFIG.RADIANT_ANGLE_RAD + rand(-0.34, 0.34));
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

    if (!bolideHeadSprite) {
      buildSharedSprites();
    }
    buildSpaceBg();
    initStars();
    initAsteroids();
    initPools();

    smoothPointerX = width * 0.5;
    smoothPointerY = height * 0.5;
    lastScrollY = window.scrollY || 0;
  }

  /*
   * --------------------------------------------------------------------------
   * PER-FRAME RENDERER
   * --------------------------------------------------------------------------
   */
  function drawFrame(dt, animate) {
    if (animate) {
      elapsed += dt;
      tabPulse = Math.max(0, tabPulse - dt * 1.6);

      /* Smooth damped pointer parallax & constellation fade */
      const targetPX = pointerActive ? pointerX : width * 0.5;
      const targetPY = pointerActive ? pointerY : height * 0.5;
      const ease = 1 - Math.exp(-dt * 4);
      smoothPointerX += (targetPX - smoothPointerX) * ease;
      smoothPointerY += (targetPY - smoothPointerY) * ease;

      const fadeTarget = pointerActive ? 1 : 0;
      pointerFade += (fadeTarget - pointerFade) * (1 - Math.exp(-dt * 5.5));

      /* Smooth scroll-velocity streak relaxation */
      scrollVel *= Math.exp(-dt * 6.5);
      if (Math.abs(scrollVel) < 0.5) scrollVel = 0;
    }

    const normX = (smoothPointerX / Math.max(1, width)) - 0.5;
    const normY = (smoothPointerY / Math.max(1, height)) - 0.5;
    const warpLen = clamp(Math.abs(scrollVel) * CONFIG.SCROLL_WARP_STRENGTH, 0, 18);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* ---- 1. Deep Cosmic Gradient & Drifting Nebulae ---- */
    ctx.drawImage(bgSpaceCanvas, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const nebCoords = [
      { x: width * 0.16, y: height * 0.24, w: 720, h: 350, a: 0.14 },
      { x: width * 0.84, y: height * 0.68, w: 620, h: 310, a: 0.11 },
      { x: width * 0.54, y: height * 0.12, w: 580, h: 280, a: 0.085 }
    ];
    for (let i = 0; i < nebulaCanvases.length; i++) {
      const nc = nebCoords[i];
      const dx = animate ? Math.sin(elapsed * 0.035 + i * 2.1) * 28 : 0;
      const dy = animate ? Math.cos(elapsed * 0.028 + i * 1.4) * 16 : 0;
      ctx.globalAlpha = nc.a;
      ctx.drawImage(
        nebulaCanvases[i],
        nc.x + dx - normX * 8 - nc.w * 0.5,
        nc.y + dy - normY * 6 - nc.h * 0.5,
        nc.w,
        nc.h
      );
    }
    ctx.restore();

    /* ---- 2. 4-Layer Spectral Starfield (Zero per-star save/restore calls) ---- */
    const glowDrawList = [];

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      if (animate) {
        s.y -= s.driftY * dt;
        if (s.y < -8) {
          s.y = height + 8;
          s.x = Math.random() * width;
        }
      }

      const drawX = (s.x - normX * CONFIG.PARALLAX_STRENGTH * s.depth + width) % width;
      const drawY = (s.y - normY * CONFIG.PARALLAX_STRENGTH * s.depth + height) % height;

      let alpha = s.baseAlpha;
      if (animate) {
        const tw = Math.sin(elapsed * s.freq1 + s.phase1) * 0.19 +
                   Math.sin(elapsed * s.freq2 + s.phase2) * 0.11;
        alpha = clamp(s.baseAlpha + tw + tabPulse * 0.08 * s.depth, 0.08, 1);
      }

      if (warpLen > 1.2 && s.layer >= 1) {
        const streak = warpLen * s.depth;
        ctx.strokeStyle = rgbStr(s.rgb, alpha * 0.85);
        ctx.lineWidth = Math.max(0.8, s.radius * 0.85);
        ctx.beginPath();
        ctx.moveTo(drawX, drawY - streak * 0.5);
        ctx.lineTo(drawX, drawY + streak * 0.5);
        ctx.stroke();
        continue;
      }

      if (s.isHero) {
        glowDrawList.push(heroSpikeSprites[s.specIdx], drawX, drawY, s.radius * 18, alpha);
      } else if (s.layer >= 2 && s.radius > 1.25) {
        glowDrawList.push(starGlowSprites[s.specIdx], drawX, drawY, s.radius * 8.5, alpha * 0.85);
      } else {
        ctx.fillStyle = rgbStr(s.rgb, alpha);
        ctx.beginPath();
        ctx.arc(drawX, drawY, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /* Single additive batch for all glowing / diffraction-spike stars */
    if (glowDrawList.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let g = 0; g < glowDrawList.length; g += 5) {
        const sp = glowDrawList[g];
        const dx = glowDrawList[g + 1];
        const dy = glowDrawList[g + 2];
        const sz = glowDrawList[g + 3];
        ctx.globalAlpha = glowDrawList[g + 4];
        ctx.drawImage(sp, dx - sz * 0.5, dy - sz * 0.5, sz, sz);
      }
      ctx.restore();
    }

    /* ---- 3. Subtle Desktop Cursor Constellation Lines ---- */
    if (pointerFade > 0.02 && finePointerQuery.matches) {
      const rSq = CONFIG.CONSTELLATION_RADIUS * CONFIG.CONSTELLATION_RADIUS;
      const nearby = [];

      for (let k = 0; k < foregroundIndices.length; k++) {
        const s = stars[foregroundIndices[k]];
        const sx = (s.x - normX * CONFIG.PARALLAX_STRENGTH * s.depth + width) % width;
        const sy = (s.y - normY * CONFIG.PARALLAX_STRENGTH * s.depth + height) % height;
        const dx = sx - smoothPointerX;
        const dy = sy - smoothPointerY;
        const dSq = dx * dx + dy * dy;
        if (dSq < rSq) {
          nearby.push({ x: sx, y: sy, d: Math.sqrt(dSq), rgb: s.rgb });
        }
      }

      /* Connect nearest foreground stars to cursor & subtly to each other */
      ctx.lineWidth = 0.8;
      let links = 0;
      for (let i = 0; i < nearby.length && links < CONFIG.CONSTELLATION_MAX_LINKS * 2; i++) {
        const a = nearby[i];
        const edgeA = (1 - a.d / CONFIG.CONSTELLATION_RADIUS) * pointerFade;

        ctx.strokeStyle = rgbStr(a.rgb, edgeA * 0.24);
        ctx.beginPath();
        ctx.moveTo(smoothPointerX, smoothPointerY);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
        links++;

        for (let j = i + 1; j < nearby.length && links < CONFIG.CONSTELLATION_MAX_LINKS * 3; j++) {
          const b = nearby[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const sd = Math.sqrt(dx * dx + dy * dy);
          if (sd < 110) {
            const pairFade = (1 - sd / 110) * edgeA * pointerFade;
            ctx.strokeStyle = `rgba(191, 217, 255, ${(pairFade * 0.2).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            links++;
          }
        }
      }
    }

    /* ---- 4. Slow Distant Comet (Ion Tail + Curved Dust Tail) ---- */
    if (animate) {
      cometTimer -= dt;
      if (!comet.active && cometTimer <= 0) {
        spawnComet();
        cometTimer = rand(CONFIG.COMET_MIN_SEC, CONFIG.COMET_MAX_SEC);
      }
      if (comet.active) {
        comet.life += dt;
        comet.x += comet.vx * dt;
        comet.y += comet.vy * dt;
        const t = comet.life / comet.maxLife;
        comet.alpha = Math.sin(clamp(t, 0, 1) * Math.PI) * 0.72;
        if (comet.life >= comet.maxLife) {
          comet.active = false;
        }
      }
    }
    if (comet.active && comet.alpha > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      /* Straight pale-blue ion tail pointing away from upper-left sun */
      const ionLen = 155;
      const ix2 = comet.x - SUN_DIR_X * ionLen;
      const iy2 = comet.y - SUN_DIR_Y * ionLen * 0.42;
      const ig = ctx.createLinearGradient(comet.x, comet.y, ix2, iy2);
      ig.addColorStop(0, `rgba(186, 230, 255, ${(comet.alpha * 0.55).toFixed(3)})`);
      ig.addColorStop(1, "rgba(120, 165, 255, 0)");
      ctx.strokeStyle = ig;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(comet.x, comet.y);
      ctx.lineTo(ix2, iy2);
      ctx.stroke();

      /* Soft curved warm dust tail */
      const dx2 = comet.x - 115;
      const dy2 = comet.y - 26;
      const dg = ctx.createLinearGradient(comet.x, comet.y, dx2, dy2);
      dg.addColorStop(0, `rgba(255, 232, 198, ${(comet.alpha * 0.36).toFixed(3)})`);
      dg.addColorStop(1, "rgba(255, 210, 160, 0)");
      ctx.strokeStyle = dg;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(comet.x, comet.y);
      ctx.quadraticCurveTo(comet.x - 54, comet.y - 2, dx2, dy2);
      ctx.stroke();

      /* Sharp nucleus */
      ctx.globalAlpha = comet.alpha;
      ctx.drawImage(cometNucleusSprite, comet.x - 18, comet.y - 18, 36, 36);
      ctx.restore();
    }

    /* ---- 5. Realistic Rotating Shaded Asteroids ---- */
    for (let i = 0; i < asteroids.length; i++) {
      const ast = asteroids[i];
      if (animate) {
        ast.x += ast.vx * dt;
        ast.y += ast.vy * dt;
        ast.rotation += ast.rotSpeed * dt;

        if (ast.x < -100 || ast.x > width + 100 || ast.y < -100 || ast.y > height + 100) {
          const np = spawnAsteroidPosition(false);
          const spd = rand(CONFIG.ASTEROID_SPEED_MIN, CONFIG.ASTEROID_SPEED_MAX) * (0.55 + ast.depth * 0.7);
          const ang = np.fromLeft ? rand(-0.22, 0.22) : Math.PI + rand(-0.22, 0.22);
          ast.x = np.x;
          ast.y = np.y;
          ast.vx = Math.cos(ang) * spd;
          ast.vy = Math.sin(ang) * spd;
        }
      }

      const drawX = ast.x - normX * CONFIG.PARALLAX_STRENGTH * ast.depth * 0.8;
      const drawY = ast.y - normY * CONFIG.PARALLAX_STRENGTH * ast.depth * 0.8;

      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.rotate(ast.rotation);
      ctx.globalAlpha = ast.alpha;
      ctx.drawImage(ast.sprite, -ast.size * 0.5, -ast.size * 0.5, ast.size, ast.size);
      ctx.restore();
    }

    /* ---- 6. Coherent Radiant Meteoroid Shower ---- */
    if (animate) {
      meteorTimer -= dt;
      if (meteorTimer <= 0) {
        spawnMeteor();
        meteorTimer = rand(CONFIG.METEOR_MIN_SEC, CONFIG.METEOR_MAX_SEC);
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (let i = 0; i < meteorPool.length; i++) {
      const m = meteorPool[i];
      if (!m.active) continue;
      if (animate) {
        m.life += dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.life >= m.maxLife) {
          m.active = false;
          continue;
        }
      }

      const progress = m.life / m.maxLife;
      const fade = Math.sin(progress * Math.PI) * m.alpha;
      const mag = Math.sqrt(m.vx * m.vx + m.vy * m.vy) || 1;
      const tailX = m.x - (m.vx / mag) * m.len;
      const tailY = m.y - (m.vy / mag) * m.len;

      const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      grad.addColorStop(0, `rgba(255, 255, 255, ${fade.toFixed(3)})`);
      grad.addColorStop(0.28, rgbStr(m.rgb, fade * 0.72));
      grad.addColorStop(1, rgbStr(m.rgb, 0));

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
    }

    /* ---- 7. Dramatic Hero Fireball / Bolide + Fragmentation Sparks ---- */
    if (animate) {
      bolideTimer -= dt;
      if (!bolide.active && bolideTimer <= 0) {
        spawnBolide();
        bolideTimer = rand(CONFIG.BOLIDE_MIN_SEC, CONFIG.BOLIDE_MAX_SEC);
      }

      if (bolide.active) {
        bolide.life += dt;
        bolide.flickerPhase += dt * 32;
        bolide.x += bolide.vx * dt;
        bolide.y += bolide.vy * dt;

        bolide.sparkAccum += dt;
        if (bolide.sparkAccum >= 0.025) {
          bolide.sparkAccum = 0;
          emitBolideSpark(bolide.x, bolide.y, bolide.vx, bolide.vy);
        }

        if (bolide.life >= bolide.maxLife || bolide.x < -200 || bolide.y > height + 200) {
          bolide.active = false;
        }
      }
    }

    if (bolide.active) {
      const bp = bolide.life / bolide.maxLife;
      const flicker = 0.85 + Math.sin(bolide.flickerPhase) * 0.15;
      const bf = Math.sin(bp * Math.PI) * flicker;
      const mag = Math.sqrt(bolide.vx * bolide.vx + bolide.vy * bolide.vy) || 1;
      const tailLen = 210;
      const tx = bolide.x - (bolide.vx / mag) * tailLen;
      const ty = bolide.y - (bolide.vy / mag) * tailLen;

      const bg = ctx.createLinearGradient(bolide.x, bolide.y, tx, ty);
      bg.addColorStop(0, `rgba(255, 255, 255, ${bf.toFixed(3)})`);
      bg.addColorStop(0.22, `rgba(180, 232, 255, ${(bf * 0.85).toFixed(3)})`);
      bg.addColorStop(0.52, `rgba(255, 198, 108, ${(bf * 0.55).toFixed(3)})`);
      bg.addColorStop(1, "rgba(255, 112, 48, 0)");

      ctx.strokeStyle = bg;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(bolide.x, bolide.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      /* White-hot pre-rendered bloom head */
      ctx.globalAlpha = bf;
      ctx.drawImage(bolideHeadSprite, bolide.x - 24, bolide.y - 24, 48, 48);
      ctx.globalAlpha = 1;
    }

    /* Cooling fragmentation sparks */
    for (let i = 0; i < sparkPool.length; i++) {
      const sp = sparkPool[i];
      if (!sp.active) continue;
      if (animate) {
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sp.active = false;
          continue;
        }
        sp.vx *= Math.exp(-dt * 2.4);
        sp.vy *= Math.exp(-dt * 2.4);
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
      const heat = 1 - sp.life / sp.maxLife;
      const r = 255;
      const g = Math.round(115 + heat * 130);
      const b = Math.round(50 + heat * heat * 170);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${heat.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size * (0.4 + heat * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }

    /* Stardust click ripples */
    for (let i = 0; i < ripplePool.length; i++) {
      const rp = ripplePool[i];
      if (!rp.active) continue;
      if (animate) {
        rp.radius += dt * 155;
        rp.alpha -= dt * 1.1;
        if (rp.alpha <= 0 || rp.radius >= rp.maxRadius) {
          rp.active = false;
          continue;
        }
      }
      ctx.strokeStyle = `rgba(253, 224, 71, ${(rp.alpha * 0.55).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(191, 217, 255, ${(rp.alpha * 0.35).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.radius * 0.62, 0, Math.PI * 2);
      ctx.stroke();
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
    pointerX = e.clientX;
    pointerY = e.clientY;
  }

  function onPointerLeave() {
    pointerActive = false;
  }

  function onPointerDown(e) {
    if (!active || reducedMotionQuery.matches) return;
    if (isInteractiveTarget(e.target)) return;
    triggerClickBurst(e.clientX, e.clientY);
  }

  function onScroll() {
    if (!active || reducedMotionQuery.matches) return;
    const sy = window.scrollY || 0;
    scrollVel = clamp((sy - lastScrollY) * 14, -900, 900);
    lastScrollY = sy;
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
    window.addEventListener("scroll", onScroll, { passive: true });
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
    window.removeEventListener("scroll", onScroll);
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
  window.StarfieldController = {
    start() {
      if (active) return;
      active = true;
      pointerActive = false;
      pointerFade = 0;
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
      spawnMeteor(rand(width * 0.65, width * 0.98), rand(-10, height * 0.25), 0.9);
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
      bgSpaceCanvas = null;
      stars = [];
      asteroids = [];
      meteorPool = [];
      sparkPool = [];
    }
  };
})();
