/*
 * ============================================================================
 * CYBERPUNK FOREGROUND NEON RAIN OVERLAY (js/cyber-rain.js)
 * ============================================================================
 * Renders a delicate, high-speed diagonal neon rain curtain + subtle ambient
 * screen-glass streaks directly ABOVE the portfolio shell when the active
 * theme is `cyberpunk` (`#cyber-rain-front`, pointer-events: none).
 * Automatically pauses when another theme is selected or tab is hidden.
 * ============================================================================
 */
(function () {
  const canvas = document.getElementById("cyber-rain-front");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = null;
  let running = false;
  let lastTs = 0;
  let drops = [];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function buildDrops() {
    const isMobile = width < 640;
    const count = isMobile ? 22 : 44;
    drops = Array.from({ length: count }, () => {
      const palette = Math.random();
      const color =
        palette < 0.58
          ? "0, 240, 255"   /* cryo-cyan */
          : palette < 0.86
            ? "255, 46, 136" /* electric magenta */
            : "255, 174, 0"; /* sodium amber */
      return {
        x: rand(-width * 0.1, width * 1.1),
        y: rand(-height, height),
        len: rand(22, 62),
        speed: rand(560, 1080),
        alpha: rand(0.08, 0.24),
        lw: rand(0.8, 1.55),
        color
      };
    });
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, width < 640 ? 1.25 : 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    buildDrops();
  }

  function frame(ts) {
    if (!running) return;
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const slant = -0.18;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      d.y += d.speed * dt;
      d.x += d.speed * slant * dt;

      if (d.y - d.len > height || d.x < -80) {
        d.y = rand(-120, -20);
        d.x = rand(0, width * 1.18);
      }

      const x2 = d.x + d.len * slant;
      const y2 = d.y + d.len;
      const grad = ctx.createLinearGradient(d.x, d.y, x2, y2);
      grad.addColorStop(0, `rgba(${d.color}, 0)`);
      grad.addColorStop(0.7, `rgba(${d.color}, ${d.alpha * 0.6})`);
      grad.addColorStop(1, `rgba(${d.color}, ${d.alpha})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = d.lw;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    rafId = window.requestAnimationFrame(frame);
  }

  function shouldRun() {
    return (
      document.documentElement.getAttribute("data-theme") === "cyberpunk" &&
      !document.hidden &&
      !reducedMotion.matches
    );
  }

  function sync() {
    if (shouldRun()) {
      if (!running) {
        running = true;
        lastTs = 0;
        resize();
        rafId = window.requestAnimationFrame(frame);
      }
    } else {
      running = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  const observer = new MutationObserver(sync);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"]
  });

  window.addEventListener("resize", () => {
    if (running) resize();
  }, { passive: true });
  document.addEventListener("visibilitychange", sync);
  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener("change", sync);
  }

  sync();
})();
