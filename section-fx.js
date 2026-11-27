/* Section background effects: one lightweight canvas particle layer per backdrop.
   Each layer only runs while its section is on screen and the tab is visible.
   Coordinates are normalised to the 1672x941 background art, mapped with the
   same "cover / centre" fit the backgrounds use, so effects stay pinned to the
   lanterns, light shafts and pillars at any window size. */
(() => {
  const ART_W = 1672;
  const ART_H = 941;
  const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);

  /* Pre-rendered glow sprites (drawn once, then stamped with drawImage). */
  const spriteCache = new Map();
  function sprite(color, core = 0.18) {
    const key = color + core;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const size = 64;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(core, color.replace("A", "1"));
    grad.addColorStop(0.45, color.replace("A", "0.28"));
    grad.addColorStop(1, color.replace("A", "0"));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    spriteCache.set(key, c);
    return c;
  }

  function glintSprite(color) {
    const key = "glint" + color;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const size = 128;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.globalCompositeOperation = "lighter";
    g.drawImage(sprite(color, 0.08), 40, 40, 48, 48);
    for (const [w, h] of [[size, 3], [3, size]]) {
      const grad = w > h
        ? g.createLinearGradient(0, 0, size, 0)
        : g.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, color.replace("A", "0"));
      grad.addColorStop(0.5, "rgba(255,255,255,0.95)");
      grad.addColorStop(1, color.replace("A", "0"));
      g.fillStyle = grad;
      g.fillRect((size - w) / 2, (size - h) / 2, w, h);
    }
    spriteCache.set(key, c);
    return c;
  }

  const GOLD = "rgba(255,206,128,A)";
  const PALE = "rgba(214,232,255,A)";
  const BLUE = "rgba(92,168,255,A)";
  const ICE = "rgba(150,214,255,A)";
  const EMBER = "rgba(255,138,52,A)";
  const BLOOD = "rgba(255,62,48,A)";

  /* ---------- particle behaviours ---------- */

  // Generic drifting mote. Spawns inside a box, drifts with sway, fades in/out.
  function makeDrifter(cfg) {
    const p = {};
    p.reset = (initial) => {
      const [x0, y0, x1, y1] = cfg.box;
      p.u = rand(x0, x1);
      p.v = initial ? rand(y0, y1) : (cfg.vy < 0 ? y1 : y0);
      if (cfg.spawnAt) [p.u, p.v] = cfg.spawnAt(initial);
      p.vx = rand(-1, 1) * cfg.vx;
      p.vy = cfg.vy * rand(0.6, 1.4);
      p.size = rand(cfg.size[0], cfg.size[1]);
      p.life = 0;
      p.maxLife = rand(cfg.life[0], cfg.life[1]);
      if (initial) p.life = rand(0, p.maxLife);
      p.phase = rand(0, TAU);
      p.sway = rand(0.4, 1) * (cfg.sway ?? 0.004);
      p.color = Array.isArray(cfg.color) ? cfg.color[(Math.random() * cfg.color.length) | 0] : cfg.color;
      p.twinkle = cfg.twinkle ? rand(2, 6) : 0;
    };
    p.update = (dt) => {
      p.life += dt;
      if (p.life > p.maxLife) p.reset(false);
      p.u += (p.vx + Math.sin(p.life * 0.9 + p.phase) * p.sway) * dt;
      p.v += p.vy * dt;
    };
    p.draw = (ctx, map, t) => {
      const k = p.life / p.maxLife;
      let a = Math.min(1, k * 5, (1 - k) * 3) * (cfg.alpha ?? 1);
      if (p.twinkle) a *= 0.55 + 0.45 * Math.sin(t * p.twinkle + p.phase);
      if (a <= 0.01) return;
      const s = p.size * map.scale;
      ctx.globalAlpha = a;
      ctx.drawImage(sprite(p.color), map.x(p.u) - s / 2, map.y(p.v) - s / 2, s, s);
    };
    p.reset(true);
    return p;
  }

  // Aether ribbon: a glowing comet tracing a looping path near a pillar.
  function makeWisp(cfg) {
    const p = { t: rand(0, 20) };
    p.update = (dt) => { p.t += dt * cfg.speed; };
    p.draw = (ctx, map) => {
      const steps = 22;
      for (let i = 0; i < steps; i++) {
        const tt = p.t - i * 0.035;
        const u = cfg.cx + Math.sin(tt * 1.1 + cfg.seed) * cfg.rx + Math.sin(tt * 2.7) * cfg.rx * 0.25;
        const v = cfg.cy + Math.sin(tt * 0.7 + cfg.seed * 2) * cfg.ry + Math.cos(tt * 1.9) * cfg.ry * 0.3;
        const fade = 1 - i / steps;
        const pulse = 0.55 + 0.45 * Math.sin(p.t * 0.6 + cfg.seed);
        const s = cfg.size * map.scale * (0.35 + fade * 0.9);
        ctx.globalAlpha = fade * fade * pulse * cfg.alpha;
        ctx.drawImage(sprite(cfg.color, 0.1), map.x(u) - s / 2, map.y(v) - s / 2, s, s);
      }
    };
    return p;
  }

  // Cross-shaped star glint that flares now and then.
  function makeGlint(cfg) {
    const p = {};
    p.reset = (initial) => {
      const [x0, y0, x1, y1] = cfg.box;
      p.u = rand(x0, x1);
      p.v = rand(y0, y1);
      p.wait = initial ? rand(0, cfg.every) : rand(cfg.every * 0.5, cfg.every * 1.5);
      p.dur = rand(0.9, 1.6);
      p.age = -p.wait;
      p.size = rand(cfg.size[0], cfg.size[1]);
    };
    p.update = (dt) => {
      p.age += dt;
      if (p.age > p.dur) p.reset(false);
    };
    p.draw = (ctx, map) => {
      if (p.age < 0) return;
      const k = p.age / p.dur;
      const a = Math.sin(k * Math.PI);
      const s = p.size * map.scale * (0.6 + a * 0.6);
      ctx.globalAlpha = a;
      ctx.drawImage(glintSprite(cfg.color), map.x(p.u) - s / 2, map.y(p.v) - s / 2, s, s);
    };
    p.reset(true);
    return p;
  }

  /* ---------- scenes (positions are fractions of the background art) ---------- */

  const many = (n, fn) => Array.from({ length: n }, fn);

  const scenes = {
    // Rewards: moonlit treasury hall with a centre light shaft and blue aether at the pillars.
    treasury: (density) => [
      ...many(Math.round(46 * density), () => makeDrifter({
        box: [0.44, -0.02, 0.56, 0.7], vx: 0.004, vy: 0.018, sway: 0.01,
        spawnAt: (initial) => {
          const v = initial ? rand(0, 0.7) : -0.02;
          return [0.5 + rand(-1, 1) * (0.035 + v * 0.06), v];
        },
        size: [5, 13], life: [7, 14], color: [GOLD, PALE, PALE], twinkle: true, alpha: 0.95,
      })),
      ...many(Math.round(34 * density), (_, i) => makeDrifter({
        box: i % 2 ? [0.03, 0.3, 0.3, 0.8] : [0.7, 0.3, 0.97, 0.8], vx: 0.006, vy: -0.03, sway: 0.012,
        size: [6, 16], life: [5, 10], color: [BLUE, ICE], twinkle: true,
      })),
      makeWisp({ cx: 0.24, cy: 0.47, rx: 0.045, ry: 0.07, speed: 0.75, seed: 1, size: 26, color: BLUE, alpha: 0.75 }),
      makeWisp({ cx: 0.13, cy: 0.52, rx: 0.04, ry: 0.06, speed: 0.6, seed: 4, size: 22, color: ICE, alpha: 0.6 }),
      makeWisp({ cx: 0.77, cy: 0.46, rx: 0.045, ry: 0.07, speed: 0.7, seed: 2.5, size: 26, color: BLUE, alpha: 0.75 }),
      makeWisp({ cx: 0.88, cy: 0.53, rx: 0.04, ry: 0.06, speed: 0.65, seed: 6, size: 22, color: ICE, alpha: 0.6 }),
      ...many(9, () => makeGlint({ box: [0.32, 0.44, 0.68, 0.6], every: 6, size: [26, 46], color: PALE })),
      ...many(2, () => makeGlint({ box: [0.07, 0.02, 0.22, 0.24], every: 5, size: [60, 96], color: GOLD })),
      ...many(2, () => makeGlint({ box: [0.78, 0.02, 0.93, 0.24], every: 5, size: [60, 96], color: GOLD })),
    ],

    // Rules overview: tunnel out to the arena. Light dust streams toward the viewer,
    // embers climb from both lanterns.
    entrance: (density) => [
      // Fine dust hanging in the daylight that spills out of the arena opening:
      // slow, sparse, brightest close to the light.
      ...many(Math.round(52 * density), () => makeDrifter({
        box: [0.36, 0.52, 0.64, 1.0], vx: 0.0025, vy: -0.004, sway: 0.006,
        spawnAt: () => {
          const v = rand(0.6, 1.0);
          const spread = 0.08 + (v - 0.6) * 0.45;
          return [0.5 + rand(-1, 1) * spread, v];
        },
        size: [3, 7], life: [9, 16], color: [PALE, "rgba(255,236,206,A)"], twinkle: true, alpha: 0.7,
      })),
      // A few large, out-of-focus motes drifting close to the camera.
      ...many(Math.round(5 * density), () => makeDrifter({
        box: [0.25, 0.55, 0.75, 1.0], vx: 0.004, vy: -0.003, sway: 0.01,
        size: [26, 44], life: [12, 20], color: PALE, alpha: 0.16,
      })),
      // Lantern embers.
      ...[0.089, 0.908].flatMap((u) => many(Math.round(12 * density), () => makeDrifter({
        box: [u - 0.01, 0.6, u + 0.01, 0.62], vx: 0.007, vy: -0.045, sway: 0.018,
        size: [4, 9], life: [2.5, 4.5], color: [EMBER, GOLD], twinkle: true,
      }))),
    ],

    // Tournament rules: the dark tribunal. Elyos motes rise on the left, Asmodian
    // embers on the right, ash falls through the moonlight, lanterns spit sparks.
    tribunal: (density) => [
      ...many(Math.round(30 * density), () => makeDrifter({
        box: [0.0, 0.25, 0.26, 1.0], vx: 0.006, vy: -0.035, sway: 0.014,
        size: [6, 15], life: [5, 9], color: [BLUE, ICE], twinkle: true,
      })),
      ...many(Math.round(30 * density), () => makeDrifter({
        box: [0.74, 0.25, 1.0, 1.0], vx: 0.006, vy: -0.035, sway: 0.014,
        size: [6, 15], life: [5, 9], color: [BLOOD, EMBER], twinkle: true,
      })),
      ...[0.111, 0.888].flatMap((u) => many(Math.round(12 * density), () => makeDrifter({
        box: [u - 0.01, 0.55, u + 0.01, 0.57], vx: 0.008, vy: -0.05, sway: 0.02,
        size: [4, 9], life: [2.5, 4.5], color: [EMBER, GOLD], twinkle: true,
      }))),
      ...many(Math.round(36 * density), () => makeDrifter({
        box: [0.25, -0.02, 0.75, 0.95], vx: 0.005, vy: 0.012, sway: 0.012,
        size: [3, 8], life: [9, 16], color: PALE, alpha: 0.55,
      })),
    ],
  };

  /* ---------- layer runtime ---------- */

  class FxLayer {
    constructor(frame) {
      this.frame = frame;
      this.canvas = frame.querySelector("canvas");
      this.ctx = this.canvas.getContext("2d");
      this.sceneName = frame.dataset.fx;
      this.visible = false;
      this.raf = 0;
      this.last = 0;
      this.time = 0;
      this.resize();
      this.particles = scenes[this.sceneName](this.density);
      new ResizeObserver(() => { this.resize(); if (!this.raf) this.render(0); }).observe(frame);
    }

    resize() {
      const { width, height } = this.frame.getBoundingClientRect();
      if (!width || !height) return;
      // Soft glows don't need retina resolution; capping DPR keeps fill cost low.
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.w = width;
      this.h = height;
      this.dpr = dpr;
      const scale = Math.max(width / ART_W, height / ART_H);
      const ox = (width - ART_W * scale) / 2;
      const oy = (height - ART_H * scale) / 2;
      const artScale = (ART_W * scale) / 1920; // particle sizes are authored for a 1920-wide stage
      this.map = { x: (u) => ox + u * ART_W * scale, y: (v) => oy + v * ART_H * scale, scale: artScale };
      this.density = width < 700 ? 0.55 : 1;
    }

    start() {
      if (this.raf || !motion.matches) return;
      this.last = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - this.last) / 1000);
        this.last = now;
        this.render(dt);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }

    stop() {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }

    render(dt) {
      const { ctx } = this;
      this.time += dt;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, this.w, this.h);
      ctx.globalCompositeOperation = "lighter";
      for (const p of this.particles) {
        p.update(dt);
        p.draw(ctx, this.map, this.time);
      }
    }
  }

  const layers = Array.from(document.querySelectorAll(".section-fx[data-fx]"), (frame) => new FxLayer(frame));
  const byFrame = new Map(layers.map((layer) => [layer.frame, layer]));

  function sync(layer) {
    if (layer.visible && !document.hidden && motion.matches) layer.start();
    else layer.stop();
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const layer = byFrame.get(entry.target);
      layer.visible = entry.isIntersecting;
      sync(layer);
    }
  });

  for (const layer of layers) {
    // Warm the simulation so particles are already spread out on first view.
    for (let i = 0; i < 90; i++) layer.render(1 / 15);
    observer.observe(layer.frame);
  }

  document.addEventListener("visibilitychange", () => layers.forEach(sync));
  motion.addEventListener("change", () => layers.forEach(sync));

  /* ---------- section title reveals ---------- */
  // A chapter's title burns in once the page has finished scrolling to that
  // chapter (chapter-scroll.js marks the nav link as current at that moment),
  // so the reveal never starts half-way through a scroll transition. Leaving the
  // chapter resets it, so it plays again on the next visit.
  document.documentElement.classList.add("fx-ready");
  const titleFor = new Map();
  for (const title of document.querySelectorAll(".rewards-header h2, .rules-intro h1")) {
    const section = title.closest("main > section");
    if (section) titleFor.set(`#${section.id}`, title);
  }
  const navLinks = Array.from(document.querySelectorAll(".chapter-nav-link"));

  function syncTitles() {
    const current = navLinks.find((link) => link.getAttribute("aria-current") === "location");
    for (const [hash, title] of titleFor) {
      title.classList.toggle("fx-title-in", current?.hash === hash);
    }
  }

  if (navLinks.length) {
    const navObserver = new MutationObserver(syncTitles);
    navLinks.forEach((link) => navObserver.observe(link, { attributes: true, attributeFilter: ["aria-current"] }));
    syncTitles();
  } else {
    titleFor.forEach((title) => title.classList.add("fx-title-in"));
  }
})();
