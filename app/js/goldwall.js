/* Kinetic gold wall: 16 x 10 polished plates that tilt in traveling waves.
   Built for the app's GOLD mode (key G or ?wall). */

const COLS = 16;
const ROWS = 10;

const SCENES = [
  {
    key: "ripple",
    name: "Ripple",
    dur: 7.2,
    amp: [0.82, 1.14],
    phase: (r, c, n) => {
      const u = (COLS - 1 - c) / (COLS - 1);
      const v = (ROWS - 1 - r) / (ROWS - 1);
      return (u * 0.5 + v * 0.62) * 5.9 + n * 0.26;
    },
  },
  {
    key: "sweep",
    name: "Sweep",
    dur: 5.4,
    amp: [0.8, 1.08],
    phase: (r, c, n) => ((COLS - 1 - c) / (COLS - 1)) * 4.5 + (r / (ROWS - 1)) * 0.45 + n * 0.18,
  },
  {
    key: "shimmer",
    name: "Shimmer",
    dur: 4.6,
    vary: 0.44,
    amp: [0.52, 1.12],
    phase: (r, c, n) => n * 4.2,
  },
  {
    key: "roll",
    name: "Roll",
    dur: 6.4,
    amp: [0.88, 1.18],
    phase: (r, c, n) => {
      const u = (ROWS - 1 - r) / (ROWS - 1);
      const v = (COLS - 1 - c) / (COLS - 1);
      return u * 5.4 + v * 0.8 + n * 0.18;
    },
  },
];

function hash(r, c, salt) {
  const v = Math.sin((c + 1) * 12.9898 + (r + 1) * 78.233 + (salt + 1) * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

function tone(r, c) {
  const light = 1 - ((c / (COLS - 1)) * 0.42 + (r / (ROWS - 1)) * 0.58);
  const v = hash(r, c, 1) * 0.72 + light * 0.28;
  if (v > 0.9) return 0;
  if (v > 0.73) return 4;
  if (v > 0.52) return 1;
  if (v > 0.28) return 2;
  return 3;
}

const prefersReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export class GoldWall {
  constructor(mount, { onMeta } = {}) {
    this.mount = mount;
    this.onMeta = onMeta || (() => {});
    this.tiles = [];
    this.index = 0;
    this.built = false;
    this.started = false;
    this.userPaused = false;
    this._raf = 0;
    this._stirred = new Set();

    this.mount.addEventListener("click", () => this.next());
    this.mount.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      this.next();
    });
    this.mount.addEventListener("pointermove", (event) => this._point(event));
    this.mount.addEventListener("pointerleave", () => this._clearStir());
    this.mount.addEventListener("pointercancel", () => this._clearStir());
    document.addEventListener("visibilitychange", () => this._syncPaused());
  }

  _build() {
    const fragment = document.createDocumentFragment();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const el = document.createElement("div");
        el.className = "kw-tile";
        el.dataset.tone = String(tone(r, c));
        const pivot = document.createElement("div");
        pivot.className = "kw-pivot";
        const flap = document.createElement("div");
        flap.className = "kw-flap";
        const front = document.createElement("div");
        front.className = "kw-front";
        flap.appendChild(front);
        pivot.appendChild(flap);
        el.appendChild(pivot);
        fragment.appendChild(el);
        this.tiles.push({ el, r, c, n: hash(r, c, 0) });
      }
    }
    this.mount.appendChild(fragment);
    this.built = true;
  }

  start() {
    if (!this.built) this._build();
    if (this.started) return;
    this.started = true;
    this.mount.hidden = false;
    this._apply(this.index);
    this._syncPaused();
  }

  stop() {
    if (!this.started) return;
    this.started = false;
    this.userPaused = false;
    this._clearStir();
    this.mount.hidden = true;
    this._syncPaused();
  }

  get paused() {
    return this.userPaused;
  }

  setPaused(on) {
    this.userPaused = !!on;
    if (this.userPaused) this._clearStir();
    this._syncPaused();
  }

  next() {
    if (!this.started) return;
    this._apply((this.index + 1) % SCENES.length);
  }

  prev() {
    if (!this.started) return;
    this._apply((this.index + SCENES.length - 1) % SCENES.length);
  }

  _apply(nextIndex) {
    const scene = SCENES[nextIndex];
    this.index = nextIndex;
    const mount = this.mount;
    mount.classList.add("is-reset");
    mount.dataset.scene = scene.key;
    for (const tile of this.tiles) {
      const { r, c, n, el } = tile;
      const phase = scene.phase(r, c, n);
      const dur = scene.vary
        ? scene.dur * (1 - scene.vary / 2 + hash(r, c, 7) * scene.vary)
        : scene.dur;
      const amp = scene.amp[0] + hash(r, c, 4 + nextIndex) * (scene.amp[1] - scene.amp[0]);
      const lit = hash(r, c, 30 + nextIndex) > 0.81;
      const fx = lit ? 12 + hash(r, c, 40 + nextIndex) * 16 : -10 + hash(r, c, 50 + nextIndex) * 15;
      const fy = -11 + hash(r, c, 60 + nextIndex) * 26;
      el.style.setProperty("--wd", `${(-phase).toFixed(2)}s`);
      el.style.setProperty("--dur", `${dur.toFixed(2)}s`);
      el.style.setProperty("--amp", amp.toFixed(3));
      el.style.setProperty("--fx", `${fx.toFixed(1)}deg`);
      el.style.setProperty("--fy", `${fy.toFixed(1)}deg`);
      el.classList.toggle("is-flash", lit);
    }
    const number = String(nextIndex + 1).padStart(2, "0");
    const total = String(SCENES.length).padStart(2, "0");
    mount.setAttribute("aria-label", `Kinetic gold tile wall, ${scene.name} wave. Activate for the next wave.`);
    this.onMeta({ name: scene.name, number, total });
    void mount.offsetWidth;
    mount.classList.remove("is-reset");
  }

  _syncPaused() {
    this.mount.classList.toggle("is-paused", !this.started || document.hidden || this.userPaused);
  }

  _point(event) {
    if (!this.started || event.pointerType === "touch" || prefersReduced()) return;
    this._px = event.clientX;
    this._py = event.clientY;
    if (!this._raf) this._raf = window.requestAnimationFrame(() => this._stir());
  }

  _relax(tile) {
    tile.el.style.setProperty("--stir-y", "0deg");
    tile.el.style.setProperty("--stir-x", "0deg");
    tile.el.style.setProperty("--stir-flash", "0");
    tile.el.classList.remove("is-stirred");
  }

  _stir() {
    this._raf = 0;
    const rect = this.mount.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const fc = ((this._px - rect.left) / rect.width) * COLS - 0.5;
    const fr = ((this._py - rect.top) / rect.height) * ROWS - 0.5;
    const RADIUS = 3;
    const next = new Set();
    for (const tile of this.tiles) {
      const dx = tile.c - fc;
      const dy = tile.r - fr;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= RADIUS) continue;
      const strength = (1 - dist / RADIUS) ** 2;
      const sy = Math.max(-1, Math.min(1, dx / 1.5)) * 17 * strength;
      const sx = Math.max(-1, Math.min(1, -dy / 1.5)) * 11 * strength;
      tile.el.style.setProperty("--stir-y", `${sy.toFixed(1)}deg`);
      tile.el.style.setProperty("--stir-x", `${sx.toFixed(1)}deg`);
      tile.el.style.setProperty("--stir-flash", (0.18 + strength * 0.7).toFixed(2));
      tile.el.classList.add("is-stirred");
      next.add(tile);
    }
    for (const tile of this._stirred) {
      if (!next.has(tile)) this._relax(tile);
    }
    this._stirred = next;
    this.mount.classList.toggle("is-stirring", next.size > 0);
  }

  _clearStir() {
    if (this._raf) {
      window.cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    for (const tile of this._stirred) this._relax(tile);
    this._stirred.clear();
    this.mount.classList.remove("is-stirring");
  }
}
