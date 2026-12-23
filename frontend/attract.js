/* Kiosk front page. An everyday object made of particles looks like one thing, then separates into
   the parts it is made of and re-forms as the next object. A touch anywhere starts the story. */

(function () {
  const root = document.getElementById("attract");
  if (!root) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const canvas = root.querySelector(".at-canvas");
  const ctx = canvas.getContext("2d");
  const subject = root.querySelector(".at-subject");
  const parts = root.querySelector(".at-parts");
  const go = root.querySelector(".at-go");

  const COUNT = 2400;
  const PLAIN = [206, 224, 255];
  const COLORS = [
    [96, 214, 255],
    [170, 128, 255],
    [112, 238, 208],
    [255, 198, 120],
  ];
  const SHARE = [0.44, 0.72, 0.9, 1];
  const PEAK = [1.35, 0.95, 0.7, 0.42];
  const HOLD = 4.8;
  const APART = 4.2;
  const LEAVE = 0.95;
  const TAP_SLOP = 14;

  const rand = Math.random;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (v) => {
    const x = clamp(v, 0, 1);
    return x * x * (3 - 2 * x);
  };
  const gauss = () => (rand() + rand() + rand() + rand() - 2) * 1.1;
  const spin = (r, y) => {
    const a = rand() * TAU;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };

  /* Points are in object space: y up, roughly within a unit sphere. */
  const SHAPES = {
    water() {
      const wall = (y) => 0.56 + 0.13 * y;
      const u = rand();
      if (u < 0.1) return spin(wall(1), 1);
      if (u < 0.17) return spin(wall(-1), -1);
      if (u < 0.45) {
        const y = rand() * 2 - 1;
        return spin(wall(y), y);
      }
      if (u < 0.55) return spin(wall(0.4) * Math.sqrt(rand()), 0.4);
      const y = -0.95 + rand() * 1.35;
      return spin(wall(y) * 0.94 * Math.sqrt(rand()), y);
    },
    medicine() {
      const r = 0.4;
      const half = 0.66;
      let p;
      const u = rand();
      if (u < 0.08) p = spin(r * 1.03, 0);
      else if (u < 0.55) p = spin(r, (rand() * 2 - 1) * half);
      else {
        const c = rand() * 2 - 1;
        p = spin(r * Math.sqrt(1 - c * c), c * r + Math.sign(c) * half);
      }
      const t = 0.95;
      return [p[0] * Math.cos(t) + p[1] * Math.sin(t), p[1] * Math.cos(t) - p[0] * Math.sin(t), p[2]];
    },
    food() {
      const u = rand();
      if (u < 0.03) {
        const k = rand();
        return [0.12 * k * k + gauss() * 0.012, 0.42 + k * 0.42, gauss() * 0.012];
      }
      if (u < 0.09) {
        const k = rand();
        const w = Math.sin(k * Math.PI) * 0.12 * (rand() * 2 - 1);
        return [0.12 + k * 0.42, 0.72 + k * 0.16 + w, w * 0.6];
      }
      const phi = Math.acos(1 - 2 * rand());
      const rho = 0.62 * (1 - 0.82 * Math.cos(phi)) * (rand() < 0.75 ? 1 : Math.cbrt(rand()));
      return spin(rho * Math.sin(phi) * 1.08, rho * Math.cos(phi) + 0.42);
    },
    blood() {
      const s = 1 - 2 * Math.pow(rand(), 0.8);
      const shell = rand() < 0.7 ? 1 : Math.sqrt(rand());
      return spin(0.58 * (1 - s) * Math.sqrt(1 - s * s) * shell, s * 0.95);
    },
  };

  const SUBJECTS = [
    { shape: "water", name: "your water?", parts: ["Water", "Minerals", "Chlorine", "Contaminants"] },
    { shape: "medicine", sway: true, name: "your medicine?", parts: ["Active ingredient", "Fillers", "Coating", "Impurities"] },
    { shape: "food", name: "your food?", parts: ["Water", "Sugars", "Acids", "Residues"] },
    { shape: "blood", name: "a drop of blood?", parts: ["Cells", "Proteins", "Sugars", "Hormones"] },
  ].map((s) => ({ ...s, points: Array.from({ length: COUNT }, SHAPES[s.shape]) }));

  const dots = Array.from({ length: COUNT }, (_, i) => {
    const kind = SHARE.findIndex((s) => i / COUNT < s);
    const gx = clamp(gauss(), -2.4, 2.4);
    return {
      kind,
      peak: [gx * 0.12, Math.exp((-gx * gx) / 1.1) * rand() * PEAK[kind]],
      stiff: 26 + rand() * 34,
      size: 0.6 + rand() * 0.9,
      phase: rand() * TAU,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      tint: 0,
    };
  });

  /* The story's drifting specks, so both screens share one backdrop. */
  const dust = Array.from({ length: 150 }, () => ({
    x: rand(),
    y: rand(),
    rise: 0.004 + rand() * 0.01,
    size: 0.6 + rand() * 1.4,
    phase: rand() * TAU,
  }));

  const V = {
    on: false,
    raf: 0,
    last: 0,
    t: 0,
    cycle: 0,
    index: -1,
    apart: false,
    w: 1,
    h: 1,
    cx: 0,
    cy: 0,
    r: 1,
    down: null,
    leave: null,
  };

  const sprites = [PLAIN, ...COLORS].map(([r, g, b]) => {
    const c = document.createElement("canvas");
    c.width = c.height = 48;
    const g2 = c.getContext("2d");
    const grad = g2.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, `rgba(255,255,255,1)`);
    grad.addColorStop(0.16, `rgba(${r},${g},${b},0.95)`);
    grad.addColorStop(0.42, `rgba(${r},${g},${b},0.22)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    g2.fillStyle = grad;
    g2.fillRect(0, 0, 48, 48);
    return c;
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    V.w = root.clientWidth || window.innerWidth;
    V.h = root.clientHeight || window.innerHeight;
    canvas.width = Math.round(V.w * dpr);
    canvas.height = Math.round(V.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    V.cx = V.w * 0.71;
    V.cy = V.h * 0.5;
    V.r = Math.min(V.w * 0.23, V.h * 0.36);
    placeLabels();
  }

  const peakX = (kind) => (kind - 1.5) * 0.7 * V.r;
  const baseline = () => V.r * 0.72;

  function placeLabels() {
    [...parts.children].forEach((li, i) => {
      li.style.left = `${V.cx + peakX(i)}px`;
      li.style.top = `${V.cy + baseline() + V.r * 0.1}px`;
    });
  }

  function nextSubject() {
    V.index = (V.index + 1) % SUBJECTS.length;
    V.cycle = 0;
    setApart(false);
    const s = SUBJECTS[V.index];
    subject.classList.remove("is-in");
    void subject.offsetWidth;
    subject.textContent = s.name;
    subject.classList.add("is-in");
    parts.innerHTML = s.parts.map((p, i) => `<li style="--c: rgb(${COLORS[i].join(",")}); --i: ${i}">${p}</li>`).join("");
    placeLabels();
  }

  function setApart(on) {
    V.apart = on;
    parts.classList.toggle("is-show", on);
  }

  function stepDots(dt) {
    const { points: pts, sway } = SUBJECTS[V.index];
    // A pill seen end-on is just a circle, so it sways where the round objects turn.
    const yaw = reduce ? 0.5 : sway ? Math.sin(V.t * 0.5) * 0.7 : V.t * 0.35;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(0.24);
    const sp = Math.sin(0.24);
    for (let i = 0; i < COUNT; i += 1) {
      const d = dots[i];
      let tx;
      let ty;
      let tint = 0;
      if (V.apart) {
        tx = peakX(d.kind) + d.peak[0] * V.r;
        ty = baseline() - d.peak[1] * V.r;
        d.depth = 0;
        tint = 1;
      } else {
        const p = pts[i];
        const x = p[0] * cy + p[2] * sy;
        const z = p[2] * cy - p[0] * sy;
        const persp = 4 / (4 - z);
        tx = x * persp * V.r;
        ty = -(p[1] * cp - z * sp) * persp * V.r;
        d.depth = z;
      }
      d.tint += (tint - d.tint) * (1 - Math.exp(-dt * 7));
      const damp = 2 * Math.sqrt(d.stiff) * 0.82;
      d.vx += ((tx - d.x) * d.stiff - d.vx * damp) * dt;
      d.vy += ((ty - d.y) * d.stiff - d.vy * damp) * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
  }

  function paintDust() {
    ctx.fillStyle = "rgb(218, 232, 255)";
    for (const d of dust) {
      const y = 1 - ((1 - d.y + (reduce ? 0 : V.t * d.rise)) % 1);
      ctx.globalAlpha = 0.24 + 0.16 * Math.sin(V.t * 0.8 + d.phase);
      ctx.beginPath();
      ctx.arc(d.x * V.w, y * V.h, d.size, 0, TAU);
      ctx.fill();
    }
  }

  function paint() {
    ctx.clearRect(0, 0, V.w, V.h);
    ctx.globalCompositeOperation = "lighter";
    paintDust();
    const out = V.leave ? clamp((V.t - V.leave.t) / LEAVE, 0, 1) : 0;
    const zoom = 1 + out * out * 7;
    const ox = V.leave ? V.leave.x - V.cx : 0;
    const oy = V.leave ? V.leave.y - V.cy : 0;
    const unit = V.r * 0.034 * (1 + out * 2);
    const fade = 1 - smooth((out - 0.55) / 0.45);
    for (let i = 0; i < COUNT; i += 1) {
      const d = dots[i];
      const x = V.cx + ox + (d.x - ox) * zoom;
      const y = V.cy + oy + (d.y - oy) * zoom;
      const tint = Math.max(d.tint, smooth(out * 3));
      const s = unit * d.size * (1 + tint * (V.apart ? 0.35 : 1.1));
      if (x < -s || y < -s || x > V.w + s || y > V.h + s) continue;
      const a = (0.5 + 0.3 * (d.depth || 0) + 0.12 * Math.sin(V.t * 1.7 + d.phase)) * fade;
      if (tint < 0.98) {
        ctx.globalAlpha = clamp(a * (1 - tint), 0, 1);
        ctx.drawImage(sprites[0], x - s / 2, y - s / 2, s, s);
      }
      if (tint > 0.02) {
        ctx.globalAlpha = clamp((a + 0.25) * tint, 0, 1);
        ctx.drawImage(sprites[d.kind + 1], x - s / 2, y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!V.on) return;
    const dt = V.last ? Math.min(0.033, (now - V.last) / 1000) : 0.016;
    V.last = now;
    V.t += dt;
    if (!V.leave) {
      V.cycle += dt;
      if (!V.apart && V.cycle > HOLD) setApart(true);
      else if (V.apart && V.cycle > HOLD + APART) nextSubject();
    }
    stepDots(dt);
    paint();
    if (V.leave && V.t - V.leave.t > LEAVE) {
      const { done } = V.leave;
      hide();
      done?.();
      return;
    }
    V.raf = requestAnimationFrame(frame);
  }

  function show() {
    cancelAnimationFrame(V.raf);
    root.hidden = false;
    root.classList.remove("is-leaving");
    Object.assign(V, { on: true, last: 0, leave: null, down: null });
    resize();
    nextSubject();
    dots.forEach((d) => {
      const a = rand() * TAU;
      const far = V.r * (1.6 + rand() * 1.6);
      Object.assign(d, { x: Math.cos(a) * far, y: Math.sin(a) * far, vx: 0, vy: 0, tint: 0 });
    });
    V.raf = requestAnimationFrame(frame);
    go.focus({ preventScroll: true });
  }

  function hide() {
    V.on = false;
    cancelAnimationFrame(V.raf);
    root.hidden = true;
  }

  let onStart = null;
  function start(x, y) {
    if (!V.on || V.leave || go.disabled) return;
    setApart(false);
    root.classList.add("is-leaving");
    V.leave = { t: V.t, x, y, done: onStart };
  }

  const at = (e) => {
    const r = root.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  root.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    V.down = { ...at(e), dragged: false };
  });
  root.addEventListener("pointermove", (e) => {
    if (!e.isPrimary || !V.down) return;
    const p = at(e);
    if (Math.hypot(p.x - V.down.x, p.y - V.down.y) > TAP_SLOP) V.down.dragged = true;
  });
  root.addEventListener("pointerup", (e) => {
    if (!e.isPrimary) return;
    const tapped = V.down && !V.down.dragged;
    const p = at(e);
    V.down = null;
    if (tapped) start(p.x, p.y);
  });
  ["pointercancel", "pointerleave"].forEach((type) =>
    root.addEventListener(type, () => {
      V.down = null;
    })
  );
  // Pointer taps already start above; this covers keyboard and assistive activation.
  go.addEventListener("click", () => start(V.cx, V.cy));
  window.addEventListener("resize", () => V.on && resize());

  window.attract = {
    show,
    setReady(ready) {
      go.disabled = !ready;
      go.querySelector("span").textContent = ready ? "Touch to look inside" : "Getting ready…";
    },
    onStart(fn) {
      onStart = fn;
    },
  };
})();
