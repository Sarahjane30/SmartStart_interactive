/* Waters // How it all connects — full-screen interactive machine for kiosk visitors.
   Motion is the navigation: tap a part to isolate it, tap again to zoom, swipe or scroll to
   travel through the story. It ends with something from the visitor's own day. */

(function () {
  const root = document.getElementById("wm");
  if (!root) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const PALETTE = {
    night: {
      cyan: [96, 214, 255],
      blue: [96, 136, 255],
      violet: [170, 128, 255],
      ice: [218, 232, 255],
      mint: [112, 238, 208],
      amber: [255, 198, 120],
      steel: [150, 165, 196],
    },
    /* Sampled from Waters corporate brand art: #0077BB white→blue field */
    brand: {
      cyan: [0, 119, 187],
      blue: [0, 140, 205],
      violet: [56, 150, 205],
      ice: [210, 232, 245],
      mint: [90, 175, 215],
      amber: [0, 100, 160],
      steel: [130, 170, 200],
    },
  };
  const C = {
    cyan: PALETTE.night.cyan.slice(),
    blue: PALETTE.night.blue.slice(),
    violet: PALETTE.night.violet.slice(),
    ice: PALETTE.night.ice.slice(),
    mint: PALETTE.night.mint.slice(),
    amber: PALETTE.night.amber.slice(),
    steel: PALETTE.night.steel.slice(),
  };
  const AREA_COLORS = [C.cyan, C.mint, C.blue, C.violet];
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;
  function applyPalette(brand) {
    const src = brand ? PALETTE.brand : PALETTE.night;
    Object.keys(src).forEach((k) => {
      C[k][0] = src[k][0];
      C[k][1] = src[k][1];
      C[k][2] = src[k][2];
    });
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const $ = (sel) => root.querySelector(sel);
  const canvas = $(".wm-canvas");
  const bgEl = canvas ? document.createElement("div") : null;
  if (bgEl) {
    bgEl.className = "wm-bg";
    bgEl.setAttribute("aria-hidden", "true");
    canvas.before(bgEl);
  }
  const ctx = canvas.getContext("2d");
  const els = {
    labels: $(".wm-labels"),
    markers: $(".wm-markers"),
    panel: $(".wm-panel"),
    intro: $(".wm-intro"),
    rail: $(".wm-rail"),
    hint: $(".wm-hint"),
    finale: $(".wm-finale"),
    youWord: $(".wm-you-word"),
    youCard: $(".wm-you-float"),
    sources: $(".wm-sources"),
  };

  const ORDER = ["science", "impact", "technology", "world", "people", "you"];
  const LAYOUT = {
    science: { pos: [-2.4, 0.2, 0.35], hit: [0.5, 1.55], label: [0, 1.62, 0], zoom: [1.5, 2.15] },
    technology: { pos: [0, 1.6, -0.4], hit: [1.4, 0.72], label: [0, 0.82, 0], zoom: [1.2, 1.6] },
    impact: { pos: [2.4, 0.2, 0.3], hit: [1.15, 1.05], label: [0, 1.0, 0], zoom: [1.45, 2.05] },
    world: { pos: [1.6, -1.5, -0.9], hit: [0.78, 0.78], label: [0, 0.86, 0], zoom: [1.15, 1.15] },
    people: { pos: [-1.6, -1.5, -0.9], hit: [0.8, 0.78], label: [0, 0.86, 0], zoom: [1.15, 1.15] },
    you: { pos: [0, -1.9, 1.4], hit: [0.42, 0.42], label: [0, 0.4, 0], zoom: [1.05, 1.05] },
  };
  const HINTS = {
    overview: "Tap any part to open it · swipe or scroll to travel",
    active: "Tap the part again to zoom · swipe or scroll for next",
    deep: "Swipe or scroll for next",
    universe: "Choose an area to explore · swipe or scroll for the next chapter",
  };

  const fib = (n) =>
    Array.from({ length: n }, (_, i) => {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = Math.PI * (3 - Math.sqrt(5)) * i;
      return [Math.cos(th) * r, y, Math.sin(th) * r];
    });
  const GLOBE_DOTS = fib(260);
  const NODE_DIRS = Array.from({ length: 9 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 9) * TAU;
    const r = i % 2 ? 0.78 : 1.08;
    return [Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.9, Math.sin(a * 3) * 0.22];
  });
  const NODE_EDGES = (() => {
    const set = new Set();
    NODE_DIRS.forEach((a, i) => {
      NODE_DIRS.map((b, j) => [j, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])])
        .filter(([j]) => j !== i)
        .sort((p, q) => p[1] - q[1])
        .slice(0, 3)
        .forEach(([j]) => set.add(i < j ? `${i}-${j}` : `${j}-${i}`));
    });
    return [...set].map((k) => k.split("-").map(Number));
  })();

  const S = {
    data: null,
    opts: {},
    open: false,
    raf: 0,
    last: 0,
    t: 0,
    w: 1,
    h: 1,
    unit: 100,
    narrow: false,
    mx: 0,
    my: 0,
    smx: 0,
    smy: 0,
    yaw: 0,
    pitch: 0.16,
    cam: [0, 0, 0],
    zoom: 0.9,
    shift: 0,
    shiftY: 0,
    hover: null,
    active: null,
    level: 1,
    intro: true,
    finale: false,
    finaleShown: false,
    assemble: 0,
    closing: 0,
    youT: 0,
    youStage: 0,
    choice: null,
    chainT: 0,
    chamber: -1,
    division: 0,
    site: null,
    node: null,
    area: -1,
    globeSpin: 0,
    globeTarget: null,
    wheelAcc: 0,
    wheelLock: 0,
    touchY: null,
    fx: {},
    proj: {},
    dust: [],
    endOrb: null,
    brand: false,
    hud: 1,
    opening: false,
    px: -9999,
    py: -9999,
    uni: null,
    uniK: 0,
    uniText: false,
  };
  [...ORDER, "core"].forEach((id) => (S.fx[id] = { a: 0, k: 1, open: 0 }));
  for (let i = 0; i < 150; i += 1) {
    S.dust.push({
      p: [(Math.random() - 0.5) * 13, (Math.random() - 0.5) * 8, -5 + Math.random() * 8],
      v: [(Math.random() - 0.5) * 0.04, 0.02 + Math.random() * 0.05, 0],
      r: 0.4 + Math.random() * 1.3,
      tw: Math.random() * TAU,
    });
  }

  S.bub = Array.from({ length: 110 }, () => ({
    x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.004 + Math.random() * 0.012, tw: Math.random() * TAU,
  }));

  /* ---------- 3D ---------- */

  function project(p) {
    const x = p[0] - S.cam[0];
    const y = p[1] - S.cam[1];
    const z = p[2] - S.cam[2];
    const cy = Math.cos(S.yaw);
    const sy = Math.sin(S.yaw);
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const cp = Math.cos(S.pitch);
    const sp = Math.sin(S.pitch);
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    const persp = 8 / (8 - clamp(z2, -20, 6.5));
    const s = S.unit * S.zoom * persp;
    return { x: S.w / 2 + S.shift + x1 * s, y: S.h * 0.5 + S.shiftY - y2 * s, s, z: z2 };
  }

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const bez = (a, c, b, u) => mix(mix(a, c, u), mix(c, b, u), u);

  function posOf(id) {
    const k = ease(S.assemble) * (1 - ease(S.closing));
    return mix([0, 0, 0], LAYOUT[id].pos, k);
  }

  function ring(center, r, tiltX, tiltZ, spin, n = 64) {
    const pts = [];
    const ctx0 = Math.cos(tiltX);
    const stx = Math.sin(tiltX);
    const ctz = Math.cos(tiltZ);
    const stz = Math.sin(tiltZ);
    for (let i = 0; i <= n; i += 1) {
      const a = spin + (i / n) * TAU;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y1 = -z * stx;
      const z1 = z * ctx0;
      const x2 = x * ctz - y1 * stz;
      const y2 = x * stz + y1 * ctz;
      pts.push(project([center[0] + x2, center[1] + y2, center[2] + z1]));
    }
    return pts;
  }

  function strokePts(pts, color, alpha, width, refZ, backFade = 0.3) {
    if (alpha <= 0.01) return;
    const front = new Path2D();
    const back = new Path2D();
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const path = refZ === undefined || (a.z + b.z) / 2 >= refZ ? front : back;
      path.moveTo(a.x, a.y);
      path.lineTo(b.x, b.y);
    }
    ctx.lineWidth = width * 0.8;
    ctx.strokeStyle = rgba(color, alpha * backFade);
    ctx.stroke(back);
    ctx.lineWidth = width;
    ctx.strokeStyle = rgba(color, alpha);
    ctx.stroke(front);
  }

  // Dots and glows are stamped from small pre-rendered sprites, one per colour. Hundreds are drawn every frame,
  // and building a path or a gradient for each one was the main cost on laptops.
  const SPRITES = new Map();
  function sprite(kind, c) {
    const q = (v) => Math.min(255, Math.round(v / 6) * 6);
    const key = `${kind}${q(c[0])},${q(c[1])},${q(c[2])}`;
    let sp = SPRITES.get(key);
    if (sp) return sp;
    const n = kind === "g" ? 64 : 32;
    sp = document.createElement("canvas");
    sp.width = sp.height = n;
    const g = sp.getContext("2d");
    const col = [q(c[0]), q(c[1]), q(c[2])];
    if (kind === "g") {
      const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      gr.addColorStop(0, rgba(col, 1));
      gr.addColorStop(0.35, rgba(col, 0.32));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, n, n);
    } else {
      g.fillStyle = rgba(col, 1);
      g.beginPath();
      g.arc(n / 2, n / 2, n / 2 - 0.5, 0, TAU);
      g.fill();
    }
    SPRITES.set(key, sp);
    return sp;
  }

  function glow(x, y, r, color, a) {
    if (a <= 0.01 || r <= 0.5) return;
    const sp = sprite("g", color);
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(sp, x - r, y - r, r * 2, r * 2);
    if (a > 1) {
      ctx.globalAlpha = Math.min(1, a - 1);
      ctx.drawImage(sp, x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function dot(x, y, r, color, a) {
    if (a <= 0.01) return;
    ctx.fillStyle = rgba(color, a);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.4, r), 0, TAU);
    ctx.fill();
  }

  function glassSphere(x, y, r, color, a) {
    if (a <= 0.01) return;
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
    g.addColorStop(0, rgba(C.ice, 0.55 * a));
    g.addColorStop(0.35, rgba(color, 0.22 * a));
    g.addColorStop(1, rgba(color, 0.05 * a));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(C.ice, 0.35 * a);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /* ---------- backdrop ---------- */

  function drawBackdrop() {
    ctx.globalCompositeOperation = "source-over";
    const cx = S.w / 2 + S.shift * 0.6;
    const cy = S.h * 0.5;
    const R = Math.max(S.w, S.h);
    const hud = S.hud;
    if (S.brand && !S.opening) {
      const bg = ctx.createLinearGradient(0, 0, S.w, 0);
      bg.addColorStop(0, "#ffffff");
      bg.addColorStop(0.42, "#b7d9ee");
      bg.addColorStop(1, "#0077bb");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, S.w, S.h);
      const veil = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.7);
      veil.addColorStop(0, "rgba(255,255,255,0.28)");
      veil.addColorStop(0.55, "rgba(255,255,255,0)");
      veil.addColorStop(1, "rgba(0,70,120,0.18)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, S.w, S.h);
    } else {
      // The vignette lives on a compositor layer behind the canvas: refilling a full-screen gradient every frame
      // was the single most expensive thing the scene drew.
      ctx.clearRect(0, 0, S.w, S.h);
      const size = Math.round(R * 1.5);
      const tx = Math.round(cx - size / 2);
      const ty = Math.round(cy - size / 2);
      const key = `${size}|${tx}|${ty}`;
      if (bgEl && bgEl.dataset.k !== key) {
        bgEl.dataset.k = key;
        bgEl.style.width = bgEl.style.height = `${size}px`;
        bgEl.style.transform = `translate3d(${tx}px,${ty}px,0)`;
      }
    }
    if (bgEl) bgEl.hidden = !!(S.brand && !S.opening);

    const m = Math.min(S.w, S.h);
    const ox = cx + S.smx * -14;
    const oy = cy + S.smy * -10;
    ctx.lineWidth = 1;
    [0.26, 0.4, 0.56].forEach((f, i) => {
      ctx.strokeStyle = rgba(C.ice, (i === 1 ? 0.06 : 0.035) * hud);
      ctx.setLineDash(i === 2 ? [2, 7] : []);
      ctx.beginPath();
      ctx.arc(ox, oy, m * f, 0, TAU);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    const tickR = m * 0.4;
    const rot = S.t * 0.02;
    [true, false].forEach((major) => {
      ctx.strokeStyle = rgba(C.ice, (major ? 0.12 : 0.05) * hud);
      ctx.beginPath();
      for (let i = 0; i < 144; i += 1) {
        if ((i % 12 === 0) !== major) continue;
        const a = rot + (i / 144) * TAU;
        const len = major ? 12 : i % 3 === 0 ? 6 : 3;
        ctx.moveTo(ox + Math.cos(a) * tickR, oy + Math.sin(a) * tickR);
        ctx.lineTo(ox + Math.cos(a) * (tickR + len), oy + Math.sin(a) * (tickR + len));
      }
      ctx.stroke();
    });
    ctx.strokeStyle = rgba(C.ice, 0.035 * hud);
    ctx.setLineDash([4, 10]);
    ctx.beginPath();
    ctx.moveTo(0, oy);
    ctx.lineTo(S.w, oy);
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, S.h);
    ctx.stroke();
    ctx.setLineDash([]);

    const base = S.h * 0.9;
    ctx.strokeStyle = rgba(C.cyan, 0.07 * hud);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const off = (S.t * 40) % S.w;
    for (let x = 0; x <= S.w; x += 4) {
      const u = (x + off) / 90;
      const peaks =
        Math.exp(-Math.pow(((x + off) % 520) - 140, 2) / 90) * 42 +
        Math.exp(-Math.pow(((x + off) % 520) - 300, 2) / 260) * 24 +
        Math.exp(-Math.pow(((x + off) % 520) - 410, 2) / 60) * 34;
      const y = base - peaks - Math.sin(u) * 1.2;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.globalCompositeOperation = "lighter";
    for (const d of S.dust) {
      const p = project(d.p);
      if (p.z > 6) continue;
      const depth = clamp((p.z + 5) / 9, 0, 1);
      const tw = 0.6 + 0.4 * Math.sin(S.t * 1.3 + d.tw);
      dot(p.x, p.y, d.r * (0.5 + depth), C.ice, (0.08 + depth * 0.22) * tw);
    }
    if (S.opening) {
      const dt = Math.min(0.05, S.t - (S.bubT ?? S.t));
      S.bubT = S.t;
      for (const b of S.bub) {
        if (!reduce) b.y -= b.v * dt;
        if (b.y < -0.02) { b.y = 1.02; b.x = Math.random(); }
        const tw = 0.55 + 0.45 * Math.sin(S.t * 0.9 + b.tw);
        dot(b.x * S.w + Math.sin(S.t * 0.3 + b.tw) * 6, b.y * S.h, b.r, C.ice, 0.22 * tw);
      }
    }
  }

  /* ---------- machine parts ---------- */

  function pipeCtrl(to) {
    return [to[0] * 0.45, to[1] * 0.45 + (to[1] >= 0 ? 0.55 : -0.25), to[2] * 0.45 + 0.35];
  }

  function drawPipes() {
    ORDER.forEach((id, idx) => {
      const a = Math.min(S.fx.core.a, S.fx[id].a) * (id === "you" && S.active !== "you" ? 0.35 : 1);
      if (a <= 0.02) return;
      const to = posOf(id);
      const ctrl = pipeCtrl(to);
      const pts = [];
      for (let i = 0; i <= 26; i += 1) pts.push(project(bez([0, 0, 0], ctrl, to, i / 26)));
      ctx.globalCompositeOperation = "source-over";
      ctx.lineCap = "round";
      strokePts(pts, C.ice, 0.05 * a, Math.max(4, 0.09 * pts[13].s), undefined);
      ctx.globalCompositeOperation = "lighter";
      strokePts(pts, idx % 2 ? C.violet : C.cyan, 0.26 * a, 1, undefined);
      for (let i = 0; i < 4; i += 1) {
        const u = (S.t * (0.16 + idx * 0.012) + i / 4 + idx * 0.13) % 1;
        const p = project(bez([0, 0, 0], ctrl, to, u));
        const col = idx % 2 ? C.violet : C.cyan;
        glow(p.x, p.y, 0.09 * p.s, col, 0.55 * a);
        dot(p.x, p.y, 0.018 * p.s, C.ice, 0.9 * a);
      }
    });
  }

  function drawCore() {
    const a = S.fx.core.a * ease(S.assemble * 1.6);
    if (a <= 0.01) return;
    const k = 1 - ease(S.closing) * 0.55;
    const c = project([0, 0, 0]);
    ctx.globalCompositeOperation = "lighter";
    glow(c.x, c.y, 1.3 * c.s * k, C.blue, 0.26 * a);
    glow(c.x, c.y, 0.45 * c.s * k, C.cyan, 0.65 * a * (0.85 + 0.15 * Math.sin(S.t * 1.6)));
    glassSphere(c.x, c.y, 0.2 * c.s * k, C.cyan, a);
    const rings = [
      [0.55, 1.15, 0.25, 0.45, C.cyan],
      [0.76, 0.35, 1.2, -0.32, C.violet],
      [0.98, 1.5, -0.5, 0.2, C.blue],
      [1.18, 0.9, 0.7, -0.12, C.ice],
    ];
    rings.forEach(([r, tx, tz, sp, col], i) => {
      const pts = ring([0, 0, 0], r * k, tx + Math.sin(S.t * 0.25 + i) * 0.12, tz, S.t * sp, 72);
      strokePts(pts, col, (i === 3 ? 0.2 : 0.5) * a, i === 3 ? 0.8 : 1.3, c.z);
      const bead = pts[Math.floor(((S.t * sp * 0.3 + i * 0.2) % 1 + 1) % 1 * 72)];
      glow(bead.x, bead.y, 0.08 * c.s, col, 0.8 * a);
    });
  }

  function drawColumn(P, a, k) {
    const len = 1.25 * k;
    const r = 0.17 * k;
    const top = project([P[0], P[1] + len, P[2]]);
    const bot = project([P[0], P[1] - len, P[2]]);
    const wt = r * top.s;
    const wb = r * bot.s;
    ctx.globalCompositeOperation = "source-over";
    const g = ctx.createLinearGradient(top.x - wt, 0, top.x + wt, 0);
    g.addColorStop(0, rgba(C.ice, 0.22 * a));
    g.addColorStop(0.18, rgba(C.cyan, 0.06 * a));
    g.addColorStop(0.7, rgba(C.blue, 0.05 * a));
    g.addColorStop(0.92, rgba(C.ice, 0.16 * a));
    g.addColorStop(1, rgba(C.ice, 0.05 * a));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(top.x - wt, top.y);
    ctx.lineTo(top.x + wt, top.y);
    ctx.lineTo(bot.x + wb, bot.y);
    ctx.lineTo(bot.x - wb, bot.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(C.ice, 0.32 * a);
    ctx.lineWidth = 1;
    ctx.stroke();

    for (let i = 0; i < 70; i += 1) {
      const u = ((i * 0.618) % 1) * 0.96 + 0.02;
      const s = ((i * 0.377) % 1) * 1.6 - 0.8;
      const x = lerp(top.x, bot.x, u) + s * lerp(wt, wb, u);
      dot(x, lerp(top.y, bot.y, u), 0.9, C.ice, 0.08 * a);
    }

    ctx.globalCompositeOperation = "lighter";
    const bands = [C.cyan, C.violet, C.mint, C.blue];
    bands.forEach((col, i) => {
      const u = (S.t * 0.06 * (1 + i * 0.32) + i * 0.27) % 1;
      const y = lerp(top.y, bot.y, u);
      const x = lerp(top.x, bot.x, u);
      const hw = lerp(wt, wb, u) * 0.92;
      const h = (0.05 + 0.13 * u) * len * top.s;
      const bg = ctx.createLinearGradient(0, y - h, 0, y + h);
      bg.addColorStop(0, rgba(col, 0));
      bg.addColorStop(0.5, rgba(col, (0.85 - u * 0.35) * a));
      bg.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = bg;
      ctx.fillRect(x - hw, y - h, hw * 2, h * 2);
      glow(x, y, hw * 2.4, col, 0.18 * a);
    });

    ctx.globalCompositeOperation = "source-over";
    [
      [top, wt, -1],
      [bot, wb, 1],
    ].forEach(([p, w, dir]) => {
      const capH = 0.16 * p.s;
      const y0 = dir < 0 ? p.y - capH : p.y;
      const mg = ctx.createLinearGradient(p.x - w * 1.35, 0, p.x + w * 1.35, 0);
      mg.addColorStop(0, rgba(C.steel, 0.35 * a));
      mg.addColorStop(0.3, rgba(C.ice, 0.75 * a));
      mg.addColorStop(0.55, rgba(C.steel, 0.5 * a));
      mg.addColorStop(1, rgba([60, 72, 100], 0.6 * a));
      ctx.fillStyle = mg;
      ctx.fillRect(p.x - w * 1.35, y0, w * 2.7, capH);
      ctx.fillStyle = rgba(C.steel, 0.5 * a);
      ctx.fillRect(p.x - w * 0.35, dir < 0 ? y0 - capH * 0.9 : y0 + capH, w * 0.7, capH * 0.9);
    });

    const dw = 0.9 * bot.s * k;
    const dx = bot.x - wb * 2.2 - dw;
    const dy = bot.y - 0.1 * bot.s;
    const dh = 0.38 * bot.s * k;
    ctx.fillStyle = rgba([10, 20, 50], 0.55 * a);
    ctx.strokeStyle = rgba(C.cyan, 0.3 * a);
    ctx.beginPath();
    ctx.roundRect(dx, dy - dh, dw, dh, 4);
    ctx.fill();
    ctx.stroke();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = rgba(C.cyan, 0.8 * a);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const u = i / 40;
      const ph = (u + S.t * 0.08) % 1;
      const pk =
        Math.exp(-Math.pow(ph - 0.25, 2) / 0.0012) +
        0.6 * Math.exp(-Math.pow(ph - 0.55, 2) / 0.002) +
        0.8 * Math.exp(-Math.pow(ph - 0.8, 2) / 0.0008);
      const x = dx + 4 + u * (dw - 8);
      const y = dy - 5 - pk * (dh - 12);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function drawChambers(P, a, k) {
    const open = S.fx.technology.open;
    ctx.globalCompositeOperation = "lighter";
    const l = project([P[0] - 0.28 * k, P[1], P[2]]);
    const r = project([P[0] + 0.28 * k, P[1], P[2]]);
    const lg = ctx.createLinearGradient(l.x, l.y, r.x, r.y);
    lg.addColorStop(0, rgba(C.cyan, 0.7 * a));
    lg.addColorStop(1, rgba(C.violet, 0.7 * a));
    ctx.strokeStyle = lg;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
    for (let i = 0; i < 3; i += 1) {
      const u = (S.t * 0.5 + i / 3) % 1;
      glow(lerp(l.x, r.x, u), lerp(l.y, r.y, u), 0.07 * l.s, u < 0.5 ? C.cyan : C.violet, 0.8 * a);
    }
    [0, 1].forEach((i) => {
      const off = (i ? 1 : -1) * (0.74 + open * 0.3) * k;
      const c = [P[0] + off, P[1], P[2]];
      const col = i ? C.violet : C.cyan;
      const focus = S.chamber === -1 || S.chamber === i ? 1 : 0.35;
      const R = (0.46 + open * 0.2 + (S.chamber === i ? 0.06 : 0)) * k;
      const pc = project(c);
      glow(pc.x, pc.y, R * pc.s * 1.1, col, 0.3 * a * focus);
      ctx.globalCompositeOperation = "source-over";
      glassSphere(pc.x, pc.y, R * 0.42 * pc.s, col, a * focus);
      ctx.globalCompositeOperation = "lighter";
      glow(pc.x, pc.y, R * 0.25 * pc.s, col, 0.8 * a * focus * (0.8 + 0.2 * Math.sin(S.t * 2 + i)));
      const dir = i ? -1 : 1;
      for (let j = 0; j < 3; j += 1) {
        const pts = ring(
          c,
          R * (1 - j * 0.17),
          S.t * (0.45 + j * 0.25) * dir + j * 1.1 + open * 0.6,
          j * 0.95 + 0.35,
          S.t * (0.7 + j * 0.3),
          56
        );
        strokePts(pts, col, (0.75 - j * 0.12) * a * focus, 1.4, pc.z, 0.28);
      }
      if (open > 0.2) {
        const steps = 3;
        for (let s = 0; s < steps; s += 1) {
          const ang = S.t * 0.6 * dir + (s / steps) * TAU;
          const bp = project([c[0] + Math.cos(ang) * R * 1.25, c[1] + Math.sin(ang) * R * 0.35, c[2] + Math.sin(ang) * R * 1.25]);
          glow(bp.x, bp.y, 0.1 * bp.s, col, open * a * focus);
          dot(bp.x, bp.y, 0.025 * bp.s, C.ice, open * a * focus);
        }
      }
    });
  }

  /* The LC/MS ride is its own full-screen film; the machine sleeps underneath until it ends. */
  function enterRide(kind, trackName = "observe", back = null) {
    if (!window.WatersRide) return;
    hideIntro();
    if (S.finale) leaveFinale();
    S.ride = true;
    cancelAnimationFrame(S.raf);
    root.classList.add("is-ride");
    window.WatersRide.open({
      track: `${trackName}-${["ms", "bio", "dx", "mat"].includes(kind) ? kind : "lc"}`,
      onClose: () => {
        if (!S.ride) return;
        S.ride = false;
        root.classList.remove("is-ride");
        if (!S.open) return;
        if (back === "universe" && S.active === "technology" && uniOn()) S.uni.redive();
        else overview();
        S.last = 0;
        cancelAnimationFrame(S.raf);
        S.raf = requestAnimationFrame(frame);
      },
    });
  }

  /* Chapter 03 hub. The universe draws on this canvas so the rail and camera stay put;
     the chapter panel becomes its text version. Without the module the old panel remains. */
  const uniOn = () => !!S.uni && S.active === "technology" && !S.uniText && !S.finale;

  function makeUniverse() {
    if (S.uni || !window.WatersUniverse || !window.WatersSim) return;
    S.uni = window.WatersUniverse.create({
      ctx,
      C,
      rgba,
      glow,
      dot,
      lerp,
      clamp,
      ease,
      TAU,
      reduce,
      S,
      esc,
      root,
      cursor: (c) => (canvas.style.cursor = c),
      onJourney: (track, kind) => enterRide(kind, track, "universe"),
      onText: () => {
        S.uniText = true;
        renderPanel();
        setHint();
        requestAnimationFrame(() => els.panel.querySelector("h2")?.focus({ preventScroll: true }));
      },
    });
  }

  function leaveRide() {
    if (!S.ride) return;
    S.ride = false;
    root.classList.remove("is-ride");
    if (window.WatersRide && window.WatersRide.isOpen()) window.WatersRide.close();
  }

  function drawImpact(P, a, k) {
    const hub = [P[0], P[1] + 0.42 * k, P[2]];
    const vessels = [0, 1, 2, 3].map((i) => [P[0] + (-0.95 + i * 0.63) * k, P[1] - 0.45 * k, P[2] + (i % 2 ? -0.28 : 0.22) * k]);
    const hp = project(hub);
    ctx.globalCompositeOperation = "lighter";
    glow(hp.x, hp.y, 0.35 * hp.s, C.mint, 0.5 * a);
    const left = project([vessels[0][0], hub[1], hub[2]]);
    const right = project([vessels[3][0], hub[1], hub[2]]);
    ctx.lineCap = "round";
    ctx.strokeStyle = rgba(C.ice, 0.14 * a);
    ctx.lineWidth = Math.max(3, 0.08 * hp.s);
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.stroke();
    ctx.strokeStyle = rgba(C.mint, 0.5 * a);
    ctx.lineWidth = 1;
    ctx.stroke();
    vessels.forEach((v, i) => {
      const col = AREA_COLORS[i];
      const focus = S.area === -1 || S.area === i ? 1 : 0.3;
      const joint = project([v[0], hub[1], hub[2]]);
      const neck = project([v[0], v[1] + 0.28 * k, v[2]]);
      const body = project(v);
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = rgba(col, 0.55 * a * focus);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(joint.x, joint.y);
      ctx.lineTo(neck.x, neck.y);
      ctx.stroke();
      const u = (S.t * 0.5 + i * 0.25) % 1;
      glow(lerp(joint.x, neck.x, u), lerp(joint.y, neck.y, u), 0.07 * body.s, col, 0.9 * a * focus);
      const R = 0.2 * k * body.s;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = rgba(C.ice, 0.1 * a * focus);
      ctx.fillRect(neck.x - R * 0.28, neck.y, R * 0.56, body.y - neck.y - R * 0.8);
      ctx.save();
      ctx.beginPath();
      ctx.arc(body.x, body.y, R, 0, TAU);
      ctx.clip();
      ctx.fillStyle = rgba(C.ice, 0.06 * a * focus);
      ctx.fillRect(body.x - R, body.y - R, R * 2, R * 2);
      const level = body.y - R * 0.05;
      ctx.globalCompositeOperation = "lighter";
      const fg = ctx.createLinearGradient(0, level - R * 0.2, 0, body.y + R);
      fg.addColorStop(0, rgba(col, 0.9 * a * focus));
      fg.addColorStop(1, rgba(col, 0.35 * a * focus));
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(body.x - R, body.y + R);
      for (let x = -R; x <= R; x += R / 8) {
        ctx.lineTo(body.x + x, level + Math.sin(x / R * 5 + S.t * 2.4 + i) * R * 0.06);
      }
      ctx.lineTo(body.x + R, body.y + R);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = rgba(C.ice, 0.4 * a * focus);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(body.x, body.y, R, 0, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = "lighter";
      glow(body.x, body.y, R * (S.area === i ? 3.2 : 2), col, 0.25 * a * focus);
    });
  }

  function drawGlobe(P, a, k, o = {}) {
    const open = S.fx.world.open;
    const R = (0.58 + open * 1.0) * k;
    if (S.globeTarget !== null) {
      let d = S.globeTarget - S.globeSpin;
      d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
      S.globeSpin += d * 0.06;
    } else {
      S.globeSpin += reduce ? 0 : 0.0016;
    }
    const spin = S.globeSpin;
    const sph = (lat, lon) => [
      P[0] + R * Math.cos(lat) * Math.cos(lon + spin),
      P[1] + R * Math.sin(lat),
      P[2] + R * Math.cos(lat) * Math.sin(lon + spin),
    ];
    const pc = project(P);
    ctx.globalCompositeOperation = "lighter";
    const gridCol = o.calm ? C.ice : C.blue;
    if (!o.calm) glow(pc.x, pc.y, R * pc.s * 1.35, C.blue, 0.2 * a);
    for (let lat = -60; lat <= 60; lat += 30) {
      const pts = [];
      for (let i = 0; i <= 64; i += 1) pts.push(project(sph(lat * DEG, (i / 64) * TAU)));
      strokePts(pts, gridCol, (o.calm ? 0.14 : 0.32) * a, 0.9, pc.z, 0.12);
    }
    for (let m = 0; m < 12; m += 1) {
      const pts = [];
      for (let i = 0; i <= 48; i += 1) pts.push(project(sph(-90 * DEG + (i / 48) * Math.PI, (m / 12) * TAU)));
      strokePts(pts, gridCol, (o.calm ? 0.1 : 0.22) * a, 0.8, pc.z, 0.1);
    }
    if (o.dots !== false) for (const d of GLOBE_DOTS) {
      const p = project(add(P, [
        R * (d[0] * Math.cos(spin) - d[2] * Math.sin(spin)),
        R * d[1],
        R * (d[0] * Math.sin(spin) + d[2] * Math.cos(spin)),
      ]));
      if (p.z < pc.z - 0.1) continue;
      dot(p.x, p.y, 0.012 * p.s, C.ice, 0.35 * a);
    }
    strokePts(ring(P, R * (o.calm ? 1.28 : 1.14), 1.2, 0.35, S.t * 0.2, 80), C.cyan, 0.3 * a, 1, pc.z, 0.15);
    if (o.sites === false) return R;

    const sites = S.data?.components.find((c) => c.id === "world")?.sites || [];
    const hub = sites.find((s) => s.hq);
    S.proj.sites = {};
    const sitePts = {};
    sites.forEach((s) => {
      const p3 = sph(s.lat * DEG, -s.lon * DEG);
      const p = project(p3);
      sitePts[s.id] = p3;
      const front = p.z >= pc.z - 0.05;
      S.proj.sites[s.id] = { x: p.x, y: p.y, front };
      const col = s.hq ? C.amber : C.cyan;
      const sel = S.site === s.id;
      const pulse = 0.6 + 0.4 * Math.sin(S.t * 3 + s.lat);
      glow(p.x, p.y, (sel ? 0.3 : 0.18) * p.s * (0.8 + pulse * 0.4), col, (front ? 0.9 : 0.2) * a);
      dot(p.x, p.y, 0.03 * p.s, C.ice, (front ? 1 : 0.3) * a);
    });
    if (open > 0.3 && hub) {
      sites
        .filter((s) => !s.hq)
        .forEach((s, i) => {
          const a3 = sitePts[hub.id];
          const b3 = sitePts[s.id];
          const mid = mix(a3, b3, 0.5);
          const lift = add(P, mix([0, 0, 0], [mid[0] - P[0], mid[1] - P[1], mid[2] - P[2]], 1.45));
          const pts = [];
          for (let j = 0; j <= 30; j += 1) pts.push(project(bez(a3, lift, b3, j / 30)));
          strokePts(pts, C.amber, 0.45 * a * open, 1.1, pc.z - 0.4, 0.2);
          const u = (S.t * 0.35 + i * 0.3) % 1;
          const q = project(bez(a3, lift, b3, u));
          glow(q.x, q.y, 0.08 * q.s, C.amber, 0.8 * a * open);
        });
    }
  }

  function drawPeople(P, a, k) {
    const open = S.fx.people.open;
    const R = (0.55 + open * 1.0) * k;
    const nodes = S.data?.components.find((c) => c.id === "people")?.nodes || [];
    const spin = Math.sin(S.t * 0.25) * lerp(0.9, 0.18, open);
    const pts3 = NODE_DIRS.map(([x, y, z]) => [
      P[0] + R * (x * Math.cos(spin) - z * Math.sin(spin)),
      P[1] + R * y,
      P[2] + R * (x * Math.sin(spin) + z * Math.cos(spin)),
    ]);
    const pts = pts3.map(project);
    const pc = project(P);
    ctx.globalCompositeOperation = "lighter";
    glow(pc.x, pc.y, R * pc.s * 1.2, C.violet, 0.14 * a);
    NODE_EDGES.forEach(([i, j], e) => {
      const hot = nodes[i]?.id === S.node || nodes[j]?.id === S.node;
      ctx.strokeStyle = rgba(hot ? C.cyan : C.ice, (hot ? 0.6 : 0.2) * a);
      ctx.lineWidth = hot ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[j].x, pts[j].y);
      ctx.stroke();
      const u = (S.t * 0.4 + e * 0.17) % 1;
      glow(lerp(pts[i].x, pts[j].x, u), lerp(pts[i].y, pts[j].y, u), 0.05 * pc.s, C.cyan, 0.6 * a);
    });
    pts.forEach((p, i) => {
      ctx.strokeStyle = rgba(C.ice, 0.08 * a);
      ctx.beginPath();
      ctx.moveTo(pc.x, pc.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    glassSphere(pc.x, pc.y, 0.1 * pc.s * k, C.violet, a);
    S.proj.nodes = {};
    pts.forEach((p, i) => {
      const n = nodes[i];
      if (!n) return;
      S.proj.nodes[n.id] = { x: p.x, y: p.y, front: true };
      const col = S.node === n.id ? C.cyan : C.ice;
      const size = 0.065 * p.s * (S.node === n.id ? 1.3 : 1);
      glow(p.x, p.y, size * 3.5, col, 0.55 * a);
      dot(p.x, p.y, size * 0.55, col, a);
    });
  }

  function youPath() {
    const P = posOf("you");
    const ctrl = [P[0] + 1.2, (P[1] + 0) / 2 - 0.2, P[2] * 0.4 + 0.6];
    return (u) => bez(P, ctrl, [0, 0, 0], u);
  }

  function drawYou(P, a) {
    const p = project(P);
    const isActive = S.active === "you";
    ctx.globalCompositeOperation = "lighter";
    const born = isActive ? ease((S.youT - 1.6) / 0.9) : 1;
    const size = (isActive ? 0.13 : 0.07) * p.s * (0.6 + 0.4 * born);
    const pulse = 0.75 + 0.25 * Math.sin(S.t * 2.2);
    glow(p.x, p.y, size * 5 * pulse, C.amber, 0.45 * a * born);
    dot(p.x, p.y, size * 0.55, C.ice, a * born);
    strokePts(ring(P, isActive ? 0.28 : 0.16, 1.3, 0.2, S.t * 0.9, 40), C.amber, 0.55 * a * born, 1, p.z, 0.3);

    if (!isActive) return;
    const chain = S.choice?.chain || [];
    const prog = ease(S.chainT / 2.6);
    if (prog <= 0) return;
    const path = youPath();
    const pts = [];
    const steps = 60;
    for (let i = 0; i <= Math.round(steps * prog); i += 1) pts.push(project(path(i / steps)));
    ctx.lineCap = "round";
    strokePts(pts, C.amber, 0.25, 6, undefined);
    strokePts(pts, C.amber, 0.9, 1.6, undefined);
    const head = pts[pts.length - 1];
    if (prog < 1) glow(head.x, head.y, 0.25 * head.s, C.amber, 0.9);
    const fs = Math.max(11, Math.round(S.h / 66));
    ctx.font = `600 ${fs}px 'IBM Plex Mono', monospace`;
    ctx.textBaseline = "middle";
    const n = chain.length;
    chain
      .slice()
      .reverse()
      .forEach((c, i) => {
        const u = i / (n - 1);
        if (prog < u - 0.001) return;
        const q = project(path(u));
        glow(q.x, q.y, 0.18 * q.s, i === 0 ? C.amber : C.cyan, 0.8);
        dot(q.x, q.y, 3, C.ice, 1);
        if (i === 0 || i === n - 1 || S.narrow) return;
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = rgba(C.ice, 0.85);
        ctx.fillText(c.name.toUpperCase(), q.x + fs * 1.3, q.y);
        ctx.fillStyle = rgba(C.amber, 0.7);
        ctx.fillText(c.level.toUpperCase(), q.x + fs * 1.3, q.y - fs * 1.3);
        ctx.globalCompositeOperation = "lighter";
      });
  }

  const DRAW = {
    science: (P, a, k) => drawColumn(P, a, k),
    technology: (P, a, k) => drawChambers(P, a, k),
    impact: (P, a, k) => drawImpact(P, a, k),
    world: (P, a, k) => drawGlobe(P, a, k),
    people: (P, a, k) => drawPeople(P, a, k),
    you: (P, a) => drawYou(P, a),
  };

  /* ---------- prologue: a short film that plays by itself, then hands over to chapter 01 ---------- */

  // Times are in seconds. Each beat is [fade in from, fully in, hold until, gone by].
  const FILM_END = 80;
  const OPEN_BEATS = {
    drink: [-1, 0, 17, 18.2],
    within: [19.2, 20.2, 24.6, 25.6],
    puzzle: [26, 27, 35, 36],
    analytical: [36.4, 37.2, 43.4, 44],
    bio: [44.4, 45.2, 51, 51.6],
    dx: [52, 52.8, 58.6, 59.2],
    mat: [59.6, 60.4, 66.2, 66.8],
    together: [67.2, 68, 70.8, 71.4],
    benefits: [71.6, 72.4, 75, 75.6],
    waters: [75.8, 76.8, 78.8, 79.6],
  };
  // The particles behind the words: each keyframe is a formation held over [a, b].
  // Camera: `zoom` and vertical offset `sy` (fraction of height).
  const KF = [
    { s: "rest", a: -1, b: 17.6, zoom: 1.6, sy: 0 },
    { s: "micro", a: 20, b: 25, zoom: 1.72, sy: -0.06 },
    { s: "rest", a: 26.6, b: 35.4, zoom: 1.6, sy: 0 },
    { s: "separation", a: 37.4, b: 43.6, zoom: 1.56, sy: 0.17 },
    { s: "bio", a: 45.4, b: 51.2, zoom: 1.56, sy: 0.17 },
    { s: "dx", a: 53, b: 58.8, zoom: 1.66, sy: 0.12 },
    { s: "mat", a: 60.6, b: 66.4, zoom: 1.66, sy: 0.12 },
    { s: "quad", a: 68.2, b: 75, zoom: 1.62, sy: -0.075 },
    { s: "core", a: 76.6, b: 100, zoom: 1.15, sy: -0.07 },
  ];
  const OBJ_MOL = [0, 2, 1, 3];
  const MOL_NAME = ["Drug-like molecule", "Carbohydrate chain", "Water cluster", "Crystal lattice"];
  const MOL_FROM = ["Inside a medicine", "Inside water", "Inside food", "Inside a material"];
  const COMP = ["cyan", "violet", "mint", "blue"];
  const DIVISIONS = ["Analytical Sciences", "Biosciences", "Advanced Diagnostics", "Materials Sciences"];

  const OPEN_DOTS = fib(720);
  const OPEN_N = OPEN_DOTS.length;
  const OPEN_PER_MOL = OPEN_N / 4;
  const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const win = (p, [a, b, c, d]) => (p <= a || p >= d ? 0 : p < b ? sm((p - a) / (b - a)) : p <= c ? 1 : 1 - sm((p - c) / (d - c)));
  const mixC = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
  const rotZ = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];

  const seeded = (() => {
    let s = 20240611;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  })();
  const OPEN_SEED = OPEN_DOTS.map(() => seeded());
  const gauss = () => Math.sqrt(-2 * Math.log(seeded() + 1e-9)) * Math.cos(TAU * seeded());
  const ballJitter = (r) => [(seeded() - 0.5) * 2 * r, (seeded() - 0.5) * 2 * r, (seeded() - 0.5) * 2 * r];

  function recenter(M) {
    const lo = [0, 1, 2].map((i) => Math.min(...M.atoms.map((a) => a.p[i])));
    const hi = [0, 1, 2].map((i) => Math.max(...M.atoms.map((a) => a.p[i])));
    M.atoms.forEach((a) => (a.p = a.p.map((v, i) => v - (lo[i] + hi[i]) / 2)));
    return M;
  }

  // Structural sketches only — never labelled as specific products.
  const MOLS = (() => {
    const ring = { atoms: [], bonds: [], hb: [] };
    for (let i = 0; i < 6; i += 1) {
      const a = Math.PI / 2 + (i / 6) * TAU;
      ring.atoms.push({ p: [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0], k: "cyan" });
      ring.bonds.push([i, (i + 1) % 6]);
    }
    ring.atoms.push(
      { p: [0, 0.5, 0], k: "violet" },
      { p: [0, -0.5, 0], k: "blue" },
      { p: [0.22, -0.64, 0], k: "cyan" },
      { p: [0.22, -0.88, 0], k: "violet" },
      { p: [0.44, -0.52, 0], k: "cyan" }
    );
    ring.bonds.push([0, 6], [3, 7], [7, 8], [8, 9], [8, 10]);
    ring.atoms.forEach((a) => (a.p = [-a.p[1], a.p[0], a.p[2]]));

    const chain = { atoms: [], bonds: [], hb: [] };
    for (let i = 0; i < 9; i += 1) {
      chain.atoms.push({ p: [-0.5 + i * 0.115, i % 2 ? 0.07 : -0.07, Math.sin(i * 0.9) * 0.05], k: "cyan" });
      if (i) chain.bonds.push([i - 1, i]);
    }
    chain.atoms.push({ p: [0.5, 0.2, 0], k: "violet" }, { p: [0.55, -0.16, 0], k: "violet" });
    chain.bonds.push([8, 9], [8, 10]);

    const water = { atoms: [], bonds: [], hb: [] };
    const wc = [90, 210, 330].map((deg) => [Math.cos(deg * DEG) * 0.3, Math.sin(deg * DEG) * 0.3, (deg - 210) / 1200]);
    wc.forEach((o, i) => {
      const n = wc[(i + 1) % 3];
      const th = Math.atan2(n[1] - o[1], n[0] - o[0]);
      const base = water.atoms.length;
      water.atoms.push({ p: o, k: "violet" });
      [th, th + 104.5 * DEG].forEach((h) => water.atoms.push({ p: [o[0] + Math.cos(h) * 0.15, o[1] + Math.sin(h) * 0.15, o[2]], k: "ice" }));
      water.bonds.push([base, base + 1], [base, base + 2]);
      water.hb.push([base + 1, ((i + 1) % 3) * 3]);
    });

    const lattice = { atoms: [], bonds: [], hb: [], tilt: 0.55 };
    const at = (x, y, z) => (x * 3 + y) * 3 + z;
    for (let x = 0; x < 3; x += 1)
      for (let y = 0; y < 3; y += 1)
        for (let z = 0; z < 3; z += 1) {
          lattice.atoms.push({ p: [(x - 1) * 0.19, (y - 1) * 0.19, (z - 1) * 0.19], k: (x + y + z) % 2 ? "violet" : "blue" });
          if (x) lattice.bonds.push([at(x - 1, y, z), at(x, y, z)]);
          if (y) lattice.bonds.push([at(x, y - 1, z), at(x, y, z)]);
          if (z) lattice.bonds.push([at(x, y, z - 1), at(x, y, z)]);
        }
    return [ring, chain, water, lattice].map(recenter);
  })();

  // Small, generic analyte sketches for the separation scene — illustrative, never named.
  const ANA = (() => {
    const hex = (cx, cy) => Array.from({ length: 6 }, (_, i) => [cx + Math.cos(Math.PI / 6 + (i * TAU) / 6) * 0.24, cy + Math.sin(Math.PI / 6 + (i * TAU) / 6) * 0.24, 0]);
    const cyc = (o) => Array.from({ length: 6 }, (_, i) => [o + i, o + ((i + 1) % 6)]);
    const mk = (atoms, bonds) => recenter({ atoms: atoms.map(([p, k]) => ({ p, k })), bonds, hb: [] });
    const phenol = mk([...hex(0, 0).map((p) => [p, "cyan"]), [[0, 0.5, 0], "violet"]], [...cyc(0), [1, 6]]);
    const chainAtoms = Array.from({ length: 6 }, (_, i) => [[-0.36 + i * 0.13, i % 2 ? 0.07 : -0.07, 0], "cyan"]);
    const chain = mk([...chainAtoms, [[0.46, 0.2, 0], "violet"]], [...Array.from({ length: 5 }, (_, i) => [i, i + 1]), [5, 6]]);
    const fused = mk([...hex(-0.208, 0), ...hex(0.208, 0)].map((p) => [p, "cyan"]), [...cyc(0), ...cyc(6)]);
    return [phenol, chain, MOLS[0], fused];
  })();

  function allocParts(M) {
    const items = [
      ...M.atoms.map((a) => ({ w: a.k === "ice" ? 0.55 : 1, a })),
      ...M.bonds.map(([i, j]) => {
        const A = M.atoms[i].p;
        const B = M.atoms[j].p;
        return { w: Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) * 2.4, b: [A, B, M.atoms[i].k] };
      }),
    ];
    const total = items.reduce((s, it) => s + it.w, 0);
    const parts = [];
    for (let j = 0; j < OPEN_PER_MOL; j += 1) {
      let u = ((j + 0.5) / OPEN_PER_MOL) * total;
      const it = items.find((x) => (u -= x.w) <= 0) || items[items.length - 1];
      if (it.a) parts.push({ local: add(it.a.p, ballJitter(0.04)), col: it.a.k, atom: true });
      else parts.push({ local: add(mix(it.b[0], it.b[1], seeded()), ballJitter(0.012)), col: it.b[2] === "ice" ? "ice" : "blue", atom: false });
    }
    return parts.sort((p, q) => q.local[1] - p.local[1]);
  }
  const MOL_PARTS = MOLS.map(allocParts);
  const ANA_PARTS = ANA.map(allocParts);

  // Liquid chromatography in miniature: components move at different speeds, broaden, and elute in turn.
  const SEP = { X0: -2.05, XD: 1.05, Y0: 0.72, T0: -2.05, T1: 2.05, YT: -0.55, speed: [1, 0.74, 0.55, 0.42] };
  const SEP_K = 1 / (0.86 * SEP.speed[3]);
  const SEP_PEAK = SEP.speed.map((v) => {
    const t = 1 / (SEP_K * v);
    const sig = 0.05 + 0.12 * t;
    return { t, x: lerp(SEP.T0, SEP.T1, t), sig, h: 0.075 / sig };
  });
  const SEP_JIT = OPEN_DOTS.map(() => [gauss(), seeded() - 0.5]);

  // Biosciences, flow cytometry: cells pass a laser in single file and each measurement lands on a dot plot.
  const FLOW = { X0: -2.05, XL: 0.2, X1: 1.75, Y0: 0.72, R: 0.13, V: 4, PX0: -1.45, PX1: 1.45, PY0: -0.62, PY1: 0.26 };
  const FLOW_CELLS = 18;
  const FLOW_M = 16;
  const FLOW_POPC = ["cyan", "violet", "mint"];
  const FLOW_POP = [
    { u: 0.2, v: 0.24, su: 0.06, sv: 0.075, name: "Cell type A" },
    { u: 0.72, v: 0.28, su: 0.075, sv: 0.065, name: "Cell type B" },
    { u: 0.58, v: 0.76, su: 0.065, sv: 0.06, name: "Cell type C" },
  ];
  const flowCellT = (c) => 0.05 + (0.8 * c) / (FLOW_CELLS - 1);
  const flowCellX = (c, T) => FLOW.XL + (T - flowCellT(c)) * FLOW.V;
  const FLOW_EVT = OPEN_DOTS.map((_, i) => {
    const pop = i % 3;
    const P = FLOW_POP[pop];
    return { pop, u: clamp(P.u + gauss() * P.su, 0.03, 0.97), v: clamp(P.v + gauss() * P.sv, 0.04, 0.96), t: 0.08 + seeded() * 0.76 };
  });

  // Advanced Diagnostics, microbiology: bacteria multiply in a culture bottle until the growth signal crosses a threshold.
  const CULT = { BX: -1.4, BY: -0.08, LIQ: 0.16, GX0: -0.4, GX1: 2.0, GY0: -0.55, GY1: 0.42, thr: 0.3, n: 120 };
  const cultL = (t) => 1 / (1 + Math.exp(-(t - 0.46) * 11));
  const cultGrow = (t) => (cultL(clamp(t, 0, 1)) - cultL(0)) / (cultL(1) - cultL(0));
  const CULT_POS = (() => {
    let lo = 0;
    let hi = 1;
    for (let n = 0; n < 30; n += 1) {
      const m = (lo + hi) / 2;
      if (cultGrow(m) < CULT.thr) lo = m;
      else hi = m;
    }
    return lo;
  })();
  const CULT_BUG = Array.from({ length: CULT.n }, () => ({
    x: (seeded() - 0.5) * 0.56,
    y: lerp(-0.44, CULT.LIQ - 0.05, seeded()),
    ang: seeded() * Math.PI,
    ph: seeded() * TAU,
  }));

  // Materials Sciences, thermal analysis: a crystalline sample is heated until it softens, then melts.
  const THERM = { SX: -1.4, PAN: -0.3, GX0: -0.4, GX1: 2.0, GY0: -0.55, GY1: 0.42, tg: 0.3, tm: 0.64 };
  const thermFlow = (t) => 0.06 + 0.05 * t + 0.1 * sm((t - THERM.tg + 0.03) / 0.06) + 0.62 * Math.exp(-((t - THERM.tm) ** 2) / (2 * 0.032 * 0.032));
  const THERM_LAT = OPEN_DOTS.map((_, i) => {
    const a = i % 12;
    const b = Math.floor(i / 12) % 6;
    const c = Math.floor(i / 72);
    return { p: [(a - 5.5) * 0.068, (b - 2.5) * 0.068, (c - 4.5) * 0.068], odd: (a + b + c) % 2 };
  });
  const THERM_LIQ = OPEN_DOTS.map(() => {
    const r = Math.sqrt(seeded()) * 0.56;
    const th = seeded() * TAU;
    return [Math.cos(th) * r, 0.03 + (1 - r / 0.56) * 0.12 * seeded(), Math.sin(th) * r * 0.45];
  });

  function quadLocal(g, j, i) {
    if (g === 0) return MOL_PARTS[0][j].local.map((v) => v * 0.42);
    if (g === 3) return MOL_PARTS[3][j].local.map((v) => v * 0.45);
    if (g === 1) {
      if (j < 140) {
        const a = (j / 140) * TAU;
        return [Math.cos(a) * 0.26, Math.sin(a) * 0.26, OPEN_DOTS[i][2] * 0.03];
      }
      return OPEN_DOTS[i].map((v) => v * 0.08);
    }
    const x = lerp(-0.25, 0.25, (j % 45) / 44);
    const a = Math.floor(j / 45) * (TAU / 4) + x * 4;
    const r = 0.075 * Math.sqrt(Math.max(0, 1 - (x / 0.27) ** 8));
    return [x, Math.cos(a) * r, Math.sin(a) * r];
  }

  const OP = { p: 0, age: 0, after: 0, quietUntil: 0, shock: false, ripples: [], flash: [-9, -9, -9, -9], st: { A: 0, B: 0, e: 0 } };
  const opEls = {
    box: $(".wm-open"),
    lines: [...root.querySelectorAll(".wm-open [data-beat]")],
  };

  function splitWords(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((c) => {
        if (c.nodeType === 1) return walk(c);
        if (c.nodeType !== 3) return;
        const frag = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach((t) => {
          if (!t) return;
          if (/^\s+$/.test(t)) return frag.append(t);
          const w = document.createElement("span");
          w.className = "w";
          w.style.setProperty("--i", i++);
          w.textContent = t;
          frag.append(w);
        });
        c.replaceWith(frag);
      });
    };
    walk(el);
    el.style.setProperty("--n", i);
  }
  opEls.lines.forEach((el) => splitWords(el.classList.contains("wm-open-scene") ? el.querySelector(".wm-scene-h") : el));

  // The drink scene: a person drinks, the H2O follows the water into the body, the camera follows
  // the molecules, and they fan out into the four everyday places Waters' science reaches.
  const DRINK = (() => {
    const scene = $(".wm-drink");
    if (!scene) return null;
    const stage = $(".wm-dk-stage", scene);
    const cv = $(".wm-dk-mol", scene);
    const ctx = cv.getContext("2d");
    const icons = [...scene.querySelectorAll(".wm-dk-row svg")];
    let seedN = 11;
    const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
    const mols = Array.from({ length: 44 }, (_, i) => ({
      u: rnd(), g: i % 4, rot: rnd() * TAU, spin: (rnd() - 0.5) * 1.6, ph: rnd() * TAU, cx: (rnd() - 0.5) * 2, cy: (rnd() - 0.5) * 2, w: 0.35 + rnd() * 0.5,
    }));
    const ease = (x) => x * x * (3 - 2 * x);
    const lerp = (a, b, t) => a + (b - a) * t;
    let S0 = 0;
    let raf = 0;
    let dpr = 1;
    function molecule(x, y, rot, sc, a) {
      ctx.globalAlpha = a;
      const o = 4.4 * sc;
      for (const d of [-0.92, 0.92]) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(rot + d) * o * 1.35, y + Math.sin(rot + d) * o * 1.35, o * 0.56, 0, TAU);
        ctx.fillStyle = "#eaf4ff";
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, o, 0, TAU);
      ctx.fillStyle = "#60d6ff";
      ctx.shadowColor = "#60d6ff";
      ctx.shadowBlur = 10 * sc;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    function draw(now) {
      const s = S0;
      const t = reduce ? 0 : now / 1000;
      window.watersDrink3D?.set(s, now);
      const box = cv.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (Math.round(box.width * dpr) !== cv.width || Math.round(box.height * dpr) !== cv.height) {
        cv.width = Math.round(box.width * dpr);
        cv.height = Math.round(box.height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, box.width, box.height);
      const fan = clamp((s - 0.58) / 0.12, 0, 1);
      const show = clamp((s - 0.47) / 0.04, 0, 1);
      if (show <= 0 || fan >= 1) return;
      const sb = stage.getBoundingClientRect();
      const c3 = window.watersDrink3D?.core();
      const origin = c3 ? [c3[0] + sb.left - box.left, c3[1] + sb.top - box.top] : [box.width * 0.7, box.height * 0.55];
      const targets = icons.map((ic) => {
        const r = ic.getBoundingClientRect();
        return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
      });
      mols.forEach((q) => {
        const f = ease(clamp(fan * 1.5 - q.u * 0.5, 0, 1));
        const start = [origin[0] + q.cx * 70 + Math.cos(t * q.w + q.ph) * 6, origin[1] + q.cy * 90 + Math.sin(t * q.w + q.ph) * 6];
        const [tx, ty] = targets[q.g];
        const a = 1 - ease(clamp((f - 0.7) / 0.3, 0, 1));
        if (a <= 0.01) return;
        const pt = [lerp(start[0], tx, f), lerp(start[1], ty, f) - Math.sin(f * Math.PI) * 40];
        molecule(pt[0], pt[1], q.rot + t * q.spin, lerp(1.3, 0.8, f), a * show);
      });
      ctx.globalAlpha = 1;
    }
    function loop(now) {
      raf = 0;
      if (!(scene._k > 0)) return;
      draw(now);
      if (!reduce) raf = requestAnimationFrame(loop);
    }
    // Fetched while the front page is up, so she is ready when the film starts.
    window.addEventListener("load", () => window.watersDrink3D?.mount(stage));
    return (s) => {
      S0 = s;
      if (reduce) draw(performance.now());
      else if (!raf) raf = requestAnimationFrame(loop);
    };
  })();

  // One pile that sorts itself into four colour groups.
  const JIGSAW = (() => {
    const svg = $(".wm-sep-svg");
    if (!svg) return null;
    const cols = ["#60d6ff", "#b993ff", "#6fe8c4", "#ffc983"];
    const path = "M0 0H14C14-6 26-6 26 0H40V14C46 14 46 26 40 26V40H26C26 34 14 34 14 40H0V26C6 26 6 14 0 14Z";
    let seedN = 7;
    const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
    const pieces = [];
    for (let g = 0; g < 4; g += 1) {
      for (let n = 0; n < 12; n += 1) {
        const ang = rnd() * TAU;
        const rad = Math.sqrt(rnd()) * 150;
        const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
        el.setAttribute("d", path);
        el.setAttribute("fill", cols[g]);
        el.setAttribute("fill-opacity", "0.85");
        el.setAttribute("stroke", "rgba(2,4,11,0.7)");
        el.setAttribute("stroke-width", "1.5");
        svg.append(el);
        pieces.push({
          el,
          a: [500 + Math.cos(ang) * rad * 1.5 - 20, 200 + Math.sin(ang) * rad * 0.7 - 20, rnd() * 360],
          b: [125 + g * 250 + ((n % 4) - 1.5) * 50 - 20, 200 + (Math.floor(n / 4) - 1) * 52 - 20, 0],
          d: rnd() * 0.35,
        });
      }
    }
    pieces.sort(() => rnd() - 0.5).forEach((q) => svg.append(q.el));
    let last = -1;
    return (k) => {
      if (Math.abs(k - last) < 0.002) return;
      last = k;
      pieces.forEach((q) => {
        const e = sm(clamp((k - q.d) / 0.65, 0, 1));
        const x = lerp(q.a[0], q.b[0], e);
        const y = lerp(q.a[1], q.b[1], e);
        const r = lerp(q.a[2], q.b[2], e);
        q.el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(1)} 20 20)`);
      });
    };
  })();

  function openLayout() {
    if (S.narrow) return { lp: [-0.74, 0.74, -0.74, 0.74].map((x, i) => [x, i < 2 ? 0.78 : -0.7, 0]), ms: 0.82, sx: 0.98 };
    // Four molecules sit as a centered band; narrower aspect ratios shrink the row so it never clips.
    const fit = clamp(S.w / S.h / 1.7, 0.72, 1);
    return { lp: [-2.25, -0.75, 0.75, 2.25].map((x) => [x * fit, 0.3, 0]), ms: 1.22 * fit, sx: 1.12 * fit };
  }

  function stageAt(p) {
    for (let k = 0; k < KF.length; k += 1) {
      if (p > KF[k].b) continue;
      if (k === 0 || p >= KF[k].a) return { A: k, B: k, e: 0 };
      return { A: k - 1, B: k, e: sm((p - KF[k - 1].b) / (KF[k].a - KF[k - 1].b)) };
    }
    return { A: KF.length - 1, B: KF.length - 1, e: 0 };
  }
  const weightOf = (name) => {
    const { A, B, e } = OP.st;
    return (KF[A].s === name ? 1 - e : 0) + (B !== A && KF[B].s === name ? e : 0);
  };

  // How far a division's diagram has run. It finishes early enough for the result to be read.
  const localT = (k) => clamp((OP.p - KF[k].a) / (KF[k].b - KF[k].a - 0.9), 0, 1);
  const sceneT = (name) => localT(KF.findIndex((K) => K.s === name));

  function molLocal(M, local, g, k) {
    let [x, y, z] = local;
    if (M.tilt) {
      const c = Math.cos(M.tilt);
      const s = Math.sin(M.tilt);
      [y, z] = [y * c - z * s, y * s + z * c];
    }
    const a = (reduce ? 0 : S.t * 0.22 * (g % 2 ? -1 : 1)) + g * 0.9;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [(x * c - z * s) * k, y * k, (x * s + z * c) * k];
  }

  function sepBand(g, T) {
    const len = SEP.XD - SEP.X0;
    const d = T * SEP_K * SEP.speed[g] * len;
    return { cx: SEP.X0 + d, bw: 0.03 + 0.08 * Math.min(1, d / len), past: d - len, len };
  }
  const sepTop = (g) => [SEP_PEAK[g].x, SEP.YT + SEP_PEAK[g].h + 0.2, 0];

  function formAt(k, i, L) {
    const seed = OPEN_SEED[i];
    const s = KF[k].s;
    const g = i % 4;
    const j = (i - g) / 4;
    const live = reduce ? 0 : 1;
    const t = reduce ? 0 : S.t;
    if (s === "micro") {
      const part = MOL_PARTS[OBJ_MOL[g]][j];
      return {
        w: add(L.lp[g], molLocal(MOLS[OBJ_MOL[g]], part.local, g, L.ms)),
        col: mixC(C[COMP[g]], C[part.col], 0.35),
        size: part.atom ? 0.015 : 0.0095,
        a: 1,
      };
    }
    if (s === "separation") {
      const T = localT(k);
      const B = sepBand(g, T);
      const [bx, by] = SEP_JIT[i];
      if (B.past <= 0) return { w: [(B.cx + bx * B.bw) * L.sx, SEP.Y0 + by * 0.2, 0], col: C[COMP[g]], size: 0.011, a: 1 };
      const u = ease(clamp(B.past / (B.len * 0.35), 0, 1));
      const top = sepTop(g);
      const mol = molLocal(ANA[g], ANA_PARTS[g][j].local, g, 0.34);
      const end = [(top[0] + mol[0]) * L.sx, top[1] + mol[1], mol[2]];
      return { w: bez([SEP.XD * L.sx + 0.12, SEP.Y0, 0], [end[0], SEP.Y0, 0], end, u), col: C[COMP[g]], size: 0.011, a: 1 };
    }
    if (s === "bio") {
      const T = localT(k);
      if (i < FLOW_CELLS * FLOW_M) {
        const c = i % FLOW_CELLS;
        const m = (i - c) / FLOW_CELLS;
        const x = flowCellX(c, T);
        const pop = c % 3;
        const ang = (m / 12) * TAU + t * 0.6 + c;
        const rr = m < 12 ? 0.068 : 0.022 + 0.012 * seed;
        const ax = m < 12 ? ang : seed * TAU * 5 + t;
        const vis = sm((x - FLOW.X0 - 0.05) / 0.2) * (1 - sm((x - FLOW.X1 + 0.25) / 0.2));
        const read = x > FLOW.XL ? 1 : 0;
        return {
          w: [x * L.sx + Math.cos(ax) * rr, FLOW.Y0 + Math.sin(ax) * rr * 0.9, 0],
          col: read ? C[FLOW_POPC[pop]] : mixC(C.ice, C[FLOW_POPC[pop]], 0.2),
          size: m < 12 ? 0.011 : 0.013,
          a: vis * (read ? 1.25 : 0.8),
        };
      }
      const ev = FLOW_EVT[i];
      const u = ease(clamp((T - ev.t) / 0.07, 0, 1));
      const from = [FLOW.XL * L.sx, FLOW.Y0 - FLOW.R, 0];
      const to = [lerp(FLOW.PX0, FLOW.PX1, ev.u) * L.sx, lerp(FLOW.PY0, FLOW.PY1, ev.v), 0];
      return { w: bez(from, [lerp(from[0], to[0], 0.2), to[1] + 0.25, 0], to, u), col: C[FLOW_POPC[ev.pop]], size: 0.0105, a: T > ev.t ? sm(u * 3) : 0 };
    }
    if (s === "dx") {
      const T = localT(k);
      const b = i % CULT.n;
      const m = (i - b) / CULT.n;
      const count = 3 + (CULT.n - 3) * cultGrow(T);
      const vis = clamp(count - b, 0, 1);
      const B = CULT_BUG[b];
      const P0 = CULT_BUG[b >> 1];
      const grown = ease(clamp((count - b) / 5, 0, 1));
      const bx = lerp(P0.x, B.x, grown) + Math.sin(t * 0.3 + B.ph) * 0.02;
      const by = lerp(P0.y, B.y, grown) + Math.cos(t * 0.25 + B.ph) * 0.015;
      const ang = B.ang + Math.sin(t * 0.2 + B.ph) * 0.3;
      const off = (m / 5 - 0.5) * 0.07;
      return {
        w: [CULT.BX * L.sx + bx + Math.cos(ang) * off, CULT.BY + by + Math.sin(ang) * off, (seed - 0.5) * 0.1],
        col: seed < 0.2 ? mixC(C.mint, C.cyan, 0.6) : C.mint,
        size: 0.0125,
        a: vis * (0.9 + 0.3 * Math.sin(t * 2 + B.ph)),
      };
    }
    if (s === "mat") {
      const T = localT(k);
      const lat = THERM_LAT[i];
      const amp = (0.003 + 0.02 * T) * live;
      const jit = [Math.sin(t * 9 + seed * 90) * amp, Math.cos(t * 8 + seed * 70) * amp, Math.sin(t * 7 + seed * 50) * amp];
      const melt = sm((T - THERM.tm + 0.06 - seed * 0.1) / 0.1);
      const solid = add(rotX(rotY(lat.p, 0.62 + t * 0.05), 0.38), [0, 0.25, 0]);
      const lq = THERM_LIQ[i];
      const liquid = [lq[0] + Math.sin(t * 0.5 + seed * 20) * 0.03, lq[1], lq[2] + Math.cos(t * 0.4 + seed * 30) * 0.02];
      const q = mix(solid, liquid, melt);
      return {
        w: [THERM.SX * L.sx + q[0] + jit[0], THERM.PAN + q[1] + jit[1], q[2] + jit[2]],
        col: mixC(lat.odd ? C.violet : C.blue, C.ice, 0.15 + 0.25 * T),
        size: 0.0115,
        a: 1,
      };
    }
    if (s === "quad") {
      const c = add(L.lp[g], [0, Math.sin(t * 0.6 + g * 1.4) * 0.03, 0]);
      const ql = quadLocal(g, j, i);
      const q = g === 1 ? rotZ(rotX(ql, 0.35), t * 0.4) : g === 2 ? rotZ(rotX(ql, t * 1.2), 0.5) : rotY(ql, t * 0.4 + g);
      return { w: add(c, q.map((v) => v * 1.65)), col: C[COMP[g]], size: 0.012, a: 1 };
    }
    const d = OPEN_DOTS[i];
    if (s === "rest") {
      const sp = 3.4 + seed * 1.6;
      const dr = t * 0.03 + seed * TAU;
      return { w: [d[0] * sp + Math.sin(dr) * 0.05, d[1] * sp * 0.6, d[2] * sp], col: C.ice, size: 0.008, a: 0.16 };
    }
    return { w: [d[0] * 0.14, d[1] * 0.14, d[2] * 0.14], col: C.cyan, size: 0.01, a: 1 };
  }

  function startOpening() {
    S.opening = true;
    resize();
    Object.assign(OP, { p: 0, age: 0, after: 0, shock: false, ripples: [], flash: [-9, -9, -9, -9], st: stageAt(0) });
    applyPalette(false);
    root.classList.remove("is-brand");
    root.classList.add("is-opening");
    els.intro.classList.add("is-gone");
    S.zoom = 1.4;
    S.shift = 0;
    S.cam = [0, 0, 0];
    S.hud = 0.3;
    opEls.lines.forEach((el) => (el._k = -1));
    root.focus({ preventScroll: true });
  }

  // `land` is the natural end of the film: the camera hands over to chapter 01 instead of the landing card.
  function endOpening(land = false) {
    if (!S.opening) return;
    S.opening = false;
    resize();
    OP.after = land ? 1 : 0.4;
    root.classList.remove("is-opening");
    setBrandTheme(S.brand);
    S.assemble = land ? 0.55 : 0;
    S.intro = true;
    S.wheelAcc = 0;
    OP.quietUntil = performance.now() + (land ? 900 : 2200);
    S.touchY = null;
    setHint();
    if (land) return goStep(0);
    setTimeout(() => {
      if (!S.open || S.opening || !S.intro) return;
      els.intro.classList.remove("is-gone");
      $(".wm-begin").focus({ preventScroll: true });
    }, 650);
  }

  function tickOpening(dt) {
    OP.age += dt;
    OP.ripples.forEach((r) => (r.t += dt));
    OP.ripples = OP.ripples.filter((r) => r.t < 1.8);
    // Hold the first frame until the character has loaded, but never leave a visitor waiting for her.
    const loading = !window.watersDrink3D || window.watersDrink3D.loading;
    if (loading && OP.p === 0 && OP.age < 6) return;
    OP.p += dt;
    OP.st = stageAt(OP.p);
    if (OP.p >= FILM_END) endOpening(true);
  }

  function kfCamera(K) {
    if (S.narrow) return { zoom: K.s === "core" ? 0.78 : K.zoom * 1.85, sy: -0.04 };
    if (K.s !== "core") return K;
    // Ease to chapter 01's framing as the film ends.
    const out = sm((OP.p - FILM_END + 1.4) / 1.4);
    return { zoom: lerp(K.zoom, 1, out), sy: lerp(K.sy, 0, out) };
  }

  function openingCamera() {
    const { A, B, e } = OP.st;
    const fly = reduce ? 1 : ease(OP.age / 3.2);
    const a = kfCamera(KF[A]);
    const b = kfCamera(KF[B]);
    return { cam: [0, 0, 0], zoom: lerp(a.zoom, b.zoom, e) * lerp(0.82, 1, fly), shift: 0, shiftY: S.h * lerp(a.sy, b.sy, e) };
  }

  function canvasLabel(text, x, y, a, opts = {}) {
    if (a <= 0.01) return;
    ctx.globalCompositeOperation = "source-over";
    const size = opts.size;
    ctx.font = opts.sans ? `${opts.weight || 500} ${size}px 'Instrument Sans', system-ui, sans-serif` : `${opts.weight || 500} ${size}px 'IBM Plex Mono', monospace`;
    ctx.textAlign = opts.align || "center";
    ctx.textBaseline = "middle";
    const track = opts.track != null ? opts.track : opts.sans ? "-0.2px" : opts.upper === false ? "0.5px" : "2.2px";
    if ("letterSpacing" in ctx) ctx.letterSpacing = track;
    ctx.fillStyle = rgba(opts.col || C.ice, a);
    const out = opts.upper === false || opts.sans ? text : text.toUpperCase();
    ctx.fillText(out, x, y);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    ctx.textAlign = "start";
    ctx.globalCompositeOperation = "lighter";
  }

  function drawBonds(M, at, g, k, a, colKey) {
    if (a <= 0.01) return;
    const pts = M.atoms.map((atom) => project(add(at, molLocal(M, atom.p, g, k))));
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(C[colKey], 0.38 * a);
    ctx.beginPath();
    M.bonds.forEach(([i, j]) => {
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[j].x, pts[j].y);
    });
    ctx.stroke();
    if (M.hb.length) {
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = rgba(C.violet, 0.5 * a);
      ctx.beginPath();
      M.hb.forEach(([i, j]) => {
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    M.atoms.forEach((atom, i) => glow(pts[i].x, pts[i].y, 0.08 * pts[i].s * k, C[atom.k], 0.26 * a));
  }

  // Axes shared by the division diagrams: y label at the top of the axis, x label under its end.
  function plotAxes(p0, p1, top, yl, xl, a, annot) {
    ctx.strokeStyle = rgba(C.ice, 0.32 * a);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(p0.x, top.y);
    ctx.lineTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    canvasLabel(xl, p1.x, p1.y + annot * 1.1, 0.75 * a, { sans: true, size: annot - 1, align: "end" });
    canvasLabel(yl, p0.x + 10, top.y, 0.75 * a, { sans: true, size: annot - 1, align: "start" });
  }

  function leader(text, x, yText, yTo, a, annot, col = C.ice) {
    canvasLabel(text, x, yText, 0.9 * a, { sans: true, size: annot, weight: 600, col });
    ctx.strokeStyle = rgba(col, 0.35 * a);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, yText + annot * 0.75);
    ctx.lineTo(x, yTo - 5);
    ctx.stroke();
  }

  function drawFlow(L, a, annot) {
    if (a <= 0.01) return;
    const T = sceneT("bio");
    const P = (x, y) => project([x * L.sx, y, 0]);
    const c0 = P(FLOW.X0, FLOW.Y0 + FLOW.R);
    const c1 = P(FLOW.X1, FLOW.Y0 - FLOW.R);
    const rr = (c1.y - c0.y) / 2;
    const tube = () => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(c0.x, c0.y, c1.x - c0.x, c1.y - c0.y, rr);
      else ctx.rect(c0.x, c0.y, c1.x - c0.x, c1.y - c0.y);
    };
    ctx.globalCompositeOperation = "source-over";
    tube();
    ctx.fillStyle = `rgba(5, 10, 30, ${0.6 * a})`;
    ctx.fill();
    ctx.globalCompositeOperation = "lighter";
    tube();
    ctx.strokeStyle = rgba(C.ice, 0.4 * a);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const labelY = c0.y - annot * 2.1;
    const lz = P(FLOW.XL, FLOW.Y0);
    const det0 = P(FLOW.XL - 0.17, FLOW.Y0 - FLOW.R - 0.07);
    const det1 = P(FLOW.XL + 0.17, FLOW.Y0 - FLOW.R - 0.2);
    let hot = 0;
    let hotPop = 0;
    for (let c = 0; c < FLOW_CELLS; c += 1) {
      const h = Math.max(0, 1 - Math.abs(flowCellX(c, T) - FLOW.XL) / 0.09);
      if (h > hot) {
        hot = h;
        hotPop = c % 3;
      }
    }
    const beam = ctx.createLinearGradient(0, labelY, 0, det0.y);
    beam.addColorStop(0, rgba(C.violet, 0.15 * a));
    beam.addColorStop(0.6, rgba(C.violet, 0.75 * a));
    beam.addColorStop(1, rgba(C.violet, 0.3 * a));
    ctx.strokeStyle = beam;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lz.x, labelY + annot * 0.75);
    ctx.lineTo(lz.x, det0.y);
    ctx.stroke();
    glow(lz.x, lz.y, rr * 1.6, C.violet, 0.35 * a);
    if (hot > 0) glow(lz.x, lz.y, rr * (1.6 + hot * 2.2), C[FLOW_POPC[hotPop]], 0.85 * hot * a);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(5, 10, 30, ${0.6 * a})`;
    ctx.fillRect(det0.x, det0.y, det1.x - det0.x, det1.y - det0.y);
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = rgba(C.cyan, (0.45 + 0.5 * hot) * a);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(det0.x, det0.y, det1.x - det0.x, det1.y - det0.y);
    canvasLabel("Laser", lz.x, labelY, 0.9 * a, { sans: true, size: annot, weight: 600, col: mixC(C.ice, C.violet, 0.5) });
    leader("Cells, in single file", P(FLOW.X0 + 0.75, 0).x, labelY, c0.y, a, annot);

    const p0 = P(FLOW.PX0, FLOW.PY0);
    const p1 = P(FLOW.PX1, FLOW.PY0);
    const top = P(FLOW.PX0, FLOW.PY1);
    plotAxes(p0, p1, top, "Marker 2", "Marker 1 →", a, annot);
    const gw = sm((T - 0.55) / 0.2) * a;
    if (gw > 0.01) {
      FLOW_POP.forEach((pop, g) => {
        const c = P(lerp(FLOW.PX0, FLOW.PX1, pop.u), lerp(FLOW.PY0, FLOW.PY1, pop.v));
        const rx = pop.su * 2.4 * (p1.x - p0.x);
        const ry = pop.sv * 2.4 * (p0.y - top.y);
        ctx.strokeStyle = rgba(C[FLOW_POPC[g]], 0.55 * gw);
        ctx.setLineDash([3, 5]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, rx, ry, 0, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        canvasLabel(pop.name, c.x + rx + 10, c.y - ry * 0.7, 0.9 * gw, { sans: true, size: annot - 1, weight: 600, align: "start", col: mixC(C.ice, C[FLOW_POPC[g]], 0.5) });
      });
    }
  }

  function drawCulture(L, a, annot) {
    if (a <= 0.01) return;
    const T = sceneT("dx");
    const g = cultGrow(T);
    const bx = CULT.BX * L.sx;
    const Q = (x, y) => project([bx + x, CULT.BY + y, 0]);
    const outline = () => {
      const pts = [
        [-0.11, 0.56],
        [-0.11, 0.44],
        [-0.34, 0.28],
        [-0.34, -0.44],
        [-0.28, -0.5],
        [0.28, -0.5],
        [0.34, -0.44],
        [0.34, 0.28],
        [0.11, 0.44],
        [0.11, 0.56],
      ].map(([x, y]) => Q(x, y));
      ctx.beginPath();
      pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    };
    ctx.globalCompositeOperation = "source-over";
    outline();
    ctx.closePath();
    ctx.fillStyle = `rgba(5, 10, 30, ${0.55 * a})`;
    ctx.fill();
    ctx.globalCompositeOperation = "lighter";
    ctx.save();
    outline();
    ctx.closePath();
    ctx.clip();
    const lq = Q(0, CULT.LIQ);
    const bot = Q(0, -0.5);
    const liq = ctx.createLinearGradient(0, lq.y, 0, bot.y);
    liq.addColorStop(0, rgba(C.blue, (0.14 + 0.12 * g) * a));
    liq.addColorStop(1, rgba(C.mint, (0.06 + 0.16 * g) * a));
    ctx.fillStyle = liq;
    const l0 = Q(-0.4, CULT.LIQ);
    const l1 = Q(0.4, -0.52);
    ctx.fillRect(l0.x, l0.y, l1.x - l0.x, l1.y - l0.y);
    ctx.restore();
    const s0 = Q(-0.34, CULT.LIQ);
    const s1 = Q(0.34, CULT.LIQ);
    ctx.strokeStyle = rgba(C.cyan, 0.55 * a);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(s1.x, s1.y);
    ctx.stroke();
    outline();
    ctx.strokeStyle = rgba(C.ice, 0.5 * a);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    const k0 = Q(-0.14, 0.68);
    const k1 = Q(0.14, 0.56);
    ctx.strokeStyle = rgba(C.violet, 0.7 * a);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(k0.x, k0.y, k1.x - k0.x, k1.y - k0.y);
    canvasLabel("Patient sample, in culture", bot.x, bot.y + annot * 1.4, 0.85 * a, { sans: true, size: annot, weight: 600 });

    const P = (x, y) => project([x * L.sx, y, 0]);
    const yOf = (v) => lerp(CULT.GY0 + 0.04, CULT.GY1 - 0.08, v);
    const p0 = P(CULT.GX0, CULT.GY0);
    const p1 = P(CULT.GX1, CULT.GY0);
    const top = P(CULT.GX0, CULT.GY1);
    plotAxes(p0, p1, top, "Growth signal", "Time →", a, annot);
    const t0 = P(CULT.GX0, yOf(CULT.thr));
    const t1 = P(CULT.GX1, yOf(CULT.thr));
    ctx.strokeStyle = rgba(C.violet, 0.55 * a);
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(t0.x, t0.y);
    ctx.lineTo(t1.x, t1.y);
    ctx.stroke();
    ctx.setLineDash([]);
    canvasLabel("Detection threshold", t1.x, t1.y - annot * 0.8, 0.7 * a, { sans: true, size: annot - 1, align: "end", col: mixC(C.ice, C.violet, 0.5) });
    const trace = [];
    for (let u = 0; u <= T + 1e-6; u += 1 / 200) trace.push(P(lerp(CULT.GX0, CULT.GX1, u), yOf(cultGrow(u))));
    if (trace.length > 1) {
      strokePts(trace, C.mint, 0.95 * a, 2.2);
      const tip = trace[trace.length - 1];
      if (T < 0.999) glow(tip.x, tip.y, 0.14 * tip.s, C.mint, 0.9 * a);
    }
    const pw = sm((T - CULT_POS) / 0.06) * a;
    if (pw > 0.01) {
      const c = P(lerp(CULT.GX0, CULT.GX1, CULT_POS), yOf(CULT.thr));
      const ring = 1 - clamp((T - CULT_POS) / 0.12, 0, 1);
      glow(c.x, c.y, 0.2 * c.s * (1 + ring), C.violet, 0.9 * pw);
      ctx.strokeStyle = rgba(C.ice, 0.8 * pw);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 9 + ring * 18, 0, TAU);
      ctx.stroke();
      canvasLabel("Positive: microbes detected", c.x - 26, c.y - annot * 2.4, pw, { sans: true, size: annot, weight: 600, align: "end", col: C.ice });
    }
    const iw = sm((T - 0.72) / 0.14) * a;
    canvasLabel("Next: identify the organism and the antibiotics that work", p1.x, top.y - annot * 1.5, 0.8 * iw, { sans: true, size: annot - 1, align: "end", col: C.cyan });
  }

  function drawThermal(L, a, annot) {
    if (a <= 0.01) return;
    const T = sceneT("mat");
    const sx = THERM.SX * L.sx;
    const Q = (x, y) => project([sx + x, THERM.PAN + y, 0]);
    const heat = 0.15 + 0.6 * T;
    const h0 = Q(-0.58, -0.12);
    const h1 = Q(0.58, -0.2);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(5, 10, 30, ${0.6 * a})`;
    ctx.fillRect(h0.x, h0.y, h1.x - h0.x, h1.y - h0.y);
    ctx.globalCompositeOperation = "lighter";
    const hg = ctx.createLinearGradient(h0.x, 0, h1.x, 0);
    hg.addColorStop(0, rgba(C.violet, 0.1 * a));
    hg.addColorStop(0.5, rgba(C.violet, heat * a));
    hg.addColorStop(1, rgba(C.violet, 0.1 * a));
    ctx.strokeStyle = hg;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(h0.x, h0.y, h1.x - h0.x, h1.y - h0.y);
    const hc = Q(0, -0.16);
    glow(hc.x, hc.y, 0.7 * hc.s, C.violet, heat * 0.45 * a);
    const pan = [
      [-0.56, 0.02],
      [-0.5, -0.06],
      [0.5, -0.06],
      [0.56, 0.02],
    ].map(([x, y]) => Q(x, y));
    ctx.strokeStyle = rgba(C.ice, 0.6 * a);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    pan.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
    canvasLabel("Heated at a steady rate", hc.x, h1.y + annot * 1.3, 0.85 * a, { sans: true, size: annot, weight: 600 });
    const tb0 = Q(0.78, 0.04);
    const tb1 = Q(0.78, 0.66);
    ctx.strokeStyle = rgba(C.ice, 0.3 * a);
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(tb0.x, tb0.y);
    ctx.lineTo(tb1.x, tb1.y);
    ctx.stroke();
    ctx.strokeStyle = rgba(C.violet, 0.9 * a);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tb0.x, tb0.y);
    ctx.lineTo(tb0.x, lerp(tb0.y, tb1.y, 0.08 + 0.92 * T));
    ctx.stroke();
    ctx.lineCap = "butt";

    const P = (x, y) => project([x * L.sx, y, 0]);
    const lo = thermFlow(0);
    const hi = thermFlow(THERM.tm);
    const yOf = (v) => lerp(THERM.GY0 + 0.06, THERM.GY1 - 0.1, (v - lo) / (hi - lo));
    const p0 = P(THERM.GX0, THERM.GY0);
    const p1 = P(THERM.GX1, THERM.GY0);
    const top = P(THERM.GX0, THERM.GY1);
    plotAxes(p0, p1, top, "Heat flow", "Temperature →", a, annot);
    const trace = [];
    for (let u = 0; u <= T + 1e-6; u += 1 / 240) trace.push(P(lerp(THERM.GX0, THERM.GX1, u), yOf(thermFlow(u))));
    if (trace.length > 1) {
      strokePts(trace, C.violet, 0.95 * a, 2.2);
      const tip = trace[trace.length - 1];
      if (T < 0.999) glow(tip.x, tip.y, 0.14 * tip.s, C.violet, 0.9 * a);
    }
    const mark = (at, v, text) => {
      const w = sm((T - at - 0.03) / 0.06) * a;
      if (w <= 0.01) return;
      const q = P(lerp(THERM.GX0, THERM.GX1, at), yOf(v));
      ctx.strokeStyle = rgba(C.ice, 0.35 * w);
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - 12);
      ctx.lineTo(q.x, p0.y);
      ctx.stroke();
      ctx.setLineDash([]);
      canvasLabel(text, q.x, q.y - 12 - annot * 0.8, 0.9 * w, { sans: true, size: annot - 1, weight: 600, col: C.ice });
    };
    mark(THERM.tg, thermFlow(THERM.tg + 0.06), "Softens");
    mark(THERM.tm, hi, "Melts");
  }

  function drawSeparation(L, a, annot) {
    if (a <= 0.01) return;
    const T = sceneT("separation");
    const P = (x, y) => project([x * L.sx, y, 0]);
    const CH = 0.2;
    const c0 = P(SEP.X0, SEP.Y0 + CH);
    const c1 = P(SEP.XD, SEP.Y0 - CH);
    const rr = (c1.y - c0.y) / 2;
    const tube = () => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(c0.x, c0.y, c1.x - c0.x, c1.y - c0.y, rr);
      else ctx.rect(c0.x, c0.y, c1.x - c0.x, c1.y - c0.y);
    };
    ctx.globalCompositeOperation = "source-over";
    tube();
    ctx.fillStyle = `rgba(5, 10, 30, ${0.6 * a})`;
    ctx.fill();
    const tg = ctx.createLinearGradient(0, c0.y, 0, c1.y);
    tg.addColorStop(0, rgba(C.ice, 0.16 * a));
    tg.addColorStop(0.45, rgba(C.blue, 0.05 * a));
    tg.addColorStop(1, rgba(C.ice, 0.1 * a));
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.globalCompositeOperation = "lighter";
    for (let x = c0.x + rr * 0.8; x < c1.x - rr * 0.6; x += 10) {
      for (let r = 0; r < 4; r += 1) dot(x + (r % 2) * 5, c0.y + rr * (0.45 + r * 0.37), 1, C.blue, 0.22 * a);
    }
    tube();
    ctx.strokeStyle = rgba(C.ice, 0.45 * a);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const inl = P(SEP.X0 - 0.2, SEP.Y0);
    ctx.strokeStyle = rgba(C.ice, 0.55 * a);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(inl.x, inl.y, rr * 0.7, 0, TAU);
    ctx.moveTo(inl.x + rr * 0.7, inl.y);
    ctx.lineTo(c0.x, inl.y);
    ctx.moveTo(inl.x, inl.y - rr * 0.7);
    ctx.lineTo(inl.x, inl.y - rr * 1.3);
    ctx.stroke();
    glow(inl.x, inl.y, rr, C.violet, (0.35 + 0.4 * (1 - sm(T / 0.08))) * a);

    const d0 = P(SEP.XD + 0.06, SEP.Y0 + 0.3);
    const d1 = P(SEP.XD + 0.4, SEP.Y0 - 0.3);
    let hot = 0;
    SEP.speed.forEach((_, g) => {
      const b = sepBand(g, T);
      hot = Math.max(hot, Math.max(0, 1 - Math.abs(b.cx - SEP.XD) / (b.bw * 3 + 0.05)));
      if (b.past > 0 && OP.flash[g] < 0) OP.flash[g] = S.t;
      if (b.past <= 0) OP.flash[g] = -9;
    });
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(5, 10, 30, ${0.6 * a})`;
    ctx.fillRect(d0.x, d0.y, d1.x - d0.x, d1.y - d0.y);
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = rgba(C.cyan, (0.5 + hot * 0.5) * a);
    ctx.lineWidth = 1.8;
    ctx.strokeRect(d0.x, d0.y, d1.x - d0.x, d1.y - d0.y);
    glow((d0.x + d1.x) / 2, (d0.y + d1.y) / 2, (0.3 + hot * 0.35) * d0.s, C.cyan, (0.18 + hot * 0.6) * a);

    const labelY = c0.y - annot * 2.1;
    const lead = (text, x, yTop, col = C.ice) => {
      const y = labelY;
      canvasLabel(text, x, y, 0.9 * a, { sans: true, size: annot, weight: 600, col });
      ctx.strokeStyle = rgba(col, 0.35 * a);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + annot * 0.75);
      ctx.lineTo(x, yTop - 5);
      ctx.stroke();
    };
    lead("Sample", inl.x, inl.y - rr * 1.3);
    lead("Column", (c0.x + c1.x) / 2, c0.y);
    lead("Detector", (d0.x + d1.x) / 2, d0.y, C.cyan);

    const base0 = P(SEP.T0, SEP.YT);
    const base1 = P(SEP.T1, SEP.YT);
    const axTop = P(SEP.T0, SEP.YT + 0.92);
    ctx.strokeStyle = rgba(C.ice, 0.32 * a);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(axTop.x, axTop.y);
    ctx.lineTo(base0.x, base0.y);
    ctx.lineTo(base1.x, base1.y);
    ctx.stroke();
    canvasLabel("Time →", base1.x, base1.y + annot * 1.1, 0.75 * a, { sans: true, size: annot - 1, align: "end" });
    const head = lerp(SEP.T0, SEP.T1, T);
    const sig = (x) => SEP_PEAK.reduce((s, pk) => s + pk.h * Math.exp(-((x - pk.x) ** 2) / (2 * pk.sig * pk.sig)), 0);
    SEP_PEAK.forEach((pk, g) => {
      if (head < pk.x - pk.sig * 3) return;
      ctx.fillStyle = rgba(C[COMP[g]], 0.18 * a);
      ctx.beginPath();
      const x0 = pk.x - pk.sig * 3;
      const x1 = Math.min(head, pk.x + pk.sig * 3);
      ctx.moveTo(P(x0, SEP.YT).x, P(x0, SEP.YT).y);
      for (let x = x0; x <= x1; x += pk.sig / 6) {
        const q = P(x, SEP.YT + pk.h * Math.exp(-((x - pk.x) ** 2) / (2 * pk.sig * pk.sig)));
        ctx.lineTo(q.x, q.y);
      }
      ctx.lineTo(P(x1, SEP.YT).x, P(x1, SEP.YT).y);
      ctx.fill();
    });
    const trace = [];
    for (let x = SEP.T0; x <= head; x += (SEP.T1 - SEP.T0) / 260) trace.push(P(x, SEP.YT + sig(x)));
    if (trace.length > 1) {
      strokePts(trace, C.cyan, 0.95 * a, 2.2);
      const tip = trace[trace.length - 1];
      if (T < 0.999) glow(tip.x, tip.y, 0.14 * tip.s, C.cyan, 0.9 * a);
    }
    SEP_PEAK.forEach((pk, g) => {
      const ft = S.t - OP.flash[g];
      if (OP.flash[g] > 0 && ft < 1.2) {
        const q = P(pk.x, SEP.YT + pk.h);
        glow(q.x, q.y, (0.15 + ft * 0.5) * q.s, C[COMP[g]], (1 - ft / 1.2) * 0.9 * a);
      }
      const b = sepBand(g, T);
      const settle = sm((b.past / (b.len * 0.35) - 0.8) / 0.2);
      const tp = sepTop(g);
      drawBonds(ANA[g], [tp[0] * L.sx, tp[1], 0], g, 0.34, settle * a, COMP[g]);
    });
  }

  function drawOpening() {
    const { A, B, e } = OP.st;
    const L = openLayout();
    const appear = reduce ? 1 : ease(OP.age / 2.2);
    const live = reduce ? 0 : 1;
    const pc = project([0, 0, 0]);
    const reach = Math.max(S.w, S.h) * 0.75;
    ctx.globalCompositeOperation = "lighter";

    for (const r of OP.ripples) {
      const k = 1 - r.t / 1.8;
      ctx.strokeStyle = rgba(C.cyan, 0.22 * k * k);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.t * reach, 0, TAU);
      ctx.stroke();
    }

    for (let i = 0; i < OPEN_N; i += 1) {
      const seed = OPEN_SEED[i];
      const fa = formAt(A, i, L);
      let f = fa;
      if (A !== B) {
        const fb = formAt(B, i, L);
        const ei = ease(clamp((e - seed * 0.35) / 0.65, 0, 1));
        const swirl = Math.sin(ei * Math.PI) * 0.2 * live;
        const w = mix(fa.w, fb.w, ei);
        f = {
          w: [w[0] - (fb.w[1] - fa.w[1]) * swirl * 0.3, w[1] + (fb.w[0] - fa.w[0]) * swirl * 0.3, w[2] + swirl],
          col: mixC(fa.col, fb.col, ei),
          size: lerp(fa.size, fb.size, ei),
          a: lerp(fa.a, fb.a, ei),
        };
      }
      const q = project(f.w);
      let { x, y } = q;
      let alpha = appear * f.a * (0.65 + 0.35 * Math.sin(S.t * 1.4 + seed * 40));
      for (const r of OP.ripples) {
        const rx = x - r.x;
        const ry = y - r.y;
        const rd = Math.hypot(rx, ry);
        const off = Math.abs(rd - r.t * reach);
        if (off < 60) {
          const k = (1 - off / 60) * (1 - r.t / 1.8);
          x += (rx / (rd || 1)) * k * 26;
          y += (ry / (rd || 1)) * k * 26;
          alpha *= 1 + k * 2.2;
        }
      }
      dot(x, y, f.size * q.s, f.col, alpha);
      if (seed < 0.06 || seed > 0.97) glow(x, y, f.size * q.s * 6, f.col, 0.2 * alpha);
    }

    const annot = Math.round(clamp(S.h * 0.022, 15, 19));
    const mw = weightOf("micro") ** 2;
    if (mw > 0.01) {
      OBJ_MOL.forEach((m, g) => {
        drawBonds(MOLS[m], L.lp[g], g, L.ms, mw, COMP[g]);
        const q = project(add(L.lp[g], [0, -L.ms * 0.66, 0]));
        canvasLabel(MOL_NAME[m], q.x, q.y + annot * 0.4, 0.92 * mw, { sans: true, size: annot, weight: 600, col: mixC(C.ice, C[COMP[g]], 0.3) });
        canvasLabel(MOL_FROM[g], q.x, q.y + annot * 1.75, 0.6 * mw, { size: Math.max(11, annot - 5) });
      });
    }

    drawSeparation(L, weightOf("separation") ** 2.5, annot);
    drawFlow(L, weightOf("bio") ** 2.5, annot);
    drawCulture(L, weightOf("dx") ** 2.5, annot);
    drawThermal(L, weightOf("mat") ** 2.5, annot);

    const qw = weightOf("quad") ** 2;
    if (qw > 0.01) {
      DIVISIONS.forEach((name, g) => {
        const q = project(add(L.lp[g], [0, -0.62, 0]));
        canvasLabel(name, q.x, q.y, 0.9 * qw, { sans: true, size: annot + 1, weight: 600, col: mixC(C.ice, C[COMP[g]], 0.5) });
      });
    }

    const cw = weightOf("core");
    if (cw > 0.96 && !OP.shock) {
      OP.shock = true;
      if (live) OP.ripples.push({ x: pc.x, y: pc.y, t: 0 });
    }
    if (cw > 0.01) {
      glow(pc.x, pc.y, 1.3 * pc.s * cw, C.blue, 0.26 * cw);
      glow(pc.x, pc.y, 0.45 * pc.s, C.cyan, 0.65 * cw);
      glassSphere(pc.x, pc.y, 0.2 * pc.s * cw, C.cyan, cw);
    }
  }

  function drawOpeningAfterglow(dt) {
    OP.after = Math.max(0, OP.after - dt / 0.9);
    const c = project([0, 0, 0]);
    ctx.globalCompositeOperation = "lighter";
    glow(c.x, c.y, 0.6 * c.s, C.cyan, 0.55 * OP.after);
  }

  // --k: visibility, --r: word reveal (entering), --x: exit drift (leaving). All follow the film's clock.
  function setOpenK(el, k, r = 1, x = 0) {
    const v = Math.round(clamp(k, 0, 1) * 1000) / 1000;
    const rv = Math.round(clamp(r, 0, 1) * 1000) / 1000;
    const xv = Math.round(clamp(x, 0, 1) * 1000) / 1000;
    if (el._k === v && el._r === rv && el._x === xv) return;
    el._k = v;
    el._r = rv;
    el._x = xv;
    el.style.setProperty("--k", v);
    el.style.setProperty("--r", rv);
    el.style.setProperty("--x", xv);
    el.style.visibility = v <= 0.001 ? "hidden" : "visible";
  }

  function syncOpening() {
    const p = OP.p;
    opEls.lines.forEach((el) => {
      const W = OPEN_BEATS[el.dataset.beat];
      const k = win(p, W);
      const rising = p <= W[2];
      setOpenK(el, rising ? (k > 0 ? 1 : 0) : k, rising ? k : 1, rising ? 0 : 1 - k);
      if (el.classList.contains("wm-open-scene") && k > 0) {
        const hold = clamp((p - W[1]) / (W[2] - W[1]), 0, 1);
        el.style.setProperty("--s", hold.toFixed(3));
        if (el.dataset.beat === "drink") DRINK?.(hold);
        if (el.dataset.beat === "puzzle") JIGSAW?.(reduce ? 1 : clamp((hold - 0.08) / 0.5, 0, 1));
      }
    });
  }

  /* ---------- frame ---------- */

  function targets() {
    const active = S.active;
    const youLit = active === "you" && S.chainT > 2.2;
    if (S.opening) {
      ORDER.forEach((id) => Object.assign(S.fx[id], { ta: 0, tk: 1, topen: 0 }));
      S.fx.core.ta = 0;
      return;
    }
    ORDER.forEach((id) => {
      const fx = S.fx[id];
      let a;
      if (S.finale) a = 1 - ease(S.closing * 1.2);
      else if (active) a = id === active ? 1 : active === "you" ? (youLit ? 0.22 : 0.04) : 0.15;
      else if (S.hover) a = id === S.hover ? 1 : 0.26;
      else a = S.intro ? (id === "you" ? 0.45 : 0.72) : id === "you" ? 0.6 : 0.92;
      fx.ta = a * ease(S.assemble * 1.3 - ORDER.indexOf(id) * 0.08) * (1 - ease(S.uniK));
      fx.tk = id === active || id === S.hover ? 1.08 : 1;
      fx.topen = id === active ? (id === "technology" ? (S.level > 1 || S.chamber >= 0 ? 1 : 0.35) : 1) : 0;
    });
    const core = S.fx.core;
    core.ta = S.finale
      ? 1 - ease(S.closing) * 0.85
      : active === "you"
        ? youLit
          ? 0.75
          : 0.06
        : active
          ? 0.22
          : S.hover
            ? 0.4
            : 1;
    core.ta *= 1 - ease(S.uniK);
  }

  function cameraTargets() {
    if (S.opening) return openingCamera();
    const active = S.active;
    let cam = [0, 0, 0];
    let zoom = S.narrow ? 0.78 : 1;
    let shift = 0;
    if (active) {
      const L = LAYOUT[active];
      cam = L.pos.slice();
      zoom = L.zoom[S.level > 1 ? 1 : 0] * (S.narrow ? 0.72 : 1);
      if (active === "you") {
        cam = [0.35, -1.0, 0.7];
        zoom = S.youT > 3 ? 1.05 : 1.5;
        if (S.narrow) zoom *= 0.95;
      }
      if (active === "science") cam = [cam[0] + 0.35, cam[1], cam[2]];
      if (!S.narrow) shift = -S.w * 0.19;
    }
    if (S.intro && !active && !S.finale && !S.narrow) {
      shift = S.w * 0.16;
      zoom = 0.86;
    }
    if (S.finale) zoom = (S.narrow ? 0.78 : 1) * (1 - ease(S.closing) * 0.25);
    let shiftY = S.narrow && !S.finale ? -S.h * (active ? 0.27 : S.intro ? 0.16 : 0) : 0;
    if (S.uniK > 0.001) {
      const u = ease(S.uniK);
      zoom *= 1 + 1.6 * u;
      shift *= 1 - u;
      shiftY *= 1 - u;
    }
    return { cam, zoom, shift, shiftY };
  }

  function frame(time) {
    if (!S.open) return;
    const dt = S.last ? Math.min(0.05, (time - S.last) / 1000) : 0.016;
    S.last = time;
    const speed = reduce ? 0.25 : 1;
    S.t += dt * speed;
    S.assemble = S.opening ? 0 : Math.min(1, S.assemble + dt / (reduce ? 0.2 : 2.4));
    S.closing = clamp(S.closing + (S.finale ? dt / 1.4 : -dt / 0.8), 0, 1);
    if (S.active === "you") {
      S.youT += dt;
      if (S.choice) S.chainT += dt;
    }
    S.smx = lerp(S.smx, S.mx, Math.min(1, dt * 3));
    S.smy = lerp(S.smy, S.my, Math.min(1, dt * 3));

    if (S.ride) return;

    S.uniK = lerp(S.uniK, uniOn() ? 1 : 0, Math.min(1, dt * (reduce ? 8 : 1.6)));
    if (S.opening) tickOpening(dt);
    targets();
    const k6 = Math.min(1, dt * 5);
    [...ORDER, "core"].forEach((id) => {
      const fx = S.fx[id];
      fx.a = lerp(fx.a, fx.ta ?? 0, k6);
      fx.k = lerp(fx.k, fx.tk ?? 1, k6);
      fx.open = lerp(fx.open, fx.topen ?? 0, Math.min(1, dt * 2.4));
    });
    const ct = cameraTargets();
    const kc = Math.min(1, dt * (S.opening ? 8 : 2.2));
    S.cam = mix(S.cam, ct.cam, kc);
    S.zoom = lerp(S.zoom, ct.zoom * (1 + Math.sin(S.t * 0.7) * 0.01), kc);
    S.shift = lerp(S.shift, ct.shift, kc);
    S.shiftY = lerp(S.shiftY, ct.shiftY, kc);
    const idleYaw = S.active ? 0 : Math.sin(S.t * 0.11) * (S.opening ? 0.12 : 0.3);
    S.yaw = lerp(S.yaw, (idleYaw + S.smx * (S.active ? 0.14 : S.opening ? 0.05 : 0.38)), kc);
    S.pitch = lerp(S.pitch, (0.16 + S.smy * (S.active ? 0.06 : S.opening ? 0.03 : 0.16)), kc);
    S.hud = lerp(S.hud, S.opening ? (OP.p < OPEN_BEATS.puzzle[0] ? 0.3 : 0) : S.intro ? 0.4 : 1, Math.min(1, dt * 1.5));

    for (const d of S.dust) {
      d.p[0] += d.v[0] * dt * speed;
      d.p[1] += d.v[1] * dt * speed;
      if (d.p[1] > 4) d.p[1] = -4;
    }

    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    drawBackdrop();
    if (S.opening) {
      S.uni?.draw(dt, 0);
      drawOpening();
      ctx.globalCompositeOperation = "source-over";
      syncOpening();
      S.raf = requestAnimationFrame(frame);
      return;
    }
    if (OP.after > 0) drawOpeningAfterglow(dt);
    drawPipes();
    const order = ORDER.map((id) => ({ id, P: posOf(id) }))
      .map((o) => ({ ...o, z: project(o.P).z }))
      .sort((p, q) => p.z - q.z);
    let coreDrawn = false;
    for (const o of order) {
      if (!coreDrawn && o.z > project([0, 0, 0]).z) {
        drawCore();
        coreDrawn = true;
      }
      const fx = S.fx[o.id];
      S.proj[o.id] = project(o.P);
      if (fx.a > 0.01) DRAW[o.id](o.P, fx.a, fx.k);
    }
    if (!coreDrawn) drawCore();
    ctx.globalCompositeOperation = "source-over";
    S.uni?.draw(dt, S.uniK, S.proj.technology);

    syncDom();
    if (S.finale && S.closing > 0.85 && !S.finaleShown) showFinale();
    S.raf = requestAnimationFrame(frame);
  }

  /* ---------- DOM overlays ---------- */

  function comp(id) {
    return S.data?.components.find((c) => c.id === id);
  }

  function buildLabels() {
    els.labels.innerHTML = ORDER.map((id) => {
      const c = comp(id);
      return `<button type="button" class="wm-label" data-part="${id}"><span class="wm-label-idx">${c.index}</span><span class="wm-label-name">${esc(c.label)}</span></button>`;
    }).join("");
    els.labels.querySelectorAll(".wm-label").forEach((b) => {
      b.addEventListener("mouseenter", () => (S.hover = b.dataset.part));
      b.addEventListener("mouseleave", () => (S.hover = null));
      b.addEventListener("focus", () => (S.hover = b.dataset.part));
      b.addEventListener("blur", () => (S.hover = null));
      b.addEventListener("click", () => select(b.dataset.part));
    });
    els.rail.innerHTML =
      (opEls.box
        ? `<button type="button" class="wm-rail-btn wm-rail-open" data-step="open" title="Prologue"><span>00</span><em>Prologue</em></button>`
        : "") +
      ORDER.map((id, i) => {
        const c = comp(id);
        return `<button type="button" class="wm-rail-btn" data-step="${i}" title="${esc(c.label)}"><span>${c.index}</span><em>${esc(c.label)}</em></button>`;
      }).join("") +
      `<button type="button" class="wm-rail-btn wm-rail-end" data-step="6" title="Finish"><span>07</span><em>Finish</em></button>`;
    els.rail.querySelectorAll(".wm-rail-btn").forEach((b) =>
      b.addEventListener("click", () => (b.dataset.step === "open" ? enterOpening() : goStep(Number(b.dataset.step))))
    );
    els.sources.querySelector(".wm-sources-list").innerHTML = S.data.sources
      .map((s) => `<li>${esc(s.label)}<span>${esc(new URL(s.url).hostname.replace(/^www\./, ""))}</span></li>`)
      .join("");
  }

  /* Labels are pinned to 3D anchors; on short screens they collide. Nudge overlapping pills
     apart vertically and keep them below the top chapter rail. y is each pill's bottom edge. */
  function spreadLabels(boxes) {
    const gap = 6;
    const rb = els.rail?.getBoundingClientRect();
    const rootTop = root.getBoundingClientRect().top;
    const minBottom = (rb && rb.height ? rb.bottom - rootTop : 0) + gap;
    const maxBottom = root.clientHeight - 40;
    for (let it = 0; it < 8; it += 1) {
      let moved = false;
      boxes.forEach((a) => {
        a.y = Math.min(maxBottom, Math.max(a.y, minBottom + a.h));
      });
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
          const a = boxes[i];
          const b = boxes[j];
          if (Math.abs(a.x - b.x) * 2 >= a.w + b.w + gap * 2) continue;
          const [up, dn] = a.y <= b.y ? [a, b] : [b, a];
          const overlap = up.y + gap - (dn.y - dn.h);
          if (overlap <= 0) continue;
          up.y -= overlap / 2;
          dn.y += overlap / 2;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  function syncDom() {
    root.classList.toggle("is-intro", S.intro);
    const showLabels = !S.intro && !S.active && !S.finale && S.assemble > 0.7;
    els.labels.classList.toggle("is-show", showLabels);
    const boxes = [];
    els.labels.querySelectorAll(".wm-label").forEach((b) => {
      const id = b.dataset.part;
      const p = S.proj[id];
      if (!p) return;
      const L = LAYOUT[id].label;
      const q = project(add(posOf(id), L));
      if (!b._w || b._wAt !== innerWidth) {
        b._w = b.offsetWidth;
        b._h = b.offsetHeight;
        b._wAt = innerWidth;
      }
      boxes.push({ b, id, x: q.x, y: q.y, w: b._w, h: b._h });
    });
    spreadLabels(boxes);
    boxes.forEach(({ b, id, x, y }) => {
      b._y = b._y == null ? y : b._y + (y - b._y) * 0.25;
      b.style.transform = `translate(${Math.round(x)}px, ${Math.round(b._y)}px) translate(-50%, -100%)`;
      b.classList.toggle("is-hover", S.hover === id);
      b.classList.toggle("is-dim", !!S.hover && S.hover !== id);
    });

    const markers = [];
    if (S.active === "world" && S.fx.world.open > 0.6) {
      (comp("world")?.sites || []).forEach((s) => {
        const p = S.proj.sites?.[s.id];
        if (p) markers.push({ key: `site-${s.id}`, id: s.id, kind: "site", x: p.x, y: p.y, front: p.front, text: s.name, hq: s.hq });
      });
    }
    if (S.active === "people" && S.fx.people.open > 0.6) {
      (comp("people")?.nodes || []).forEach((n) => {
        const p = S.proj.nodes?.[n.id];
        if (p) markers.push({ key: `node-${n.id}`, id: n.id, kind: "node", x: p.x, y: p.y, front: true, text: n.name });
      });
    }
    const want = markers.map((m) => m.key).join("|");
    if (els.markers.dataset.keys !== want) {
      els.markers.dataset.keys = want;
      els.markers.innerHTML = markers
        .map(
          (m) =>
            `<button type="button" class="wm-marker${m.hq ? " is-hq" : ""}" data-kind="${m.kind}" data-id="${m.id}"><i></i>${esc(m.text)}</button>`
        )
        .join("");
      els.markers.querySelectorAll(".wm-marker").forEach((b) => {
        b.addEventListener("click", () => (b.dataset.kind === "site" ? pickSite(b.dataset.id) : pickNode(b.dataset.id)));
        if (b.dataset.kind === "node") {
          b.addEventListener("mouseenter", () => pickNode(b.dataset.id, true));
        }
      });
    }
    markers.forEach((m, i) => {
      const b = els.markers.querySelector(`[data-kind="${m.kind}"][data-id="${m.id}"]`);
      if (!b) return;
      const crowded = markers
        .slice(0, i)
        .some((o) => o.front && m.front && Math.abs(o.y - m.y) < 26 && Math.abs(o.x - m.x) < 130);
      b.classList.toggle("is-left", crowded);
      b.style.transform = `translate(${Math.round(m.x)}px, ${Math.round(m.y)}px)${crowded ? " translateX(calc(-100% + 12px))" : ""}`;
      b.classList.toggle("is-back", !m.front);
      b.classList.toggle("is-on", S.site === m.id || S.node === m.id);
    });

    if (S.active === "you") {
      const stage = S.youT > 3.2 ? 4 : S.youT > 2.5 ? 3 : S.youT > 1.6 ? 2 : S.youT > 0.6 ? 1 : 0;
      if (stage !== S.youStage) {
        S.youStage = stage;
        root.dataset.you = String(stage);
        if (stage === 4) els.panel.classList.add("is-show");
      }
      const p = S.proj.you;
      if (p) els.youCard.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      const prog = ease(S.chainT / 2.6);
      const items = els.panel.querySelectorAll(".wm-chain li");
      const n = items.length;
      items.forEach((li, i) => li.classList.toggle("is-lit", prog >= (n - 1 - i) / (n - 1) - 0.001));
    } else if (root.dataset.you) {
      delete root.dataset.you;
      S.youStage = 0;
    }
  }

  /* ---------- panels ---------- */

  function kicker(c) {
    return `<p class="wm-kicker"><span>${c.index}</span>${esc(c.label)}</p>`;
  }

  function navFooter(id) {
    const i = ORDER.indexOf(id);
    const prev = i > 0 ? comp(ORDER[i - 1]).label : "Overview";
    const next = i < ORDER.length - 1 ? comp(ORDER[i + 1]).label : "Finish";
    return `<footer class="wm-panel-nav">
      <button type="button" class="wm-nav-btn" data-nav="-1">← ${esc(prev)}</button>
      <button type="button" class="wm-nav-btn primary" data-nav="1">${esc(next)} →</button>
    </footer>`;
  }

  const DIV_COLORS = ["cyan", "violet", "mint", "blue"];
  const divColor = (name) => {
    const i = (S.data?.company.divisions || []).findIndex((d) => d.name === name);
    return rgba(C[DIV_COLORS[Math.max(0, i)]], 1);
  };
  const divChips = (names) =>
    `<span class="wm-div-chips">${names.map((n) => `<span style="--c:${divColor(n)}">${esc(n)}</span>`).join("")}</span>`;

  function uniTextHTML(u) {
    return `<button type="button" class="wm-uni-return">← Back to the interactive universe</button>
      <p class="wm-uni-tlegend">${esc(u.legend.simulation)}. ${esc(u.legend.labels)}. ${esc(u.legend.products)}.</p>
      <h3>${esc(u.title)}</h3>
      <ul class="wm-uni-tlist">${u.areas
        .map(
          (a) => `<li style="--c:${divColor(a.division)}"><strong>${esc(a.division)}</strong>
            <span>${esc(a.subtitle)}. ${esc(a.tagline)}</span>
            <span>${esc(a.teaser)}</span>
            <em>${a.steps ? `Interactive: ${a.steps.map((x) => esc(x.title)).join(" · ")}` : a.experience === "available" ? "Interactive journeys available" : "Interactive experience in progress"}</em>
            ${a.note ? `<span class="wm-muted">${esc(a.note)}</span>` : ""}</li>`
        )
        .join("")}</ul>`;
  }

  const PANELS = {
    science(c) {
      return `${kicker(c)}<h2 class="wm-big"><span>${esc(c.headline[0])}</span> <em>${esc(c.headline[1])}</em></h2>
        <p class="wm-big-lead">${esc(c.intro)}</p>
        <ol class="wm-big-steps">${c.steps
          .map(
            (x, i) => `<li style="--i:${i}"><button type="button" class="wm-big-step"${x.ride ? ` data-ride="${x.ride}"` : ""}>
              <b>${String(i + 1).padStart(2, "0")}</b><strong>${esc(x.name)}</strong><span>${esc(x.line)}</span></button></li>`
          )
          .join("")}</ol>
        <h3>Four divisions, one mission</h3>
        <ul class="wm-big-divs">${c.division_lines
          .map((d, i) => `<li style="--c:${rgba(C[DIV_COLORS[i]], 1)}"><strong>${esc(d.name)}</strong><span>${esc(d.line)}</span></li>`)
          .join("")}</ul>`;
    },
    impact(c) {
      return `${kicker(c)}<h2 class="wm-big"><span>${esc(c.headline[0])}</span> <em>${esc(c.headline[1])}</em></h2>
        <p class="wm-big-lead">${esc(c.intro)}</p>
        <ul class="wm-big-cards">${c.cards
          .map(
            (a, i) => `<li data-area="${i}" tabindex="0" style="--c:${rgba(AREA_COLORS[i], 1)}"><i></i><strong>${esc(a.name)}</strong><span>${esc(a.line)}</span></li>`
          )
          .join("")}</ul>
        <p class="wm-big-close">${esc(c.closing[0])} <em>${esc(c.closing[1])}</em></p>`;
    },
    technology(c) {
      const u = S.uni && c.universe;
      return `${kicker(c)}<h2 tabindex="-1">${esc(c.title)}</h2>
        ${u ? uniTextHTML(c.universe) : ""}
        <p class="wm-lead">${esc(c.lead)}</p>
        <div class="wm-chambers">${c.chambers
          .map(
            (ch, i) => `<article class="wm-chamber${S.chamber === i ? " is-on" : ""}" data-ch="${i}" tabindex="0">
              <header><span class="wm-ch-tag">${esc(ch.short)}</span><strong>${esc(ch.name)}</strong></header>
              <ol class="wm-steps">${ch.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
              <p>${esc(ch.simple)}</p>
              <button type="button" class="wm-ride-enter" data-ride="${i === 1 ? "ms" : "lc"}" data-track="observe">How it works →</button>
              <button type="button" class="wm-ride-enter is-dive" data-ride="${i === 1 ? "ms" : "lc"}" data-track="ride">${i === 1 ? "Ride the ions" : "Become the sample"} →</button>
              <button type="button" class="wm-deep-btn" aria-expanded="false">Explain deeper</button>
              <div class="wm-deeper" hidden><span>The technical version</span>${esc(ch.deeper)}</div>
            </article>`
          )
          .join("")}</div>
        <p class="wm-plain"><span>Together</span>Think of it as separating and identifying what's inside a sample.</p>
        ${
          c.beyond
            ? `<h3>Beyond LC–MS <small>the other three divisions</small></h3>
              <div class="wm-chambers is-beyond">${c.beyond
                .map(
                  (b) => `<article class="wm-chamber is-beyond" style="--c:${divColor(b.division)}">
                    <header><span class="wm-ch-tag">${esc(b.short)}</span><strong>${esc(b.name)}</strong></header>
                    ${divChips([b.division])}
                    <ol class="wm-steps">${b.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
                    <p>${esc(b.simple)}</p>
                    <button type="button" class="wm-deep-btn" aria-expanded="false">Explain deeper</button>
                    <div class="wm-deeper" hidden><span>The technical version</span>${esc(b.deeper)}</div>
                  </article>`
                )
                .join("")}</div>`
            : ""
        }`;
    },
    world(c) {
      const site = c.sites.find((s) => s.id === S.site);
      return `${kicker(c)}<h2>${esc(c.title)}</h2>
        <div class="wm-stat"><strong>≈&nbsp;${esc(S.data.company.colleagues.replace("~", ""))}</strong><span>colleagues worldwide</span></div>
        <p class="wm-lead">${esc(c.lead)}</p>
        <h3>Explore locations</h3>
        <div class="wm-sites">${c.sites
          .map(
            (s) => `<button type="button" class="wm-site${s.id === S.site ? " is-on" : ""}${s.hq ? " is-hq" : ""}" data-site="${s.id}">
              <strong>${esc(s.name)}</strong><span>${esc(s.country)}${s.hq ? " · headquarters" : ""}</span></button>`
          )
          .join("")}</div>
        ${
          site
            ? `<div class="wm-site-detail"><p class="wm-site-name">${esc(site.name)} <small>${esc(site.country)}</small></p>
              <p>${esc(site.what)}</p>
              ${site.layers ? `<div class="wm-flow">${site.layers.map((l) => `<span>${esc(l)}</span>`).join("<i>→</i>")}</div>` : ""}</div>`
            : `<p class="wm-muted">Pick a location — on the globe or here.</p>`
        }`;
    },
    people(c) {
      const node = c.nodes.find((n) => n.id === S.node);
      return `${kicker(c)}<h2>${esc(c.title)}</h2>
        <p class="wm-lead">${esc(c.lead)}</p>
        <div class="wm-nodes">${c.nodes
          .map(
            (n) => `<button type="button" class="wm-node${n.id === S.node ? " is-on" : ""}" data-node="${n.id}">
              ${esc(n.name)}</button>`
          )
          .join("")}</div>
        <p class="wm-node-what">${node ? `<strong>${esc(node.name)}</strong> ${esc(node.what)}` : "Tap a group to see what it does."}</p>
`;
    },
    you(c) {
      return `${kicker(c)}<h2>${esc(c.title)}</h2>
        <p class="wm-lead">${esc(c.lead)}</p>
        <div class="wm-choices">${c.choices
          .map((o) => `<button type="button" class="wm-choice${o === S.choice ? " is-on" : ""}" data-choice="${o.id}" aria-pressed="${o === S.choice}">${esc(o.name)}</button>`)
          .join("")}</div>
        ${
          S.choice
            ? `<p class="wm-choice-line">${esc(S.choice.line)}</p>
        <ol class="wm-chain">${S.choice.chain
          .map((l) => `<li><small>${esc(l.level)}</small><strong>${esc(l.name)}</strong></li>`)
          .join("")}</ol>`
            : ""
        }`;
    },
  };

  function renderPanel() {
    const id = S.active;
    if (!id) {
      els.panel.classList.remove("is-show");
      els.panel.inert = false;
      return;
    }
    const c = comp(id);
    els.panel.dataset.part = id;
    const body = PANELS[id](c);
    els.panel.innerHTML = `<div class="wm-panel-body">${body}</div>${navFooter(id)}`;
    const hub = id === "technology" && uniOn();
    els.panel.classList.toggle("is-show", (id !== "you" || S.youStage >= 4) && !hub);
    els.panel.inert = hub;
    if (id === "you") {
      els.youCard.innerHTML = S.choice ? `<strong>You</strong><span class="l2">${esc(S.choice.short)}</span>` : "";
    }
    wirePanel(id);
  }

  function wirePanel(id) {
    const P = els.panel;
    P.querySelectorAll("[data-nav]").forEach((b) =>
      b.addEventListener("click", () => goStep(ORDER.indexOf(S.active) + Number(b.dataset.nav)))
    );
    if (id === "science") {
      P.querySelectorAll(".wm-big-step[data-ride]").forEach((b) => b.addEventListener("click", () => enterRide(b.dataset.ride)));
    }
    if (id === "impact") {
      P.querySelectorAll("[data-area]").forEach((li) => {
        const on = () => (S.area = Number(li.dataset.area));
        li.addEventListener("mouseenter", on);
        li.addEventListener("focus", on);
        li.addEventListener("mouseleave", () => (S.area = -1));
      });
    }
    if (id === "technology") {
      P.querySelector(".wm-uni-return")?.addEventListener("click", () => {
        S.uniText = false;
        renderPanel();
        setHint();
      });
      P.querySelectorAll("[data-ride]").forEach((b) =>
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          enterRide(b.dataset.ride, b.dataset.track);
        })
      );
      P.querySelectorAll(".wm-chamber.is-beyond").forEach((card) =>
        card.querySelector(".wm-deep-btn").addEventListener("click", (e) => {
          const d = card.querySelector(".wm-deeper");
          d.hidden = !d.hidden;
          e.currentTarget.textContent = d.hidden ? "Explain deeper" : "Keep it simple";
          e.currentTarget.setAttribute("aria-expanded", String(!d.hidden));
        })
      );
      P.querySelectorAll(".wm-chamber:not(.is-beyond)").forEach((card) => {
        const on = () => {
          S.chamber = Number(card.dataset.ch);
          P.querySelectorAll(".wm-chamber").forEach((c) => c.classList.toggle("is-on", c === card));
        };
        card.addEventListener("mouseenter", on);
        card.addEventListener("focus", on);
        card.addEventListener("click", () => {
          on();
          enterRide(Number(card.dataset.ch) === 1 ? "ms" : "lc");
        });
        card.querySelector(".wm-deep-btn")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const d = card.querySelector(".wm-deeper");
          d.hidden = !d.hidden;
          e.currentTarget.textContent = d.hidden ? "Explain deeper" : "Keep it simple";
          e.currentTarget.setAttribute("aria-expanded", String(!d.hidden));
          on();
        });
      });
    }
    if (id === "world") {
      P.querySelectorAll("[data-site]").forEach((b) => b.addEventListener("click", () => pickSite(b.dataset.site)));
    }
    if (id === "you") {
      P.querySelectorAll("[data-choice]").forEach((b) => b.addEventListener("click", () => pickChoice(b.dataset.choice)));
    }
    if (id === "people") {
      P.querySelectorAll("[data-node]").forEach((b) => {
        b.addEventListener("mouseenter", () => pickNode(b.dataset.node, true));
        b.addEventListener("click", () => pickNode(b.dataset.node));
      });
    }
  }

  function pickSite(id) {
    const s = comp("world").sites.find((x) => x.id === id);
    if (!s) return;
    S.site = id;
    S.globeTarget = Math.PI / 2 + s.lon * DEG + S.yaw;
    renderPanel();
  }

  function pickChoice(id) {
    S.choice = comp("you").choices.find((x) => x.id === id) || null;
    S.chainT = 0;
    renderPanel();
    els.panel.querySelector(".wm-chain")?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }

  function pickNode(id, soft) {
    if (S.node === id && soft) return;
    S.node = id;
    const what = els.panel.querySelector(".wm-node-what");
    const n = comp("people").nodes.find((x) => x.id === id);
    if (what && n) what.innerHTML = `<strong>${esc(n.name)}</strong> ${esc(n.what)}`;
    els.panel.querySelectorAll(".wm-node").forEach((b) => b.classList.toggle("is-on", b.dataset.node === id));
  }

  /* ---------- navigation ---------- */

  function setHint() {
    const key = uniOn()
      ? "universe"
      : S.active
      ? ["world", "people", "you"].includes(S.active) || S.level > 1
        ? "deep"
        : "active"
      : "overview";
    els.hint.textContent = S.finale ? "" : HINTS[key];
    root.classList.toggle("is-active", !!S.active);
    root.classList.toggle("is-universe", uniOn());
    root.classList.toggle("is-finale", S.finale);
    els.rail.querySelectorAll(".wm-rail-btn").forEach((b) => {
      const i = Number(b.dataset.step);
      b.classList.toggle("is-on", S.finale ? i === 6 : ORDER[i] === S.active);
    });
  }

  function hideIntro() {
    if (!S.intro) return;
    S.intro = false;
    els.intro.classList.add("is-gone");
  }

  function select(id) {
    hideIntro();
    if (S.finale) leaveFinale();
    if (S.active === id && id === "technology" && uniOn()) {
      /* the hub has its own depth; re-selecting the chapter keeps it */
    } else if (S.active === id) {
      if (["science", "impact", "technology"].includes(id)) {
        S.level = S.level > 1 ? 1 : 2;
        if (id === "technology" && S.level > 1 && S.chamber < 0) S.chamber = 0;
        renderPanel();
      }
    } else {
      if (S.active === "technology") S.uni?.leave();
      S.active = id;
      S.uniText = reduce;
      S.level = 1;
      S.chamber = -1;
      S.site = null;
      S.node = null;
      S.area = -1;
      S.globeTarget = null;
      S.youT = 0;
      S.youStage = 0;
      S.choice = null;
      S.chainT = 0;
      delete root.dataset.you;
      renderPanel();
    }
    S.hover = null;
    setHint();
  }

  function overview() {
    if (S.finale) leaveFinale();
    if (S.active === "technology") S.uni?.leave();
    S.active = null;
    S.level = 1;
    S.globeTarget = null;
    renderPanel();
    setHint();
  }

  function goStep(i) {
    hideIntro();
    if (i < 0) return overview();
    if (i >= ORDER.length) return enterFinale();
    select(ORDER[i]);
  }

  function enterOpening() {
    if (!opEls.box) return;
    leaveRide();
    if (S.finale) leaveFinale();
    S.active = null;
    S.level = 1;
    S.hover = null;
    S.globeTarget = null;
    renderPanel();
    setHint();
    startOpening();
  }

  function step(dir) {
    if (S.finale) {
      if (dir < 0) goStep(ORDER.length - 1);
      return;
    }
    const i = S.active ? ORDER.indexOf(S.active) : -1;
    goStep(i + dir);
  }

  function enterFinale() {
    leaveRide();
    S.active = null;
    S.finale = true;
    S.finaleShown = false;
    renderPanel();
    setHint();
  }

  function showFinale() {
    S.finaleShown = true;
    els.finale.hidden = false;
    requestAnimationFrame(() => els.finale.classList.add("is-show"));
    const orb = els.finale.querySelector(".wm-end-orb");
    if (!S.endOrb && window.iraGlobe?.create && orb) {
      S.endOrb = window.iraGlobe.create(orb, {
        palette: "light",
        count: 220,
        idle: 0.9,
        peak: 1,
        radius: 0.38,
        centerY: 0.5,
        minScale: 0.6,
        spin: 0.3,
      });
    }
    S.endOrb?.start();
    S.endOrb?.setThinking(true);
    setTimeout(() => S.endOrb?.setThinking(false), 1200);
  }

  function leaveFinale() {
    S.finale = false;
    S.finaleShown = false;
    els.finale.classList.remove("is-show");
    els.finale.hidden = true;
  }

  function buildFinale() {
    els.finale.querySelector(".wm-end-line").textContent = S.data.finale.line;
    els.finale.querySelector(".wm-end-sub").textContent = S.data.finale.sub;
  }

  /* ---------- input ---------- */

  const coarse = window.matchMedia("(hover: none)").matches;

  function onMove(e) {
    const r = canvas.getBoundingClientRect();
    S.mx = ((e.clientX - r.left) / r.width) * 2 - 1;
    S.my = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (coarse && e.pointerType === "mouse") return;
    S.px = e.clientX - r.left;
    S.py = e.clientY - r.top;
    if (S.opening || S.intro || S.finale) return;
    if (uniOn()) return S.uni.move(S.px, S.py);
    const hit = hitTest(e.clientX - r.left, e.clientY - r.top);
    if (!S.active) S.hover = hit;
    canvas.style.cursor = hit ? "pointer" : "default";
  }

  function hitTest(x, y) {
    if (S.assemble < 0.8) return null;
    let best = null;
    let bd = 1;
    ORDER.forEach((id) => {
      const p = S.proj[id];
      if (!p || S.fx[id].a < 0.05) return;
      const [hx, hy] = LAYOUT[id].hit;
      const grow = id === "world" || id === "people" ? 1 + S.fx[id].open * 1.7 : 1;
      const dx = (x - p.x) / (hx * p.s * grow);
      const dy = (y - p.y) / (hy * p.s * grow);
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = id;
      }
    });
    return best;
  }

  function onClick(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (S.opening) {
      if (!reduce) OP.ripples.push({ x, y, t: 0 });
      return;
    }
    if (uniOn()) return S.uni.click(x, y);
    const hit = hitTest(x, y);
    if (S.intro) {
      hideIntro();
      if (hit) select(hit);
      return;
    }
    if (S.finale) return;
    if (hit) select(hit);
    else if (S.active) overview();
  }

  function onWheel(e) {
    if (S.opening) return e.preventDefault();
    const inPanel = e.target.closest(".wm-panel, .wm-sources, .wm-uni-copy");
    if (inPanel && inPanel.scrollHeight > inPanel.clientHeight + 2) return;
    e.preventDefault();
    const now = performance.now();
    // After the prologue hands over, ignore any scroll gesture already under way (including momentum) until it pauses.
    if (now < OP.quietUntil) {
      OP.quietUntil = Math.max(OP.quietUntil, now + 320);
      S.wheelAcc = 0;
      return;
    }
    S.wheelAcc += e.deltaY;
    if (now < S.wheelLock) return;
    if (Math.abs(S.wheelAcc) > 40) {
      step(S.wheelAcc > 0 ? 1 : -1);
      S.wheelAcc = 0;
      S.wheelLock = now + 900;
    }
  }

  function onKey(e) {
    if (!S.open || S.ride) return;
    if (S.opening) {
      // Staff shortcut: there is no on-screen skip.
      if (e.key === "Escape") {
        e.preventDefault();
        endOpening();
      }
      return;
    }
    if (uniOn() && els.sources.hidden && S.uni.key(e)) {
      e.preventDefault();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (!els.sources.hidden) els.sources.hidden = true;
      else if (S.finale) goStep(ORDER.length - 1);
      else if (S.active === "technology" && S.uni && S.uniText && !reduce) {
        S.uniText = false;
        renderPanel();
        setHint();
      }
      else if (S.active) overview();
      else close();
    } else if (["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) && !e.target.closest("input, textarea")) {
      e.preventDefault();
      step(1);
    } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key) && !e.target.closest("input, textarea")) {
      e.preventDefault();
      step(-1);
    }
  }

  function resize() {
    const r = root.getBoundingClientRect();
    // The prologue redraws hundreds of glowing particles every frame; full Retina resolution costs more than it shows.
    S.dpr = Math.min(window.devicePixelRatio || 1, S.opening ? 1.25 : 2);
    S.w = Math.max(1, r.width);
    S.h = Math.max(1, r.height);
    S.narrow = S.w < 900;
    S.unit = Math.min(S.w, S.h) * (S.narrow ? 0.12 : 0.15);
    canvas.width = Math.round(S.w * S.dpr);
    canvas.height = Math.round(S.h * S.dpr);
  }

  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", () => {
    S.px = -9999;
    S.py = -9999;
    S.hover = null;
    S.mx = 0;
    S.my = 0;
  });
  canvas.addEventListener("click", onClick);
  root.addEventListener("wheel", onWheel, { passive: false });
  root.addEventListener(
    "touchstart",
    (e) => {
      S.touchY = e.touches[0]?.clientY ?? null;
    },
    { passive: true }
  );
  root.addEventListener(
    "touchend",
    (e) => {
      if (S.opening) {
        S.touchY = null;
        return;
      }
      if (S.touchY === null || e.target.closest(".wm-panel, .wm-uni-area")) return;
      const dy = S.touchY - (e.changedTouches[0]?.clientY ?? S.touchY);
      if (Math.abs(dy) > 50) step(dy > 0 ? 1 : -1);
      S.touchY = null;
    },
    { passive: true }
  );
  document.addEventListener("keydown", onKey);
  window.addEventListener("resize", () => {
    if (S.open) resize();
  });
  $(".wm-close").addEventListener("click", () => close());
  $(".wm-begin").addEventListener("click", () => goStep(0));
  $(".wm-free").addEventListener("click", () => {
    hideIntro();
    setHint();
  });
  $(".wm-replay").addEventListener("click", () => {
    leaveFinale();
    S.assemble = 0;
    goStep(0);
  });
  $(".wm-end-done").addEventListener("click", () => close());
  $(".wm-src-btn").addEventListener("click", () => (els.sources.hidden = !els.sources.hidden));
  els.sources.querySelector(".wm-sources-close").addEventListener("click", () => (els.sources.hidden = true));

  const themeBtn = $(".wm-theme-toggle");
  function setBrandTheme(on) {
    S.brand = !!on;
    applyPalette(S.brand);
    root.classList.toggle("is-brand", S.brand);
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", S.brand ? "true" : "false");
      const label = themeBtn.querySelector(".wm-theme-toggle-text");
      if (label) label.textContent = S.brand ? "Brand on" : "Brand";
      themeBtn.title = S.brand ? "Switch to night colors" : "Waters brand colors";
    }
    if (S.data) {
      renderPanel();
      S.uni?.setData(comp("technology"), S.data.company.divisions);
    }
  }
  if (themeBtn) {
    themeBtn.addEventListener("click", () => setBrandTheme(!S.brand));
  }

  /* ---------- open / close ---------- */

  async function load() {
    if (S.data) return;
    const res = await fetch("/api/waters");
    if (!res.ok) throw new Error(`Waters story: ${res.status}`);
    S.data = await res.json();
    buildLabels();
    buildFinale();
    makeUniverse();
    S.uni?.setData(comp("technology"), S.data.company.divisions);
    setHint();
  }

  /* Every visitor starts from a clean state. Call after load() has resolved. */
  function open(opts = {}) {
    if (S.open) return;
    S.opts = opts;
    S.uni?.leave();
    S.uniK = 0;
    root.hidden = false;
    document.body.classList.add("wm-lock");
    S.open = true;
    setBrandTheme(false);
    S.intro = true;
    S.finale = false;
    S.active = null;
    S.hover = null;
    S.assemble = 0;
    S.closing = 0;
    S.last = 0;
    leaveRide();
    els.intro.classList.remove("is-gone");
    leaveFinale();
    renderPanel();
    resize();
    root.classList.remove("is-opening");
    S.opening = false;
    if (opts.opening !== false && opEls.box) {
      startOpening();
      cancelAnimationFrame(S.raf);
      S.raf = requestAnimationFrame(frame);
    }
    requestAnimationFrame(() => root.classList.add("is-open"));
    setHint();
    if (S.opening) return;
    cancelAnimationFrame(S.raf);
    S.raf = requestAnimationFrame(frame);
    $(".wm-begin").focus({ preventScroll: true });
  }

  function close() {
    if (!S.open) return;
    S.open = false;
    cancelAnimationFrame(S.raf);
    leaveRide();
    els.intro.classList.add("is-gone");
    S.opening = false;
    root.classList.remove("is-open", "is-ride", "is-active", "is-finale", "is-opening");
    document.body.classList.remove("wm-lock");
    els.sources.hidden = true;
    setTimeout(() => {
      if (!S.open) root.hidden = true;
    }, 450);
    S.opts.onClose?.();
  }

  window.watersMachine = { load, open, close };

})();
