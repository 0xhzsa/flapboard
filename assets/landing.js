// Landing page behaviour. The console and the phone remote reuse the real
// display engine and slide builders from ../app so the page never drifts from
// the product it describes.

import { Board } from "../app/js/board.js";
import { sound } from "../app/js/sound.js";
import { clockSlide, departuresSlide, eventsSlide, messageSlide } from "../app/js/slides.js";
import { CHARS } from "../app/js/charset.js";

sound.enabled = false; // a landing page has no business making noise

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const reducedMotion = () => motionQuery.matches;
const statusEl = document.getElementById("liveStatus");

function announce(message) {
  if (!statusEl) return;
  statusEl.textContent = "";
  window.setTimeout(() => {
    statusEl.textContent = message;
  }, 30);
}

/* ---------- scroll reveal ---------- */

function setupReveal() {
  const items = [...document.querySelectorAll("[data-reveal]")];
  if (!items.length || reducedMotion() || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("js-reveal");
  for (const el of items) {
    const delay = Number(el.dataset.reveal);
    if (delay > 0) el.style.setProperty("--rd", `${delay}ms`);
  }
  const io = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -6% 0px", threshold: 0.08 }
  );
  for (const el of items) io.observe(el);
}

/* ---------- copy buttons ---------- */

function legacyCopy(text) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (e) {
    ok = false;
  }
  area.remove();
  return ok;
}

function setupCopyButtons() {
  for (const btn of document.querySelectorAll(".copy-btn[data-copy]")) {
    const label = btn.querySelector(".copy-text");
    let timer = 0;
    btn.addEventListener("click", async () => {
      const text = btn.dataset.copy || "";
      let ok = false;
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch (e) {
        ok = legacyCopy(text);
      }
      if (label) label.textContent = ok ? "Copied" : "Copy failed";
      btn.classList.toggle("is-copied", ok);
      announce(ok ? `Copied: ${text}` : `Could not copy. The command is ${text}`);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (label) label.textContent = "Copy";
        btn.classList.remove("is-copied");
      }, 2000);
    });
  }
}

/* ---------- phone remote demo ---------- */

function setupRemote() {
  const host = document.getElementById("remoteFlaps");
  if (!host) return;
  const initial = ["T", "A", "P", " ", "M", "E"];
  const labelFor = (ch) => (ch === " " ? "Blank flap. Activate to flip." : `Letter ${ch}. Activate to flip.`);

  const flip = async (btn) => {
    if (btn.dataset.busy === "1") return;
    const glyph = btn.querySelector("i");
    const current = glyph.textContent || " ";
    const next = CHARS[(CHARS.indexOf(current) + 1) % CHARS.length];
    const apply = () => {
      glyph.textContent = next === " " ? "" : next;
      btn.dataset.letter = next;
      btn.setAttribute("aria-label", labelFor(next));
    };
    if (reducedMotion() || typeof btn.animate !== "function") {
      apply();
      return;
    }
    btn.dataset.busy = "1";
    try {
      await btn.animate(
        [{ transform: "rotateX(0deg)" }, { transform: "rotateX(-88deg)" }],
        { duration: 130, easing: "cubic-bezier(0.4, 0, 0.8, 0.6)" }
      ).finished;
      apply();
      await btn.animate(
        [{ transform: "rotateX(88deg)" }, { transform: "rotateX(0deg)" }],
        { duration: 190, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }
      ).finished;
    } catch (e) {
      apply();
    }
    btn.dataset.busy = "0";
  };

  for (const ch of initial) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mini-flap";
    btn.dataset.letter = ch;
    btn.setAttribute("aria-label", labelFor(ch));
    const glyph = document.createElement("i");
    glyph.textContent = ch === " " ? "" : ch;
    btn.appendChild(glyph);
    btn.addEventListener("click", () => flip(btn));
    host.appendChild(btn);
  }
}

/* ---------- kinetic gold wall ---------- */

const WALL_COLS = 16;
const WALL_ROWS = 10;

const WALL_SCENES = [
  {
    key: "ripple",
    name: "Ripple",
    dur: 7.2,
    amp: [0.82, 1.14],
    phase: (r, c, n) => {
      const u = (WALL_COLS - 1 - c) / (WALL_COLS - 1);
      const v = (WALL_ROWS - 1 - r) / (WALL_ROWS - 1);
      return (u * 0.5 + v * 0.62) * 5.9 + n * 0.26;
    },
  },
  {
    key: "sweep",
    name: "Sweep",
    dur: 5.4,
    amp: [0.8, 1.08],
    phase: (r, c, n) => ((WALL_COLS - 1 - c) / (WALL_COLS - 1)) * 4.5 + (r / (WALL_ROWS - 1)) * 0.45 + n * 0.18,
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
      const u = (WALL_ROWS - 1 - r) / (WALL_ROWS - 1);
      const v = (WALL_COLS - 1 - c) / (WALL_COLS - 1);
      return (u * 5.4 + v * 0.8) + n * 0.18;
    },
  },
];

function wallHash(r, c, salt) {
  const v = Math.sin((c + 1) * 12.9898 + (r + 1) * 78.233 + (salt + 1) * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

function wallTone(r, c) {
  const light = 1 - ((c / (WALL_COLS - 1)) * 0.42 + (r / (WALL_ROWS - 1)) * 0.58);
  const v = wallHash(r, c, 1) * 0.72 + light * 0.28;
  if (v > 0.9) return 0;
  if (v > 0.73) return 4;
  if (v > 0.52) return 1;
  if (v > 0.28) return 2;
  return 3;
}

function setupWall() {
  const frame = document.getElementById("kineticWall");
  const grid = document.getElementById("wallGrid");
  if (!frame || !grid) return;

  const nameEl = document.getElementById("wallName");
  const countEl = document.getElementById("wallCount");
  const tiles = [];
  const fragment = document.createDocumentFragment();

  for (let r = 0; r < WALL_ROWS; r++) {
    for (let c = 0; c < WALL_COLS; c++) {
      const el = document.createElement("div");
      el.className = "kw-tile";
      el.dataset.tone = String(wallTone(r, c));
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
      tiles.push({ el, r, c, n: wallHash(r, c, 0) });
    }
  }

  let index = 0;
  let inView = true;

  const syncPaused = () => {
    grid.classList.toggle("is-paused", !inView || document.hidden);
  };

  const updateMeta = () => {
    const scene = WALL_SCENES[index];
    if (nameEl) nameEl.textContent = scene.name;
    if (countEl) countEl.textContent = String(index + 1).padStart(2, "0");
    frame.setAttribute("aria-label", `Kinetic gold tile wall, ${scene.name} wave. Activate for the next wave.`);
  };

  const applyScene = (nextIndex, { restart = false } = {}) => {
    const scene = WALL_SCENES[nextIndex];
    index = nextIndex;
    if (restart) grid.classList.add("is-reset");
    grid.dataset.scene = scene.key;
    for (const tile of tiles) {
      const { r, c, n, el } = tile;
      const phase = scene.phase(r, c, n);
      const dur = scene.vary
        ? scene.dur * (1 - scene.vary / 2 + wallHash(r, c, 7) * scene.vary)
        : scene.dur;
      const amp = scene.amp[0] + wallHash(r, c, 4 + nextIndex) * (scene.amp[1] - scene.amp[0]);
      const lit = wallHash(r, c, 30 + nextIndex) > 0.81;
      const fx = lit
        ? 12 + wallHash(r, c, 40 + nextIndex) * 16
        : -10 + wallHash(r, c, 50 + nextIndex) * 15;
      const fy = -11 + wallHash(r, c, 60 + nextIndex) * 26;
      el.style.setProperty("--wd", `${(-phase).toFixed(2)}s`);
      el.style.setProperty("--dur", `${dur.toFixed(2)}s`);
      el.style.setProperty("--amp", amp.toFixed(3));
      el.style.setProperty("--fx", `${fx.toFixed(1)}deg`);
      el.style.setProperty("--fy", `${fy.toFixed(1)}deg`);
      el.classList.toggle("is-flash", lit);
    }
    updateMeta();
    if (restart) {
      void grid.offsetWidth;
      grid.classList.remove("is-reset");
    }
  };

  grid.appendChild(fragment);
  applyScene(0);
  frame.classList.add("is-ready");

  const advance = () => {
    applyScene((index + 1) % WALL_SCENES.length, { restart: true });
    announce(`${WALL_SCENES[index].name} wave`);
  };

  frame.addEventListener("click", advance);
  frame.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    advance();
  });

  // pointer stir, fine pointers only
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (finePointer && !reducedMotion()) {
    const stirred = new Set();
    const RADIUS = 3;
    let raf = 0;
    let pointerX = 0;
    let pointerY = 0;

    const relax = (tile) => {
      tile.el.style.setProperty("--stir-y", "0deg");
      tile.el.style.setProperty("--stir-x", "0deg");
      tile.el.style.setProperty("--stir-flash", "0");
      tile.el.classList.remove("is-stirred");
    };

    const applyStir = () => {
      raf = 0;
      const rect = grid.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const fc = ((pointerX - rect.left) / rect.width) * WALL_COLS - 0.5;
      const fr = ((pointerY - rect.top) / rect.height) * WALL_ROWS - 0.5;
      const next = new Set();
      for (const tile of tiles) {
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
      for (const tile of stirred) {
        if (next.has(tile)) continue;
        relax(tile);
      }
      stirred.clear();
      for (const tile of next) stirred.add(tile);
      grid.classList.toggle("is-stirring", next.size > 0);
    };

    frame.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!raf) raf = window.requestAnimationFrame(applyStir);
    });

    const clearStir = () => {
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
      for (const tile of stirred) relax(tile);
      stirred.clear();
      grid.classList.remove("is-stirring");
    };
    frame.addEventListener("pointerleave", clearStir);
    frame.addEventListener("pointercancel", clearStir);
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          inView = entry.isIntersecting;
          syncPaused();
        }
      },
      { threshold: 0.12 }
    ).observe(frame);
  }

  document.addEventListener("visibilitychange", syncPaused);
  syncPaused();
}

/* ---------- live board console ---------- */

function setupLiveBoard() {
  const root = document.getElementById("liveBoard");
  if (!root) return;
  const stage = document.getElementById("liveStage");
  const tabs = [...document.querySelectorAll(".console-tab[data-slide]")];

  const FLIGHTS = [
    "07:25|LONDON|BA842|ON TIME",
    "08:10|PARIS|AF1516|BOARDING",
    "09:45|NEW YORK|KL622|DELAYED",
    "11:30|TOKYO|JL432|ON TIME",
    "13:05|BERLIN|SK506|CANCELLED",
  ];
  const EVENTS = ["FRIDAY DJ SETS", "QUIZ NIGHT WEDNESDAYS", "TITLE FIGHT SATURDAY"];
  const SLIDES = {
    clock: { label: "the clock", slide: () => clockSlide(new Date(), { units: "F", city: "" }) },
    departures: { label: "the departures board", slide: () => departuresSlide(FLIGHTS) },
    events: { label: "what's on", slide: () => eventsSlide(EVENTS, new Date()) },
    words: { label: "your own words", slide: () => messageSlide("SET IT ONCE|IT FLIPS ALL DAY").grid },
  };
  const ORDER = ["clock", "departures", "events", "words"];

  const board = new Board(root, { inset: { w: 20, h: 20 } });
  const reduced = reducedMotion();
  board.stepMs = reduced ? 1 : 46;
  board.maxSteps = reduced ? 1 : 5;
  board.stagger = 18;
  board.animate = !reduced;

  let current = "";
  let booted = false;
  let inView = false;
  let autoTimer = 0;
  let autoIndex = 0;
  let holdUntil = 0;

  const setTabs = (key) => {
    for (const tab of tabs) {
      const active = tab.dataset.slide === key;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    }
    const activeTab = tabs.find((tab) => tab.dataset.slide === key);
    if (stage && activeTab) stage.setAttribute("aria-labelledby", activeTab.id);
  };

  const show = (key, { manual = false, instant = false } = {}) => {
    const entry = SLIDES[key];
    if (!entry) return;
    const changed = current !== key;
    current = key;
    autoIndex = ORDER.indexOf(key);
    if (manual) holdUntil = Date.now() + 13000;
    setTabs(key);
    root.setAttribute("aria-label", `Live split-flap board showing ${entry.label}`);
    if (changed || instant) board.show(entry.slide(), { instant });
  };

  const stopAuto = () => {
    window.clearInterval(autoTimer);
    autoTimer = 0;
  };

  const startAuto = () => {
    stopAuto();
    if (reduced) return;
    autoTimer = window.setInterval(() => {
      if (!inView || document.hidden || Date.now() < holdUntil) return;
      show(ORDER[(autoIndex + 1) % ORDER.length]);
    }, 6200);
  };

  const boot = () => {
    if (booted) return;
    booted = true;
    if (reduced) {
      show("clock", { instant: true });
      return;
    }
    setTabs("clock");
    current = "clock";
    autoIndex = 0;
    root.setAttribute("aria-label", "Live split-flap board showing the clock");
    board.boot(SLIDES.clock.slide()).then(() => {
      if (inView) startAuto();
    });
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      if (!booted) boot();
      show(tab.dataset.slide, { manual: true });
    });
  }

  const tablist = tabs[0] && tabs[0].parentElement;
  if (tablist) {
    tablist.addEventListener("keydown", (event) => {
      if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
      const currentIndex = tabs.indexOf(document.activeElement);
      if (currentIndex < 0) return;
      event.preventDefault();
      let nextIndex = currentIndex;
      if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
      if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = tabs.length - 1;
      tabs[nextIndex].focus();
      tabs[nextIndex].click();
    });
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          inView = entry.isIntersecting;
          if (inView) {
            if (!booted) boot();
            else if (!reduced) startAuto();
          } else {
            stopAuto();
          }
        }
      },
      { threshold: 0.2 }
    ).observe(stage || root);
  } else {
    inView = true;
    boot();
  }

  // keep the clock honest while it is the visible slide
  window.setInterval(() => {
    if (!booted || reduced || current !== "clock" || !inView || document.hidden) return;
    board.show(SLIDES.clock.slide());
  }, 15000);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopAuto();
    else if (booted && inView && !reduced) startAuto();
  });
}

setupReveal();
setupCopyButtons();
setupRemote();
setupWall();
setupLiveBoard();
