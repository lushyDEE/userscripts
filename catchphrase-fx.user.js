// ==UserScript==
// @name         Catchphrase FX for AI Chats (xQc fan-made)
// @namespace    https://github.com/lushyDEE/userscripts
// @version      3.4.3
// @description  Type 16 xQc catchphrases in AI chats for multi-stage animations, optional Web Audio SFX, and a smooth Shadow DOM control deck.
// @author       lushy
// @license      MIT
// @noframes
// @match        https://gemini.google.com/*
// @match        https://aistudio.google.com/*
// @match        https://chatgpt.com/*
// @match        https://chat.openai.com/*
// @match        https://claude.ai/*
// @match        https://chat.deepseek.com/*
// @match        https://www.perplexity.ai/*
// @match        https://copilot.microsoft.com/*
// @match        https://venice.ai/*
// @match        https://grok.com/*
// @match        https://x.com/i/grok*
// @match        https://chat.mistral.ai/*
// @match        https://chat.qwen.ai/*
// @match        https://poe.com/*
// @match        https://huggingface.co/chat/*
// @match        https://arena.ai/*
// @match        https://lmarena.ai/*
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  const VERSION = "3.4.3";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const MIRROR_MS = 40;

  const PHRASES = [
    { key: "megacook", group: "AI Arc", label: "Megacook", hint: "Heat plates, steam & thermal gauge", color: "#f97316", words: "mega cook, megacook, megacooking", dur: 4.3 },
    { key: "swarm_it", group: "AI Arc", label: "Swarm it", hint: "Multi-cursor rush & marquee drags", color: "#38bdf8", words: "swarm it, swarm all that, swarm everything", dur: 4.7 },
    { key: "zerg_it", group: "AI Arc", label: "Zerg it", hint: "Creep tendrils & chitin bug rush", color: "#a855f7", words: "zerg it, zerg rush, zerging", dur: 5.1 },
    { key: "let_it_cook", group: "AI Arc", label: "Let it cook", hint: "Chef toque bounce & golden sizzle", color: "#facc15", words: "let it cook, cook mode", dur: 3.9 },
    { key: "dont_overcook", group: "AI Arc", label: "Don't overcook", hint: "Cryo frost, CO2 jets & cool gauge", color: "#7dd3fc", words: "don't overcook, dont overcook, stop overcooking", dur: 3.9 },
    { key: "git_thing", group: "AI Arc", label: "Do the git thing", hint: "Live 3-branch DAG & SHA ticker", color: "#34d399", words: "do the git thing, the git thing", dur: 4.3 },
    { key: "make_no_mistakes", group: "AI Arc", label: "Make no mistakes", hint: "Reticle lock, scan beam & seal", color: "#10b981", words: "make no mistakes, show proof", dur: 3.7 },
    { key: "hallucinate", group: "AI Arc", label: "Hallucinate", hint: "RGB ghost jitter & scan tears", color: "#e879f9", words: "hallucinate, hallucinating", dur: 4.1 },
    { key: "token_smash", group: "AI Arc", label: "Token smashing", hint: "Burn counter & bouncing hex coins", color: "#f59e0b", words: "token smashing, token smash, smash tokens", dur: 4.3 },
    { key: "slop_prompt", group: "AI Arc", label: "Slop prompt", hint: "Undulating bezier slime & splats", color: "#84cc16", words: "slop prompt, lowkey slop, rage prompt, rage coding", dur: 4.1 },
    { key: "go_agane", group: "Classic", label: "Go agane", hint: "Dual rewind rings & speed streaks", color: "#22d3ee", words: "go agane, agane", dur: 3.3 },
    { key: "six_consoles", group: "Classic", label: "Six consoles", hint: "Wired 6-monitor live telemetry rig", color: "#60a5fa", words: "six consoles, 6 consoles", dur: 4.3 },
    { key: "cheeto", group: "Classic", label: "Cheeto", hint: "Crunch starburst & tumbling puffs", color: "#fb923c", words: "cheeto, cheetos", dur: 3.5 },
    { key: "desk_slam", group: "Classic", label: "Desk slam", hint: "Shockwave impact, cracks & shards", color: "#ef4444", words: "desk slam, slam the desk", dur: 2.9 },
    { key: "juicer", group: "Classic", label: "Juicer", hint: "Radial splash, fizz & citrus badge", color: "#bef264", words: "juicer, get the juice, the juice", dur: 3.7 },
    { key: "el_goblino", group: "Classic", label: "El Goblino", hint: "Tracking eyes & crimson claw slash", color: "#dc2626", words: "el goblino, goblino", dur: 3.9 }
  ];

  const PHRASE_MAP = new Map(PHRASES.map((d) => [d.key, d]));
  const BLOCK_TAGS = new Set(["P", "DIV", "LI", "UL", "OL", "BLOCKQUOTE", "PRE", "H1", "H2", "H3", "H4", "H5", "H6", "SECTION", "ARTICLE"]);
  const CURSOR_COLORS = ["#ffffff", "#e0f2fe", "#c4b5fd", "#bbf7d0", "#fde68a", "#fecaca", "#fbcfe8"];
  const INTENSITY_MAP = {
    subtle: { mult: 0.65, maxActive: 4, shake: 0.45 },
    normal: { mult: 1.0, maxActive: 6, shake: 1.0 },
    chaos: { mult: 1.45, maxActive: 10, shake: 1.5 }
  };

  const DEFAULT_SETTINGS = {
    off: {},
    words: {},
    intensity: "normal",
    scale: 1,
    theme: "auto",
    sfx: false,
    sfxVol: 45,
    pasteTrigger: true,
    vignette: true,
    launcher: false,
    ignoreReduced: false,
    launcherPos: null
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  function normalizeSettings(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const out = {
      off: s.off && typeof s.off === "object" ? { ...s.off } : {},
      words: s.words && typeof s.words === "object" ? { ...s.words } : {},
      intensity: INTENSITY_MAP[s.intensity] ? s.intensity : "normal",
      scale: Number.isFinite(Number(s.scale)) ? clamp(Number(s.scale), 0.7, 1.4) : 1,
      theme: s.theme === "dark" || s.theme === "light" ? s.theme : "auto",
      sfx: Boolean(s.sfx),
      sfxVol: Number.isFinite(Number(s.sfxVol)) ? clamp(Math.round(Number(s.sfxVol)), 0, 100) : 45,
      pasteTrigger: s.pasteTrigger !== false,
      vignette: s.vignette !== false,
      launcher: Boolean(s.launcher),
      ignoreReduced: Boolean(s.ignoreReduced),
      launcherPos:
        s.launcherPos && Number.isFinite(s.launcherPos.x) && Number.isFinite(s.launcherPos.y)
          ? { x: s.launcherPos.x, y: s.launcherPos.y }
          : null
    };
    return out;
  }

  function loadSettings() {
    try {
      return normalizeSettings(JSON.parse(GM_getValue("settings", "{}")));
    } catch {
      return normalizeSettings(DEFAULT_SETTINGS);
    }
  }

  let settings = loadSettings();
  const saveSettings = () => GM_setValue("settings", JSON.stringify(settings));

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeOutQuart = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 4);
  const easeOutBack = (x) => {
    const t = clamp(x, 0, 1);
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  };
  const env = (t, dur, fi = 0.22, fo = 0.52) => clamp(t / fi, 0, 1) * clamp((dur - t) / fo, 0, 1);
  const intensityCfg = () => INTENSITY_MAP[settings.intensity] || INTENSITY_MAP.normal;
  const pCount = (base) => Math.max(2, Math.round(base * intensityCfg().mult));

  function css(el, map) {
    for (const k in map) el.style.setProperty(k, String(map[k]));
    return el;
  }

  function h(tag, styleMap, props) {
    const el = document.createElement(tag);
    if (props) Object.assign(el, props);
    return styleMap ? css(el, styleMap) : el;
  }

  function svgEl(tag, attrs, styleMap) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k in attrs) el.setAttribute(k, String(attrs[k]));
    }
    return styleMap ? css(el, styleMap) : el;
  }

  function icon(paths, size = 15, stroke = 2) {
    const s = svgEl("svg", {
      width: size, height: size, viewBox: "0 0 24 24",
      fill: "none", stroke: "currentColor", "stroke-width": stroke,
      "stroke-linecap": "round", "stroke-linejoin": "round"
    });
    for (const d of paths) s.appendChild(svgEl("path", { d }));
    return s;
  }

  const ICONS = {
    spark: () => icon(["M13 2L4 14h7l-1 8 9-12h-7l1-8z"], 15, 2),
    play: () => {
      const s = svgEl("svg", { width: 13, height: 13, viewBox: "0 0 24 24", fill: "currentColor" });
      s.appendChild(svgEl("path", { d: "M7 4.5v15l12.5-7.5z" }));
      return s;
    },
    stop: () => {
      const s = svgEl("svg", { width: 12, height: 12, viewBox: "0 0 24 24", fill: "currentColor" });
      s.appendChild(svgEl("rect", { x: 5, y: 5, width: 14, height: 14, rx: 2.5 }));
      return s;
    },
    close: () => icon(["M18 6L6 18", "M6 6l12 12"], 15, 2.2),
    chevron: () => icon(["M6 9l6 6 6-6"], 14, 2.2),
    volOn: () => icon(["M11 5L6 9H2v6h4l5 4V5z", "M15.5 8.5a5 5 0 0 1 0 7", "M19 5a9.5 9.5 0 0 1 0 14"], 14, 2),
    volOff: () => icon(["M11 5L6 9H2v6h4l5 4V5z", "M23 9l-6 6", "M17 9l6 6"], 14, 2),
    shuffle: () => icon(["M16 3h5v5", "M4 20L21 3", "M21 16v5h-5", "M15 15l6 6", "M4 4l5 5"], 13, 2),
    search: () => icon(["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "M20 20l-4.2-4.2"], 13, 2),
    reset: () => icon(["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5"], 13, 2),
    download: () => icon(["M12 3v12", "M7 10l5 5 5-5", "M5 21h14"], 13, 2),
    upload: () => icon(["M12 15V3", "M7 8l5-5 5 5", "M5 21h14"], 13, 2)
  };

  // ---------- Pattern Engine ----------
  let patternVersion = 0;

  function phraseToSource(rawPhrase) {
    const clean = rawPhrase.trim().replace(/[\u2018\u2019]/g, "'");
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return escaped.replace(/'/g, "['\u2019]?").replace(/[\s-]+/g, "[\\s-]+");
  }

  function buildPattern(def) {
    const custom = typeof settings.words[def.key] === "string" ? settings.words[def.key].trim() : "";
    const raw = custom || def.words;
    let list = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!list.length) list = def.words.split(",").map((s) => s.trim()).filter(Boolean);
    // Support compound words for megacook ("mega cook" <-> "megacook")
    const expanded = [];
    for (const item of list) {
      expanded.push(item);
      if (item.toLowerCase() === "mega cook") expanded.push("megacook");
    }
    const uniq = Array.from(new Set(expanded)).sort((a, b) => b.length - a.length);
    const alts = uniq.map(phraseToSource).filter(Boolean).join("|");
    return new RegExp("(?<![\\p{L}\\p{N}_])(?:" + (alts || "__never__") + ")(?![\\p{L}\\p{N}_])", "giu");
  }

  function applyPatterns() {
    patternVersion += 1;
    for (const def of PHRASES) def.pattern = buildPattern(def);
  }
  applyPatterns();

  // ---------- Procedural Web Audio SFX ----------
  let audioCtx = null;

  function getAudioCtx() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch {
      return null;
    }
  }

  function tone(ctx, freqStart, freqEnd, dur, type = "sine", vol = 0.14, delay = 0) {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    if (freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noiseBurst(ctx, dur, filterFreq, vol = 0.12, type = "bandpass", delay = 0) {
    const now = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(filterFreq, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  function playSfx(key) {
    if (!settings.sfx || settings.sfxVol <= 0) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const v = (settings.sfxVol / 100) * 0.65;
    try {
      switch (key) {
        case "megacook":
          noiseBurst(ctx, 0.55, 1900, v * 0.24, "bandpass");
          tone(ctx, 110, 260, 0.38, "sawtooth", v * 0.08);
          break;
        case "swarm_it":
          for (let i = 0; i < 4; i += 1) tone(ctx, 640 + i * 130, 880 + i * 140, 0.055, "triangle", v * 0.1, i * 0.06);
          break;
        case "zerg_it":
          for (let i = 0; i < 5; i += 1) tone(ctx, 320 + rand(-40, 120), 190, 0.045, "square", v * 0.06, i * 0.055);
          break;
        case "let_it_cook":
          noiseBurst(ctx, 0.35, 3200, v * 0.16, "highpass");
          tone(ctx, 523, 784, 0.22, "triangle", v * 0.12, 0.05);
          break;
        case "dont_overcook":
          noiseBurst(ctx, 0.45, 2800, v * 0.18, "highpass");
          tone(ctx, 880, 420, 0.32, "sine", v * 0.1);
          break;
        case "git_thing":
          tone(ctx, 440, 440, 0.07, "sine", v * 0.12);
          tone(ctx, 660, 660, 0.12, "triangle", v * 0.13, 0.1);
          break;
        case "make_no_mistakes":
          tone(ctx, 587, 587, 0.09, "sine", v * 0.12);
          tone(ctx, 880, 1175, 0.22, "sine", v * 0.14, 0.09);
          break;
        case "hallucinate":
          tone(ctx, 290, 980, 0.14, "sawtooth", v * 0.07);
          tone(ctx, 760, 210, 0.18, "triangle", v * 0.08, 0.1);
          break;
        case "token_smash":
          for (let i = 0; i < 3; i += 1) tone(ctx, 1050 + i * 240, 1520 + i * 220, 0.09, "sine", v * 0.12, i * 0.07);
          break;
        case "slop_prompt":
          tone(ctx, 260, 110, 0.18, "sine", v * 0.18);
          tone(ctx, 190, 340, 0.14, "triangle", v * 0.12, 0.12);
          break;
        case "go_agane":
          tone(ctx, 980, 280, 0.28, "sawtooth", v * 0.09);
          tone(ctx, 320, 920, 0.2, "triangle", v * 0.1, 0.18);
          break;
        case "six_consoles":
          [330, 440, 554, 659].forEach((f, i) => tone(ctx, f, f, 0.08, "square", v * 0.06, i * 0.05));
          break;
        case "cheeto":
          noiseBurst(ctx, 0.11, 2400, v * 0.28, "bandpass");
          noiseBurst(ctx, 0.1, 3100, v * 0.2, "highpass", 0.09);
          break;
        case "desk_slam":
          tone(ctx, 145, 38, 0.32, "sine", v * 0.32);
          noiseBurst(ctx, 0.18, 420, v * 0.26, "lowpass");
          break;
        case "juicer":
          noiseBurst(ctx, 0.28, 3800, v * 0.14, "highpass");
          tone(ctx, 420, 840, 0.2, "sine", v * 0.13);
          break;
        case "el_goblino":
          tone(ctx, 120, 72, 0.42, "sawtooth", v * 0.12);
          noiseBurst(ctx, 0.16, 1500, v * 0.22, "bandpass", 0.18);
          break;
      }
    } catch {
      // Ignore autoplay/context restrictions
    }
  }

  // ---------- Overlay & Environment ----------
  const editorStates = new WeakMap();
  const activeEffects = [];
  let overlayRoot = null;
  let vignetteEl = null;
  let vignetteTimer = 0;
  let rafId = 0;
  let lastFrameMs = 0;
  let lastEditor = null;
  let envListening = false;
  let uiHost = null;
  let panelEl = null;
  let panelOpen = false;
  let panelCloseTimer = 0;
  let launcherEl = null;
  let activeChipEl = null;
  let activeCountText = null;
  let stopIconBtn = null;
  let toastEl = null;
  let toastTimer = 0;
  let pastePending = new WeakSet();

  function getOverlay() {
    if (overlayRoot && overlayRoot.isConnected) return overlayRoot;
    overlayRoot = h("div", {
      position: "fixed",
      inset: "0",
      width: "100vw",
      height: "100dvh",
      overflow: "hidden",
      contain: "layout style size",
      "pointer-events": "none",
      "user-select": "none",
      "z-index": "2147483645",
      "-webkit-tap-highlight-color": "transparent"
    });
    overlayRoot.setAttribute("aria-hidden", "true");
    document.documentElement.appendChild(overlayRoot);
    return overlayRoot;
  }

  function triggerVignette(color = "rgba(239,68,68,0.28)", ms = 360) {
    if (!settings.vignette) return;
    const root = getOverlay();
    if (!vignetteEl || !vignetteEl.isConnected) {
      vignetteEl = h("div", {
        position: "fixed", inset: "0", "pointer-events": "none",
        opacity: "0", transition: "opacity 0.08s ease-out"
      });
      root.appendChild(vignetteEl);
    }
    vignetteEl.style.setProperty("box-shadow", `inset 0 0 90px 18px ${color}`);
    vignetteEl.style.setProperty("opacity", "1");
    clearTimeout(vignetteTimer);
    vignetteTimer = setTimeout(() => {
      if (vignetteEl) {
        vignetteEl.style.setProperty("transition", `opacity ${ms}ms ease-out`);
        vignetteEl.style.setProperty("opacity", "0");
      }
    }, 65);
  }

  const markDirty = () => {
    for (const fx of activeEffects) fx.dirty = true;
  };

  function syncEnvListeners(enable) {
    if (enable && !envListening) {
      window.addEventListener("scroll", markDirty, { passive: true, capture: true });
      window.addEventListener("resize", markDirty, { passive: true });
      envListening = true;
    } else if (!enable && envListening) {
      window.removeEventListener("scroll", markDirty, true);
      window.removeEventListener("resize", markDirty);
      envListening = false;
    }
  }

  function cleanupOverlayIfIdle() {
    if (activeEffects.length === 0) {
      syncEnvListeners(false);
      if (overlayRoot) {
        const vigOpacity = vignetteEl ? parseFloat(vignetteEl.style.opacity || "0") : 0;
        if (vigOpacity <= 0.01) {
          overlayRoot.remove();
          overlayRoot = null;
          vignetteEl = null;
        }
      }
    }
    updateActiveBadge();
  }

  // ---------- Editor Geometry ----------
  const isTextControl = (el) => el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement;

  function getEditor(node) {
    if (!(node instanceof Element)) return null;
    if (node instanceof HTMLTextAreaElement) return node;
    if (node instanceof HTMLInputElement) {
      return node.type === "text" || node.type === "search" || node.type === "url" ? node : null;
    }
    if (node.isContentEditable) {
      let cur = node;
      while (cur.parentElement && cur.parentElement.isContentEditable) cur = cur.parentElement;
      return cur;
    }
    return null;
  }

  function findMatches(text, basePattern) {
    const re = new RegExp(basePattern.source, basePattern.flags);
    const out = [];
    let m = re.exec(text);
    let guard = 0;
    while (m !== null && guard < 200) {
      guard += 1;
      out.push({ start: m.index, end: m.index + m[0].length });
      if (m[0].length === 0) re.lastIndex += 1;
      m = re.exec(text);
    }
    return out;
  }

  function collectEditable(editor) {
    const segments = [];
    let fullText = "";
    let lastBlock = null;

    function blockOf(node) {
      let p = node.parentElement;
      while (p && p !== editor) {
        if (BLOCK_TAGS.has(p.tagName)) return p;
        p = p.parentElement;
      }
      return editor;
    }

    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const val = node.nodeValue || "";
        if (!val.length) return;
        const blk = blockOf(node);
        if (lastBlock !== null && blk !== lastBlock) fullText += "\n";
        lastBlock = blk;
        const startOffset = fullText.length;
        fullText += val;
        segments.push({ node, startOffset, endOffset: fullText.length });
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName === "BR") { fullText += "\n"; return; }
        for (let i = 0; i < node.childNodes.length; i += 1) walk(node.childNodes[i]);
      }
    }
    walk(editor);
    return { fullText, segments };
  }

  const getEditorText = (el) => (isTextControl(el) ? el.value || "" : collectEditable(el).fullText);

  function getCaretOffset(editor) {
    try {
      if (isTextControl(editor)) {
        return typeof editor.selectionEnd === "number" ? editor.selectionEnd : (editor.value || "").length;
      }
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !editor.contains(sel.focusNode)) return -1;
      const r = sel.getRangeAt(0).cloneRange();
      const pre = document.createRange();
      pre.selectNodeContents(editor);
      pre.setEnd(r.endContainer, r.endOffset);
      return pre.toString().length;
    } catch {
      return -1;
    }
  }

  function pickMatchIndex(matches, caret) {
    if (!matches.length) return 0;
    if (caret < 0) return matches.length - 1;
    let best = matches.length - 1;
    let bestDist = Infinity;
    for (let i = 0; i < matches.length; i += 1) {
      const m = matches[i];
      const dist = caret >= m.start && caret <= m.end + 2 ? 0 : Math.min(Math.abs(caret - m.end), Math.abs(caret - m.start));
      if (dist <= bestDist) { bestDist = dist; best = i; }
    }
    return best;
  }

  function mergeRects(rects) {
    if (!rects || !rects.length) return null;
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const x of rects) {
      if (x.left < l) l = x.left;
      if (x.top < t) t = x.top;
      if (x.right > r) r = x.right;
      if (x.bottom > b) b = x.bottom;
    }
    return { left: l, top: t, right: r, bottom: b, width: Math.max(14, r - l), height: Math.max(14, b - t) };
  }

  function filterVisible(rects, edRect) {
    const out = [];
    for (const x of rects) {
      if (x.width <= 0 || x.height <= 0) continue;
      if (x.right >= edRect.left - 8 && x.left <= edRect.right + 8 && x.bottom >= edRect.top - 8 && x.top <= edRect.bottom + 8) {
        out.push({ left: x.left, top: x.top, right: x.right, bottom: x.bottom, width: x.width, height: x.height });
      }
    }
    return out;
  }

  function measureTextControl(el, start, end) {
    const raw = el.value || "";
    const cs = getComputedStyle(el);
    const single = el instanceof HTMLInputElement;
    const props = [
      "box-sizing", "padding-top", "padding-right", "padding-bottom", "padding-left",
      "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
      "font-family", "font-size", "font-weight", "font-style", "letter-spacing",
      "line-height", "text-transform", "word-spacing", "tab-size", "text-indent", "text-align", "direction"
    ];
    const mirror = h("div", {
      position: "fixed", top: "-9999px", left: "-9999px", visibility: "hidden",
      "pointer-events": "none", overflow: "hidden", "border-style": "solid", "border-color": "transparent",
      "white-space": single ? "pre" : "pre-wrap",
      "overflow-wrap": single ? "normal" : "break-word",
      "word-wrap": single ? "normal" : "break-word"
    });
    for (const p of props) mirror.style.setProperty(p, cs.getPropertyValue(p));
    const bl = parseFloat(cs.borderLeftWidth) || 0;
    const br = parseFloat(cs.borderRightWidth) || 0;
    const pl = parseFloat(cs.paddingLeft) || 0;
    const pr = parseFloat(cs.paddingRight) || 0;
    const w = cs.boxSizing === "border-box" ? el.clientWidth + bl + br : Math.max(10, el.clientWidth - pl - pr);
    mirror.style.setProperty("width", w + "px");

    const span = document.createElement("span");
    span.textContent = raw.slice(start, end);
    mirror.append(document.createTextNode(raw.slice(0, start)), span, document.createTextNode(raw.slice(end) || "."));
    getOverlay().appendChild(mirror);
    try {
      const mRect = mirror.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      const mapped = Array.from(span.getClientRects()).map((sr) => {
        const left = eRect.left + (sr.left - mRect.left) - el.scrollLeft;
        const top = eRect.top + (sr.top - mRect.top) - el.scrollTop;
        return { left, top, right: left + sr.width, bottom: top + sr.height, width: sr.width, height: sr.height };
      });
      return filterVisible(mapped, eRect);
    } finally {
      mirror.remove();
    }
  }

  function measureEditable(el, start, end) {
    const { segments } = collectEditable(el);
    let sNode = null, sOff = 0, eNode = null, eOff = 0;
    for (const seg of segments) {
      if (!sNode && start >= seg.startOffset && start <= seg.endOffset) { sNode = seg.node; sOff = start - seg.startOffset; }
      if (end >= seg.startOffset && end <= seg.endOffset) { eNode = seg.node; eOff = end - seg.startOffset; break; }
    }
    if (!sNode || !eNode) return [];
    try {
      const r = document.createRange();
      r.setStart(sNode, sOff);
      r.setEnd(eNode, eOff);
      return filterVisible(Array.from(r.getClientRects()), el.getBoundingClientRect());
    } catch {
      return [];
    }
  }

  function getMatchRects(editor, def, occIdx) {
    if (!editor || !editor.isConnected) return null;
    const matches = findMatches(getEditorText(editor), def.pattern);
    if (!matches.length) return null;
    const m = matches[clamp(occIdx, 0, matches.length - 1)];
    const rects = isTextControl(editor) ? measureTextControl(editor, m.start, m.end) : measureEditable(editor, m.start, m.end);
    return rects.length ? rects : null;
  }

  function fallbackRect(editor) {
    if (editor && editor.isConnected) {
      const r = editor.getBoundingClientRect();
      if (r.width > 24 && r.height > 12) {
        const w = clamp(r.width * 0.45, 110, 190), ht = 30;
        const l = r.left + (r.width - w) / 2, t = r.top + (r.height - ht) / 2;
        return [{ left: l, top: t, right: l + w, bottom: t + ht, width: w, height: ht }];
      }
    }
    const l = innerWidth / 2 - 80, t = innerHeight / 2 - 15;
    return [{ left: l, top: t, right: l + 160, bottom: t + 30, width: 160, height: 30 }];
  }

  // ---------- Particle & Plate Helpers ----------
  function makePlate(box, gradient, shadow, radius = 6) {
    const el = h("div", {
      position: "fixed", overflow: "hidden", "border-radius": radius + "px",
      "background-image": gradient, "box-shadow": shadow,
      "will-change": "transform, opacity", opacity: "0"
    });
    box.appendChild(el);
    return el;
  }

  function addSheen(plate, color = "rgba(255,255,255,0.55)") {
    const bar = h("div", {
      position: "absolute", top: "-20%", bottom: "-20%", width: "42%", left: "0",
      "background-image": `linear-gradient(105deg, transparent, ${color}, transparent)`,
      "will-change": "transform"
    });
    plate.appendChild(bar);
    return bar;
  }

  function stepList(list, dt, fn) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) { p.el.remove(); list.splice(i, 1); continue; }
      fn(p, p.age / p.life, dt);
    }
  }

  function spawnDot(box, x, y, sz, color, vx, vy, life, glow = "") {
    const el = h("div", {
      position: "fixed", left: "0", top: "0", width: sz + "px", height: sz + "px",
      "border-radius": "50%", "background-color": color,
      "box-shadow": glow ? `0 0 8px ${glow}` : "none",
      "will-change": "transform, opacity"
    });
    box.appendChild(el);
    return { el, x, y, vx, vy, age: 0, life };
  }

  // ---------- 1. MEGACOOK ----------
  function initMegacook(fx) {
    const plates = [], sheens = [], steam = [], embers = [], waves = [];
    let tS = 0, tE = 0, tW = 0;

    const gauge = h("div", {
      position: "fixed", display: "flex", "align-items": "center", gap: "5px",
      padding: "2px 7px", "border-radius": "999px",
      "background-color": "rgba(67,20,7,0.92)", border: "1px solid rgba(251,146,60,0.8)",
      color: "#ffedd5", font: "700 9.5px/1.2 ui-monospace,monospace",
      "box-shadow": "0 4px 16px rgba(249,115,22,0.5)", "will-change": "transform, opacity", opacity: "0"
    });
    const gTrack = h("div", { width: "30px", height: "4px", "border-radius": "99px", "background-color": "rgba(255,255,255,0.18)", overflow: "hidden" });
    const gFill = h("div", { height: "100%", width: "100%", "border-radius": "99px", "transform-origin": "0 50%", "background-image": "linear-gradient(90deg, #facc15, #f97316, #ef4444)" });
    const gTxt = h("span", {}, { textContent: "COOK" });
    gTrack.appendChild(gFill);
    gauge.append(gTrack, gTxt);
    fx.box.appendChild(gauge);

    triggerVignette("rgba(249,115,22,0.22)", 420);

    fx.update = (dt, t, rects, b) => {
      const sc = settings.scale;
      const e = env(t, fx.dur, 0.28, 0.72);
      const heat = clamp(t / 1.15, 0, 1);

      while (plates.length < rects.length) {
        const pl = makePlate(
          fx.box,
          "linear-gradient(90deg, rgba(255,55,0,0.9), rgba(255,155,0,0.94), rgba(255,235,140,0.9), rgba(255,65,0,0.9))",
          "0 0 18px rgba(255,110,0,0.85), 0 0 36px rgba(255,50,0,0.45)"
        );
        pl.style.setProperty("mix-blend-mode", "screen");
        plates.push(pl);
        sheens.push(addSheen(pl, "rgba(255,250,210,0.65)"));
      }
      const flick = 0.85 + Math.sin(t * 23) * 0.08 + Math.sin(t * 39) * 0.05;
      const jx = Math.sin(t * 43) * 1.15 * e * heat, jy = Math.cos(t * 35) * 0.8 * e * heat;
      plates.forEach((p, i) => {
        if (i >= rects.length) return css(p, { opacity: 0 });
        const r = rects[i];
        css(p, {
          left: r.left - 3 + "px", top: r.top - 1 + "px",
          width: r.width + 6 + "px", height: r.height + 2 + "px",
          opacity: clamp(e * flick * 0.74, 0, 0.9).toFixed(3),
          transform: `translate3d(${jx.toFixed(2)}px, ${jy.toFixed(2)}px, 0)`
        });
        const sx = ((t * 1.65 + i * 0.3) % 1.8) - 0.4;
        sheens[i].style.setProperty("transform", `translate3d(${(sx * (r.width + 10)).toFixed(1)}px, 0, 0)`);
      });

      const gp = easeOutBack(clamp(t / 0.35, 0, 1));
      gFill.style.setProperty("transform", `scaleX(${heat.toFixed(3)})`);
      gTxt.textContent = heat > 0.92 ? "MAX" : Math.round(heat * 100) + "%";
      css(gauge, {
        left: clamp(b.left + b.width / 2 - 42, 8, innerWidth - 96) + "px",
        top: Math.max(8, b.top - 25) + "px",
        opacity: e.toFixed(3),
        transform: `translate3d(0, ${((1 - gp) * 8).toFixed(1)}px, 0) scale(${(gp * clamp(sc, 0.85, 1.2)).toFixed(2)})`
      });

      if (!fx.orphaned && t < fx.dur - 0.95) {
        tS += dt; tE += dt; tW += dt;
        const maxS = pCount(28), maxE = pCount(24), maxW = pCount(8);
        while (tS >= 0.075 && steam.length < maxS) {
          tS -= 0.075;
          const sz = rand(11, 20) * sc;
          const el = h("div", {
            position: "fixed", left: "0", top: "0", width: sz + "px", height: sz + "px",
            "border-radius": "50%",
            "background-image": "radial-gradient(circle, rgba(255,255,255,0.88) 0%, rgba(235,235,245,0.42) 55%, rgba(220,220,235,0) 100%)",
            filter: "blur(3px)", "will-change": "transform, opacity"
          });
          fx.box.appendChild(el);
          steam.push({ el, x: rand(b.left + 4, b.right - 4), y: rand(b.top - 2, b.top + b.height * 0.4), vx: rand(-16, 16), vy: rand(-58, -32), ph: rand(0, 6.28), age: 0, life: rand(0.85, 1.35), s0: rand(0.75, 1.1), s1: rand(2.2, 3.1) });
        }
        while (tE >= 0.085 && embers.length < maxE) {
          tE -= 0.085;
          const c = pick(["#fef9c3", "#fde047", "#fb923c", "#f97316", "#ef4444"]);
          embers.push(spawnDot(fx.box, rand(b.left, b.right), rand(b.top, b.bottom), rand(2.8, 5) * sc, c, rand(-44, 44), rand(-120, -56), rand(0.45, 0.92), c));
        }
        while (tW >= 0.22 && waves.length < maxW) {
          tW -= 0.22;
          const el = svgEl("svg", { width: 18, height: 38, viewBox: "0 0 18 38" }, { position: "fixed", left: "0", top: "0", "will-change": "transform, opacity" });
          el.appendChild(svgEl("path", { d: "M9 36 Q3 27 9 19 Q15 11 9 2", fill: "none", stroke: "#fde68a", "stroke-width": 2.2, "stroke-linecap": "round", opacity: 0.78 }));
          fx.box.appendChild(el);
          waves.push({ el, x: rand(b.left + 4, b.right - 14), y: b.top - 20, age: 0, life: rand(0.68, 1.0), ph: rand(0, 6.28) });
        }
      }

      stepList(steam, dt, (p, k) => {
        p.x += (p.vx + Math.sin(t * 5.2 + p.ph) * 20) * dt; p.y += p.vy * dt;
        css(p.el, { opacity: (Math.sin(k * Math.PI) * 0.65).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${lerp(p.s0, p.s1, k).toFixed(2)})` });
      });
      stepList(embers, dt, (p, k) => {
        p.vy += 45 * dt; p.x += (p.vx + Math.sin(t * 14 + p.y * 0.1) * 18) * dt; p.y += p.vy * dt;
        css(p.el, { opacity: (1 - k).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${(1 - k * 0.45).toFixed(2)})` });
      });
      stepList(waves, dt, (p, k) => {
        p.y -= 30 * dt;
        css(p.el, { opacity: (Math.sin(k * Math.PI) * 0.58).toFixed(3), transform: `translate3d(${(p.x + Math.sin(t * 9 + p.ph) * 4.5).toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scaleY(${(0.9 + k * 0.35).toFixed(2)})` });
      });
    };
  }

  // ---------- 2. SWARM IT ----------
  function initSwarmIt(fx) {
    const b0 = mergeRects(fx.lastRects);
    const cx0 = b0.left + b0.width / 2, cy0 = b0.top + b0.height / 2;
    const rad = Math.min(250, Math.max(135, innerWidth * 0.38));
    const selBox = h("div", {
      position: "fixed", border: "1.5px dashed rgba(56,189,248,0.92)",
      "background-color": "rgba(56,189,248,0.14)", "border-radius": "4px", opacity: "0"
    });
    fx.box.appendChild(selBox);

    const cursors = [], ripples = [], trails = [];
    const total = pCount(16);
    const tags = ["A1", "A2", "A3"];
    let marq = { t: 0, dur: 0.45, x1: b0.left, y1: b0.top, x2: b0.right, y2: b0.bottom, cd: 0.25 };
    let tTrail = 0;

    for (let i = 0; i < total; i += 1) {
      const a = (Math.PI * 2 * i) / total + rand(-0.2, 0.2);
      const col = CURSOR_COLORS[i % CURSOR_COLORS.length];
      const wrap = h("div", { position: "fixed", left: "0", top: "0", "transform-origin": "2px 2px", "will-change": "transform, opacity", opacity: "0" });
      const s = svgEl("svg", { width: 21, height: 25, viewBox: "0 0 20 24" }, { display: "block", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.4))" });
      s.appendChild(svgEl("path", { d: "M2 2 L2 19 L6.6 14.8 L10.2 22 L12.8 20.7 L9.2 13.7 L15 13.2 Z", fill: col, stroke: "#0f172a", "stroke-width": 1.6, "stroke-linejoin": "round" }));
      wrap.appendChild(s);
      if (i < tags.length) {
        const pill = h("span", {
          position: "absolute", left: "14px", top: "14px", padding: "1px 4px", "border-radius": "4px",
          "background-color": col, color: "#0f172a", font: "800 8px/1.2 ui-monospace,monospace",
          "box-shadow": "0 2px 6px rgba(0,0,0,0.28)"
        }, { textContent: tags[i] });
        wrap.appendChild(pill);
      }
      fx.box.appendChild(wrap);
      cursors.push({
        el: wrap, col, x: cx0 + Math.cos(a) * rad, y: cy0 + Math.sin(a) * rad,
        ex: Math.cos(a), ey: Math.sin(a), ox: rand(-0.48, 0.48), oy: rand(-0.42, 0.42),
        sw: rand(0.24, 0.6), ct: rand(0.45, 1.25), bounce: 0, ph: rand(0, 6.28), esc: rand(340, 500)
      });
    }

    fx.update = (dt, t, rects, b) => {
      const sc = settings.scale;
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const out = fx.orphaned || t >= fx.dur - 0.85;
      const alpha = env(t, fx.dur, 0.22, 0.45);

      if (!out && t > 0.5) {
        marq.cd -= dt;
        if (marq.t <= 0 && marq.cd <= 0) {
          marq.t = marq.dur; marq.cd = rand(0.55, 0.9);
          marq.x1 = rand(b.left - 4, b.left + b.width * 0.4);
          marq.y1 = b.top - 3;
          marq.x2 = rand(b.left + b.width * 0.55, b.right + 4);
          marq.y2 = b.bottom + 3;
        }
        if (marq.t > 0) {
          marq.t -= dt;
          const k = easeOutCubic(1 - Math.max(0, marq.t) / marq.dur);
          css(selBox, {
            left: marq.x1 + "px", top: marq.y1 + "px",
            width: Math.max(6, (marq.x2 - marq.x1) * k) + "px",
            height: Math.max(8, (marq.y2 - marq.y1) * (0.4 + k * 0.6)) + "px",
            opacity: (k < 0.85 ? 0.9 : (1 - k) / 0.15 * 0.9).toFixed(3)
          });
        } else selBox.style.setProperty("opacity", "0");
      } else selBox.style.setProperty("opacity", "0");

      tTrail += dt;
      const dropTrail = tTrail >= 0.05 && (t < 0.72 || out);
      if (dropTrail) tTrail = 0;

      for (const c of cursors) {
        if (out) {
          c.x += c.ex * c.esc * dt; c.y += c.ey * c.esc * dt;
        } else {
          c.sw -= dt;
          if (c.sw <= 0) { c.sw = rand(0.26, 0.72); c.ox = rand(-0.48, 0.48); c.oy = rand(-0.42, 0.42); }
          const gx = cx + c.ox * b.width + Math.sin(t * 7.5 + c.ph) * 6;
          const gy = cy + c.oy * b.height + Math.cos(t * 8.5 + c.ph) * 4;
          const pull = 1 - Math.exp(-dt * (t < 0.6 ? 9.5 : 11.5));
          c.x += (gx - c.x) * pull; c.y += (gy - c.y) * pull;
          if (t > 0.5) {
            c.ct -= dt;
            if (c.ct <= 0 && ripples.length < pCount(18)) {
              c.ct = rand(0.45, 1.0); c.bounce = 1;
              const el = h("div", {
                position: "fixed", left: c.x - 10 + "px", top: c.y - 10 + "px",
                width: "20px", height: "20px", "border-radius": "50%", border: `2px solid ${c.col}`,
                "will-change": "transform, opacity"
              });
              fx.box.appendChild(el);
              ripples.push({ el, age: 0, life: 0.44 });
            }
          }
        }
        if (dropTrail && trails.length < 28) {
          trails.push(spawnDot(fx.box, c.x + 2, c.y + 2, 4, c.col, 0, 0, 0.28, c.col));
        }
        c.bounce = Math.max(0, c.bounce - dt * 6.8);
        css(c.el, {
          opacity: alpha.toFixed(3),
          transform: `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) rotate(${(Math.sin(t * 8 + c.ph) * 8).toFixed(1)}deg) scale(${((1 - c.bounce * 0.24) * clamp(sc, 0.85, 1.25)).toFixed(2)})`
        });
      }
      stepList(ripples, dt, (p, k) => {
        css(p.el, { opacity: (0.88 * (1 - k)).toFixed(3), transform: `scale(${(0.2 + easeOutCubic(k) * 1.65).toFixed(2)})` });
      });
      stepList(trails, dt, (p, k) => {
        css(p.el, { opacity: (0.55 * (1 - k)).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${(1 - k * 0.6).toFixed(2)})` });
      });
    };
  }

  // ---------- 3. ZERG IT ----------
  function makeBug() {
    const svg = svgEl("svg", { width: 30, height: 26, viewBox: "-16 -14 32 28" }, { position: "fixed", left: "-15px", top: "-13px", "will-change": "transform, opacity", opacity: "0" });
    svg.appendChild(svgEl("ellipse", { cx: -1, cy: 2, rx: 10, ry: 5.5, fill: "rgba(17,7,34,0.34)" }));
    const g1 = svgEl("g"), g2 = svgEl("g"), mand = svgEl("g");
    const ls = { fill: "none", stroke: "#3b0764", "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round" };
    ["M3 2 L8 8 L12 10", "M-1 -2 L-3 -9 L0 -12", "M-5 2 L-9 8 L-13 10"].forEach((d) => g1.appendChild(svgEl("path", { d, ...ls })));
    ["M3 -2 L8 -8 L12 -10", "M-1 2 L-3 9 L0 12", "M-5 -2 L-9 -8 L-13 -10"].forEach((d) => g2.appendChild(svgEl("path", { d, ...ls })));
    mand.append(
      svgEl("path", { d: "M8.8 -2.1 Q13.4 -5.1 14.8 -1.2", fill: "none", stroke: "#f3e8ff", "stroke-width": 1.4, "stroke-linecap": "round" }),
      svgEl("path", { d: "M8.8 2.1 Q13.4 5.1 14.8 1.2", fill: "none", stroke: "#f3e8ff", "stroke-width": 1.4, "stroke-linecap": "round" })
    );
    const wL = svgEl("path", { d: "M-2 -2.6 L1.5 -6.6 L3.1 -2.2 Z", fill: "#c084fc", stroke: "#3b0764", "stroke-width": 0.7 });
    const wR = svgEl("path", { d: "M-2 2.6 L1.5 6.6 L3.1 2.2 Z", fill: "#9333ea", stroke: "#3b0764", "stroke-width": 0.7 });
    svg.append(
      g1, g2,
      svgEl("ellipse", { cx: -6.5, cy: 0, rx: 5.4, ry: 4.1, fill: "#581c87", stroke: "#2e1065", "stroke-width": 1.1 }),
      svgEl("ellipse", { cx: -6.8, cy: -0.9, rx: 3.1, ry: 1.4, fill: "#a855f7", opacity: 0.75 }),
      wL, wR,
      svgEl("ellipse", { cx: 0.4, cy: 0, rx: 4.2, ry: 3.4, fill: "#6b21a8", stroke: "#2e1065", "stroke-width": 1.1 }),
      svgEl("ellipse", { cx: 6.2, cy: 0, rx: 3.5, ry: 2.9, fill: "#7e22ce", stroke: "#2e1065", "stroke-width": 1.1 }),
      svgEl("circle", { cx: 7.9, cy: -1.3, r: 1.1, fill: "#ff66cc" }),
      svgEl("circle", { cx: 7.9, cy: 1.3, r: 1.1, fill: "#ff66cc" }),
      mand
    );
    return { svg, g1, g2, mand, wL, wR };
  }

  function initZergIt(fx) {
    const b0 = mergeRects(fx.lastRects);
    const cx0 = b0.left + b0.width / 2, cy0 = b0.top + b0.height / 2;
    const dist = Math.min(255, Math.max(130, innerWidth * 0.42));
    const creep = makePlate(fx.box, "radial-gradient(ellipse, rgba(107,33,168,0.55) 0%, rgba(168,85,247,0.3) 50%, rgba(59,7,100,0) 80%)", "none", 999);
    const veins = svgEl("svg", { width: 220, height: 84, viewBox: "-110 -42 220 84" }, { position: "fixed", opacity: "0" });
    const vPaths = [
      "M0 0 Q-32 -12 -64 -26 T-98 -16",
      "M0 0 Q38 -18 70 -8 T104 -22",
      "M0 0 Q-28 18 -60 28 T-96 14",
      "M0 0 Q34 16 74 26 T102 8"
    ].map((d) => {
      const p = svgEl("path", { d, fill: "none", stroke: "#c084fc", "stroke-width": 1.8, "stroke-linecap": "round", opacity: 0.65, pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": 100 });
      veins.appendChild(p);
      return p;
    });
    fx.box.appendChild(veins);

    const bugs = [], nibbles = [];
    const total = pCount(16);
    for (let i = 0; i < total; i += 1) {
      const a = i % 2 === 0 ? rand(-0.68, 0.68) : Math.PI + rand(-0.68, 0.68);
      const sx = cx0 + Math.cos(a) * dist, sy = cy0 + Math.sin(a) * dist * 0.55;
      const sp = makeBug();
      fx.box.appendChild(sp.svg);
      bugs.push({ sp, x: sx, y: sy, hd: Math.atan2(cy0 - sy, cx0 - sx), ea: a, gx: rand(b0.left, b0.right), gy: rand(b0.top, b0.bottom), gt: rand(0.2, 0.65), bt: rand(0, 0.3), wp: rand(0, 6.28), sc: rand(0.84, 1.15), spd: rand(120, 175) });
    }

    fx.update = (dt, t, rects, b) => {
      const sc = settings.scale;
      const out = fx.orphaned || t >= fx.dur - 0.9;
      const alpha = env(t, fx.dur, 0.24, 0.55);
      const vp = easeOutCubic(clamp(t / 1.1, 0, 1));
      css(creep, { left: b.left - 22 + "px", top: b.top - 12 + "px", width: b.width + 44 + "px", height: b.height + 24 + "px", opacity: (alpha * (0.86 + Math.sin(t * 5.2) * 0.14) * (out ? 0.42 : 0.92)).toFixed(3) });
      vPaths.forEach((p) => p.setAttribute("stroke-dashoffset", String((1 - vp) * 100)));
      css(veins, { left: b.left + b.width / 2 - 110 + "px", top: b.top + b.height / 2 - 42 + "px", opacity: (alpha * 0.8).toFixed(3), transform: `scale(${clamp(b.width / 140, 0.8, 1.35).toFixed(2)}, 1)` });

      for (const bug of bugs) {
        let vx = 0, vy = 0;
        if (out) { vx = Math.cos(bug.ea) * bug.spd * 2.05; vy = Math.sin(bug.ea) * bug.spd * 2.05; }
        else if (bug.bt > 0) {
          bug.bt -= dt;
          if (Math.random() < dt * 9 && nibbles.length < pCount(26)) {
            nibbles.push(spawnDot(fx.box, bug.x, bug.y, 4, Math.random() > 0.4 ? "#d8b4fe" : "#f472b6", rand(-52, 52), rand(-56, 22), rand(0.26, 0.48), "#c084fc"));
          }
        } else {
          bug.gt -= dt;
          const dx = bug.gx - bug.x, dy = bug.gy - bug.y, d = Math.hypot(dx, dy);
          if (bug.gt <= 0 || d < 8) {
            bug.gx = rand(b.left - 8, b.right + 8); bug.gy = rand(b.top - 6, b.bottom + 6); bug.gt = rand(0.32, 0.82);
            if (t > 0.55 && Math.random() < 0.45) bug.bt = rand(0.18, 0.34);
          } else {
            const sp = t < 0.58 ? bug.spd * 1.8 : bug.spd;
            vx = (dx / d) * sp; vy = (dy / d) * sp;
          }
        }
        bug.x += vx * dt; bug.y += vy * dt;
        if (Math.hypot(vx, vy) > 5) {
          let diff = Math.atan2(vy, vx) - bug.hd;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bug.hd += diff * Math.min(1, dt * 15);
        }
        bug.wp += dt * (bug.bt > 0 ? 36 : 27);
        const leg = Math.sin(bug.wp) * 14, wf = Math.sin(bug.wp * 1.4) * 1.6;
        bug.sp.g1.setAttribute("transform", `rotate(${leg.toFixed(1)})`);
        bug.sp.g2.setAttribute("transform", `rotate(${(-leg).toFixed(1)})`);
        bug.sp.wL.setAttribute("transform", `translate(0, ${wf.toFixed(1)})`);
        bug.sp.wR.setAttribute("transform", `translate(0, ${(-wf).toFixed(1)})`);
        bug.sp.mand.setAttribute("transform", `scale(1, ${(1 + Math.abs(Math.sin(bug.wp * 0.9)) * 0.16).toFixed(2)})`);
        css(bug.sp.svg, { opacity: alpha.toFixed(3), transform: `translate3d(${bug.x.toFixed(1)}px, ${bug.y.toFixed(1)}px, 0) rotate(${((bug.hd * 180) / Math.PI + (bug.bt > 0 ? Math.sin(t * 58) * 10 : 0)).toFixed(1)}deg) scale(${(bug.sc * clamp(sc, 0.8, 1.25)).toFixed(2)})` });
      }
      stepList(nibbles, dt, (p, k) => {
        p.vy += 125 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        css(p.el, { opacity: (1 - k).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)` });
      });
    };
  }

  // ---------- 4. LET IT COOK ----------
  function initLetItCook(fx) {
    const plates = [], sheens = [], pops = [];
    let tP = 0;
    const hat = svgEl("svg", { width: 38, height: 32, viewBox: "0 0 36 30" }, { position: "fixed", filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.36))", "transform-origin": "50% 90%", "will-change": "transform, opacity", opacity: "0" });
    hat.append(
      svgEl("path", { d: "M9 21 C4 20 3 13 8 11 C8 5 15 3 18 6 C21 3 28 5 28 11 C33 13 32 20 27 21 Z", fill: "#ffffff", stroke: "#b45309", "stroke-width": 1.6, "stroke-linejoin": "round" }),
      svgEl("rect", { x: 9, y: 20, width: 18, height: 6, rx: 1.5, fill: "#fef3c7", stroke: "#b45309", "stroke-width": 1.4 }),
      svgEl("line", { x1: 14, y1: 11, x2: 14, y2: 18, stroke: "#d1d5db", "stroke-width": 1.2, "stroke-linecap": "round" }),
      svgEl("line", { x1: 22, y1: 11, x2: 22, y2: 18, stroke: "#d1d5db", "stroke-width": 1.2, "stroke-linecap": "round" })
    );
    fx.box.appendChild(hat);

    fx.update = (dt, t, rects, b) => {
      const sc = settings.scale;
      const e = env(t, fx.dur, 0.22, 0.65);
      while (plates.length < rects.length) {
        const pl = makePlate(fx.box, "linear-gradient(90deg, rgba(251,191,36,0.22), rgba(253,224,71,0.36), rgba(251,146,60,0.24))", "0 0 18px rgba(251,191,36,0.52)");
        plates.push(pl);
        sheens.push(addSheen(pl, "rgba(254,249,195,0.6)"));
      }
      plates.forEach((p, i) => {
        if (i >= rects.length) return css(p, { opacity: 0 });
        const r = rects[i];
        css(p, { left: r.left - 4 + "px", top: r.top - 2 + "px", width: r.width + 8 + "px", height: r.height + 4 + "px", opacity: (e * 0.85).toFixed(3) });
        const sx = ((t * 1.15 + i * 0.3) % 1.9) - 0.45;
        sheens[i].style.setProperty("transform", `translate3d(${(sx * (r.width + 10)).toFixed(1)}px, 0, 0)`);
      });

      const drop = easeOutBack(clamp(t / 0.42, 0, 1));
      const exitY = t > fx.dur - 0.55 ? -easeOutCubic((t - (fx.dur - 0.55)) / 0.55) * 26 : 0;
      const squash = t < 0.48 ? Math.sin(t * 20) * (1 - t / 0.48) * 0.16 : 0;
      css(hat, {
        left: b.left + b.width / 2 - 19 + "px", top: b.top - 32 + "px", opacity: e.toFixed(3),
        transform: `translate3d(0, ${((1 - drop) * -28 + Math.sin(t * 4.6) * 3.5 + exitY).toFixed(1)}px, 0) rotate(${(Math.sin(t * 3.2) * 10).toFixed(1)}deg) scale(${((1 + squash) * clamp(sc, 0.85, 1.25)).toFixed(2)}, ${((1 - squash) * clamp(sc, 0.85, 1.25)).toFixed(2)})`
      });

      if (!fx.orphaned && t < fx.dur - 0.78) {
        tP += dt;
        while (tP >= 0.12 && pops.length < pCount(20)) {
          tP -= 0.12;
          const kind = Math.random();
          let el;
          if (kind > 0.55) {
            el = svgEl("svg", { width: 12, height: 12, viewBox: "-6 -6 12 12" }, { position: "fixed", left: "0", top: "0" });
            el.appendChild(svgEl("path", { d: "M0 -5.5 L1.5 -1.5 L5.5 0 L1.5 1.5 L0 5.5 L-1.5 1.5 L-5.5 0 L-1.5 -1.5 Z", fill: "#fef08a" }));
          } else if (kind > 0.25) {
            el = h("div", { position: "fixed", left: "0", top: "0", width: "5px", height: "5px", "border-radius": "50%", "background-color": "#fde047", "box-shadow": "0 0 6px #f59e0b" });
          } else {
            el = h("div", { position: "fixed", left: "0", top: "0", width: "12px", height: "12px", "border-radius": "50%", border: "1.6px solid rgba(255,255,255,0.65)" });
          }
          fx.box.appendChild(el);
          pops.push({ el, x: rand(b.left, b.right), y: rand(b.top, b.bottom), vx: rand(-26, 26), vy: rand(-56, -24), ring: kind <= 0.25, age: 0, life: rand(0.55, 1.0) });
        }
      }
      stepList(pops, dt, (p, k) => {
        p.x += p.vx * dt; p.y += p.vy * dt;
        css(p.el, { opacity: Math.sin(k * Math.PI).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${(p.ring ? 0.5 + k * 1.4 : 0.7 + k * 0.5).toFixed(2)})` });
      });
    };
  }

  // ---------- 5. DON'T OVERCOOK ----------
  function initDontOvercook(fx) {
    const plates = [], sheens = [], parts = [];
    let tF = 0;
    const badge = h("div", {
      position: "fixed", display: "flex", "align-items": "center", gap: "6px",
      padding: "2px 8px", "border-radius": "999px",
      "background-color": "rgba(12,74,110,0.94)", border: "1px solid rgba(125,211,252,0.85)",
      color: "#e0f2fe", font: "700 9.5px/1.2 ui-monospace,monospace", "box-shadow": "0 4px 14px rgba(14,165,233,0.4)", opacity: "0"
    });
    const mercTrack = h("div", { width: "28px", height: "4px", "border-radius": "99px", "background-color": "rgba(255,255,255,0.18)", overflow: "hidden" });
    const merc = h("div", { height: "100%", width: "100%", "transform-origin": "0 50%", "border-radius": "99px" });
    const bTxt = h("span", {}, { textContent: "COOLING" });
    mercTrack.appendChild(merc);
    badge.append(mercTrack, bTxt);
    fx.box.appendChild(badge);

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.2, 0.62);
      const cool = easeOutCubic(clamp(t / 1.4, 0, 1));
      while (plates.length < rects.length) {
        const pl = makePlate(fx.box, "linear-gradient(90deg, rgba(14,165,233,0.26), rgba(186,230,253,0.46), rgba(56,189,248,0.26))", "0 0 18px rgba(56,189,248,0.6)");
        pl.style.setProperty("border", "1px solid rgba(186,230,253,0.72)");
        plates.push(pl);
        sheens.push(addSheen(pl, "rgba(224,242,254,0.7)"));
      }
      plates.forEach((p, i) => {
        if (i >= rects.length) return css(p, { opacity: 0 });
        const r = rects[i];
        css(p, { left: r.left - 4 + "px", top: r.top - 2 + "px", width: r.width + 8 + "px", height: r.height + 4 + "px", opacity: (e * 0.88).toFixed(3) });
        const sx = ((t * 0.95 + i * 0.25) % 1.9) - 0.45;
        sheens[i].style.setProperty("transform", `translate3d(${(sx * (r.width + 10)).toFixed(1)}px, 0, 0)`);
      });

      const red = Math.round(lerp(249, 56, cool)), grn = Math.round(lerp(115, 189, cool)), blu = Math.round(lerp(22, 248, cool));
      merc.style.setProperty("background-color", `rgb(${red},${grn},${blu})`);
      merc.style.setProperty("transform", `scaleX(${lerp(1, 0.24, cool).toFixed(3)})`);
      bTxt.textContent = cool > 0.9 ? "SAFE" : "COOLING";
      css(badge, { left: clamp(b.left + b.width / 2 - 48, 8, innerWidth - 108) + "px", top: Math.max(8, b.top - 25) + "px", opacity: e.toFixed(3), transform: `translate3d(0, ${((1 - easeOutBack(clamp(t / 0.3, 0, 1))) * 6).toFixed(1)}px, 0)` });

      if (!fx.orphaned && t < fx.dur - 0.8) {
        tF += dt;
        while (tF >= 0.075 && parts.length < pCount(26)) {
          tF -= 0.075;
          const isJet = Math.random() > 0.4;
          const dir = Math.random() > 0.5 ? 1 : -1;
          const el = isJet
            ? h("div", { position: "fixed", left: "0", top: "0", width: rand(12, 22) + "px", height: rand(12, 22) + "px", "border-radius": "50%", "background-image": "radial-gradient(circle, rgba(224,242,254,0.85), rgba(56,189,248,0))", filter: "blur(3px)" })
            : svgEl("svg", { width: 12, height: 12, viewBox: "-6 -6 12 12" }, { position: "fixed", left: "0", top: "0" });
          if (!isJet) el.appendChild(svgEl("path", { d: "M0 -5 L0 5 M-5 0 L5 0 M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5", stroke: "#bae6fd", "stroke-width": 1.3, "stroke-linecap": "round" }));
          fx.box.appendChild(el);
          parts.push({ el, isJet, x: isJet ? (dir > 0 ? b.right : b.left) : rand(b.left - 8, b.right + 8), y: isJet ? b.top + b.height / 2 - 6 : rand(b.top - 10, b.bottom), vx: isJet ? dir * rand(55, 115) : rand(-36, 36), vy: isJet ? rand(-24, 24) : rand(-14, 34), rot: rand(0, 360), vr: rand(-120, 120), age: 0, life: rand(0.55, 1.05) });
        }
      }
      stepList(parts, dt, (p, k) => {
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        css(p.el, { opacity: (Math.sin(k * Math.PI) * 0.85).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.rot.toFixed(0)}deg) scale(${(p.isJet ? 0.8 + k * 1.6 : 1 - k * 0.2).toFixed(2)})` });
      });
    };
  }

  // ---------- 6. DO THE GIT THING ----------
  function initGitThing(fx) {
    const finalSha = Math.floor(Math.random() * 0xfffffff).toString(16).padStart(7, "0");
    const pill = h("div", {
      position: "fixed", display: "flex", "align-items": "center", gap: "7px",
      padding: "5px 10px", "border-radius": "999px",
      "background-color": "rgba(15,23,42,0.95)", border: "1px solid rgba(52,211,153,0.68)",
      "box-shadow": "0 8px 24px rgba(0,0,0,0.45)", "will-change": "transform, opacity", opacity: "0"
    });
    const graph = svgEl("svg", { width: 96, height: 26, viewBox: "0 0 96 26" });
    const mainP = svgEl("path", { d: "M6 16 L90 16", fill: "none", stroke: "#34d399", "stroke-width": 2.2, "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": 100 });
const featP = svgEl("path", { d: "M20 16 C28 16 28 6 38 6 L56 6 C66 6 66 16 74 16", fill: "none", stroke: "#a78bfa", "stroke-width": 2, "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": 100 });
    const fixP = svgEl("path", { d: "M32 16 C39 16 39 23 48 23 L60 23 C67 23 67 16 74 16", fill: "none", stroke: "#38bdf8", "stroke-width": 1.8, "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": 100 });
    const nodes = [
      [8, 16, "#34d399", 3.1], [20, 16, "#34d399", 3.1], [32, 16, "#34d399", 3.0],
      [44, 6, "#a78bfa", 3.1], [56, 6, "#a78bfa", 3.1],
      [51, 23, "#38bdf8", 2.9], [74, 16, "#f8fafc", 3.8], [88, 16, "#34d399", 3.3]
    ].map(([cx, cy, fill, r]) => {
      const c = svgEl("circle", { cx, cy, r, fill, stroke: "#0f172a", "stroke-width": 1.3, opacity: 0 });
      return { el: c, r };
    });
    graph.append(mainP, featP, fixP, ...nodes.map((n) => n.el));

    const meta = h("div", { display: "flex", "flex-direction": "column", gap: "1px", "white-space": "nowrap" });
    const shaEl = h("span", { font: "700 9.5px/1.1 ui-monospace,monospace", color: "#e2e8f0" }, { textContent: "0000000" });
    const statusEl = h("span", { font: "700 8.5px/1.1 ui-monospace,monospace", color: "#6ee7b7", "letter-spacing": "0.04em" }, { textContent: "BRANCHING" });
    meta.append(shaEl, statusEl);
    pill.append(graph, meta);
    fx.box.appendChild(pill);

    const underline = makePlate(fx.box, "linear-gradient(90deg, #34d399, #a78bfa, #38bdf8)", "0 0 12px rgba(52,211,153,0.48)", 3);
    const hexChars = "0123456789abcdef";

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.2, 0.55);
      const prog = clamp(t / 1.65, 0, 1);
      mainP.setAttribute("stroke-dashoffset", String((1 - clamp(prog * 1.3, 0, 1)) * 100));
      featP.setAttribute("stroke-dashoffset", String((1 - clamp((prog - 0.16) * 1.5, 0, 1)) * 100));
      fixP.setAttribute("stroke-dashoffset", String((1 - clamp((prog - 0.28) * 1.6, 0, 1)) * 100));
      nodes.forEach((n, i) => {
        const sc = easeOutBack(clamp((t - 0.08 - i * 0.18) * 4.5, 0, 1));
        n.el.setAttribute("opacity", clamp(sc, 0, 1).toFixed(2));
        n.el.setAttribute("r", (n.r * clamp(sc, 0.1, 1.3)).toFixed(2));
      });
      if (t < 1.35) {
        let s = "";
        for (let i = 0; i < 7; i += 1) s += hexChars[(Math.floor(t * 28) + i * 7) % 16];
        shaEl.textContent = s;
        statusEl.textContent = t < 0.7 ? "BRANCHING" : "MERGING";
        statusEl.style.setProperty("color", t < 0.7 ? "#c4b5fd" : "#7dd3fc");
      } else {
        shaEl.textContent = finalSha;
        statusEl.textContent = "PUSHED";
        statusEl.style.setProperty("color", "#6ee7b7");
      }
      const enter = easeOutBack(clamp(t / 0.32, 0, 1));
      css(pill, {
        left: clamp(b.left + b.width / 2 - 90, 8, innerWidth - 196) + "px",
        top: Math.max(8, b.top - 42) + "px",
        opacity: e.toFixed(3),
        transform: `translate3d(0, ${((1 - enter) * 10).toFixed(1)}px, 0) scale(${(lerp(0.88, 1, enter) * clamp(settings.scale, 0.85, 1.2)).toFixed(2)})`
      });
      css(underline, {
        left: b.left + "px", top: b.bottom - 1 + "px",
        width: (b.width * easeOutCubic(clamp(prog * 1.25, 0, 1))).toFixed(1) + "px",
        height: "2.5px", opacity: e.toFixed(3)
      });
    };
  }

  // ---------- 7. MAKE NO MISTAKES / SHOW PROOF ----------
  function initMakeNoMistakes(fx) {
    const corners = [
      "2.5px 0 0 2.5px", "2.5px 2.5px 0 0",
      "0 0 2.5px 2.5px", "0 2.5px 2.5px 0"
    ].map((bw) => h("div", { position: "fixed", width: "11px", height: "11px", "border-color": "#10b981", "border-style": "solid", "border-width": bw, "will-change": "transform, opacity", opacity: "0" }));

    const apron = h("div", { position: "fixed", "background-image": "linear-gradient(90deg, rgba(16,185,129,0), rgba(16,185,129,0.22))", "pointer-events": "none", opacity: "0" });
    const beam = h("div", { position: "fixed", width: "3px", "background-image": "linear-gradient(180deg, rgba(16,185,129,0), #6ee7b7, rgba(16,185,129,0))", "box-shadow": "0 0 14px #10b981", opacity: "0" });
    const stamp = h("div", {
      position: "fixed", display: "flex", "align-items": "center", gap: "4px",
      padding: "2px 8px", "border-radius": "999px",
      "background-color": "rgba(6,78,59,0.95)", border: "1.5px solid #34d399",
      color: "#d1fae5", font: "700 9.5px/1.3 ui-monospace,monospace",
      "box-shadow": "0 4px 16px rgba(16,185,129,0.48)", opacity: "0"
    });
    const chk = svgEl("svg", { width: 11, height: 11, viewBox: "0 0 12 12" });
    const chkPath = svgEl("path", { d: "M2 6.5 L4.8 9.2 L10 3", fill: "none", stroke: "#34d399", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round", pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": 100 });
    chk.appendChild(chkPath);
    stamp.append(chk, "VERIFIED");
    fx.box.append(...corners, apron, beam, stamp);

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.16, 0.52);
      const lock = (1 - easeOutBack(clamp(t / 0.34, 0, 1))) * 12;
      const pad = 4 + lock;
      css(corners[0], { left: b.left - pad + "px", top: b.top - pad + "px", opacity: e.toFixed(3) });
      css(corners[1], { left: b.right + pad - 11 + "px", top: b.top - pad + "px", opacity: e.toFixed(3) });
      css(corners[2], { left: b.left - pad + "px", top: b.bottom + pad - 11 + "px", opacity: e.toFixed(3) });
      css(corners[3], { left: b.right + pad - 11 + "px", top: b.bottom + pad - 11 + "px", opacity: e.toFixed(3) });

      const scanDur = 1.85;
      const active = t < scanDur ? 1 : 0;
      const ph = (t % 0.92) / 0.92;
      const dir = ph < 0.5 ? ph * 2 : (1 - ph) * 2;
      const bx = b.left + dir * b.width;
      const apW = Math.min(28, bx - b.left);
      css(apron, { left: bx - apW + "px", top: b.top - 4 + "px", width: apW + "px", height: b.height + 8 + "px", opacity: (e * active * 0.9).toFixed(3) });
      css(beam, { left: bx + "px", top: b.top - 6 + "px", height: b.height + 12 + "px", opacity: (e * active * 0.95).toFixed(3) });

      const pop = clamp((t - 0.85) / 0.34, 0, 1);
      chkPath.setAttribute("stroke-dashoffset", String((1 - clamp((t - 0.95) / 0.28, 0, 1)) * 100));
      css(stamp, {
        left: clamp(b.right - 74, 8, innerWidth - 88) + "px",
        top: Math.max(8, b.top - 26) + "px",
        opacity: (e * clamp(pop * 2, 0, 1)).toFixed(3),
        transform: `scale(${lerp(0.55, 1, easeOutBack(pop)).toFixed(2)})`
      });
    };
  }

  // ---------- 8. HALLUCINATE ----------
  function initHallucinate(fx) {
    const tints = ["rgba(34,211,238,0.75)", "rgba(232,121,249,0.75)", "rgba(163,230,53,0.68)"];
    const ghosts = tints.map((c) => {
      const g = h("div", { position: "fixed", border: "1.8px solid " + c, "border-radius": "5px", "box-shadow": "0 0 12px " + c, "will-change": "transform, opacity", opacity: "0" });
      fx.box.appendChild(g);
      return g;
    });
    const tears = [0, 1, 2].map((i) => {
      const tr = h("div", { position: "fixed", height: "4px", "background-image": `linear-gradient(90deg, transparent, ${tints[i]}, #ffffff, transparent)`, "will-change": "transform, opacity", opacity: "0" });
      fx.box.appendChild(tr);
      return tr;
    });
    const shapes = [];
    let ts = 0;

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.18, 0.55);
      ghosts.forEach((g, i) => {
        const f = 9 + i * 4.2;
        const ox = Math.sin(t * f + i * 2.1) * (5 + i * 2.6) * e;
        const oy = Math.cos(t * f * 0.8 + i * 1.4) * (3 + i * 1.6) * e;
        const rt = Math.sin(t * (4 + i) + i) * 3.8 * e;
        css(g, {
          left: b.left - 3 + "px", top: b.top - 2 + "px", width: b.width + 6 + "px", height: b.height + 4 + "px",
          opacity: (e * 0.65).toFixed(3),
          transform: `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0) rotate(${rt.toFixed(1)}deg) skewX(${(Math.sin(t * 7.5 + i) * 7).toFixed(1)}deg)`
        });
      });

      tears.forEach((tr, i) => {
        const pulse = Math.sin(t * (11 + i * 5) + i * 1.9);
        const on = pulse > 0.68 ? 1 : 0;
        const y = b.top + ((Math.sin(t * (6 + i) + i) * 0.5 + 0.5) * b.height);
        css(tr, {
          left: b.left - 14 + "px", top: y.toFixed(1) + "px", width: b.width + 28 + "px",
          opacity: (e * on * 0.88).toFixed(3),
          transform: `translate3d(${(Math.sin(t * 48 + i) * 14).toFixed(1)}px, 0, 0) scaleY(${(0.7 + (i % 2) * 0.7).toFixed(1)})`
        });
      });

      if (!fx.orphaned && t < fx.dur - 0.75) {
        ts += dt;
        while (ts >= 0.14 && shapes.length < pCount(18)) {
          ts -= 0.14;
          const col = pick(["#22d3ee", "#e879f9", "#a3e635", "#facc15"]);
          const s = svgEl("svg", { width: 14, height: 14, viewBox: "-7 -7 14 14" }, { position: "fixed", left: "0", top: "0" });
          s.appendChild(svgEl("polygon", { points: "0,-6 6,0 0,6 -6,0", fill: "none", stroke: col, "stroke-width": 1.6 }));
          fx.box.appendChild(s);
          shapes.push({ el: s, x: rand(b.left - 24, b.right + 24), y: rand(b.top - 16, b.bottom + 16), vx: rand(-34, 34), vy: rand(-38, 22), vr: rand(-240, 240), r: rand(0, 360), age: 0, life: rand(0.68, 1.2) });
        }
      }
      stepList(shapes, dt, (p, k) => {
        p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        css(p.el, { opacity: Math.sin(k * Math.PI).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.r.toFixed(0)}deg) scale(${(0.5 + k * 0.95).toFixed(2)})` });
      });
    };
  }

  // ---------- 9. TOKEN SMASHING ----------
  function initTokenSmash(fx) {
    const coins = [];
    const targetBill = Math.floor(rand(240, 9450));
    const meter = h("div", {
      position: "fixed", padding: "2px 8px", "border-radius": "6px",
      "background-color": "rgba(69,26,3,0.94)", border: "1px solid #f59e0b",
      color: "#fde68a", font: "700 11px/1.3 ui-monospace,monospace",
      "box-shadow": "0 4px 16px rgba(245,158,11,0.4)", "will-change": "transform, opacity", opacity: "0"
    });
    fx.box.appendChild(meter);
    let tc = 0;

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.16, 0.62);
      const val = Math.floor(easeOutQuart(clamp(t / (fx.dur * 0.72), 0, 1)) * targetBill);
      meter.textContent = "-$" + val.toLocaleString();
      css(meter, {
        left: clamp(b.left + b.width / 2 - 38, 8, innerWidth - 96) + "px",
        top: Math.max(8, b.top - 28) + "px",
        opacity: e.toFixed(3),
        transform: `translate3d(0, ${(Math.sin(t * 18) * 1.2).toFixed(1)}px, 0) scale(${(0.92 + easeOutBack(clamp(t / 0.3, 0, 1)) * 0.1).toFixed(2)})`
      });

      if (!fx.orphaned && t < fx.dur - 0.95) {
        tc += dt;
        while (tc >= 0.072 && coins.length < pCount(32)) {
          tc -= 0.072;
          const isCoin = Math.random() > 0.32;
          let el;
          if (isCoin) {
            el = svgEl("svg", { width: 16, height: 16, viewBox: "-8 -8 16 16" }, { position: "fixed", left: "0", top: "0" });
            el.append(
              svgEl("polygon", { points: "0,-7 6,-3.5 6,3.5 0,7 -6,3.5 -6,-3.5", fill: "#f59e0b", stroke: "#fef3c7", "stroke-width": 1.2 }),
              svgEl("circle", { cx: 0, cy: 0, r: 2.3, fill: "#78350f" })
            );
          } else {
            el = h("div", { position: "fixed", left: "0", top: "0", width: "4.5px", height: "4.5px", "background-color": pick(["#fde047", "#f59e0b", "#fb923c"]), "border-radius": "1px" });
          }
          fx.box.appendChild(el);
          coins.push({ el, isCoin, x: rand(b.left, b.right), y: rand(b.top, b.bottom), vx: rand(-105, 105), vy: rand(-175, -75), r: rand(0, 360), vr: rand(-380, 380), sp: rand(4, 9), bounces: 0, age: 0, life: rand(0.85, 1.35) });
        }
      }
      const floorY = b.bottom + 36;
      stepList(coins, dt, (p, k) => {
        p.vy += 360 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        if (p.isCoin && p.y > floorY && p.vy > 0 && p.bounces < 2) {
          p.y = floorY; p.vy *= -0.48; p.vx *= 0.72; p.bounces += 1;
        }
        const spinX = p.isCoin ? Math.cos(t * p.sp + p.r * 0.02) : 1;
        css(p.el, {
          opacity: (1 - k * k).toFixed(3),
          transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.r.toFixed(0)}deg) scaleX(${(Math.abs(spinX) * 0.8 + 0.2).toFixed(2)})`
        });
      });
    };
  }

  // ---------- 10. SLOP PROMPT ----------
  function initSlopPrompt(fx) {
    const svgW = 240, svgH = 60;
    const slimeSvg = svgEl("svg", { width: svgW, height: svgH, viewBox: `0 0 ${svgW} ${svgH}`, preserveAspectRatio: "none" }, { position: "fixed", filter: "drop-shadow(0 2px 8px rgba(132,204,22,0.55))", opacity: "0" });
    const defs = svgEl("defs");
    const grad = svgEl("linearGradient", { id: "cpfx-slime-g", x1: "0", y1: "0", x2: "0", y2: "1" });
    grad.append(
      svgEl("stop", { offset: "0%", "stop-color": "#bef264" }),
      svgEl("stop", { offset: "55%", "stop-color": "#84cc16" }),
      svgEl("stop", { offset: "100%", "stop-color": "#4d7c0f" })
    );
    defs.appendChild(grad);
    const wavePath = svgEl("path", { fill: "url(#cpfx-slime-g)" });
    slimeSvg.append(defs, wavePath);
    fx.box.appendChild(slimeSvg);

    const drops = [];
    let td = 0;

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.22, 0.6);
      const grow = easeOutCubic(clamp(t / 0.55, 0, 1));
      const dStr = [
        "M 0 0 L 240 0 L 240 10",
        `C 220 ${10 + (18 + Math.sin(t * 4.2) * 8) * grow}, 205 ${10 + (32 + Math.sin(t * 3.1 + 1) * 10) * grow}, 190 10`,
        `C 170 ${10 + (14 + Math.cos(t * 3.8) * 6) * grow}, 152 ${10 + (42 + Math.sin(t * 2.9 + 2) * 10) * grow}, 136 10`,
        `C 116 ${10 + (22 + Math.sin(t * 4.6 + 3) * 8) * grow}, 96 ${10 + (36 + Math.cos(t * 3.4) * 9) * grow}, 82 10`,
        `C 62 ${10 + (12 + Math.sin(t * 5) * 6) * grow}, 40 ${10 + (34 + Math.sin(t * 2.7 + 4) * 11) * grow}, 22 10`,
        "L 0 10 Z"
      ].join(" ");
      wavePath.setAttribute("d", dStr);
      css(slimeSvg, { left: b.left - 3 + "px", top: b.bottom - 5 + "px", width: b.width + 6 + "px", height: "54px", opacity: (e * 0.94).toFixed(3) });

      if (!fx.orphaned && t > 0.3 && t < fx.dur - 0.85) {
        td += dt;
        while (td >= 0.2 && drops.length < pCount(18)) {
          td -= 0.2;
          const el = h("div", { position: "fixed", left: "0", top: "0", width: rand(5, 8.5) + "px", height: rand(6, 10) + "px", "border-radius": "50% 50% 60% 60%", "background-color": "#a3e635", "box-shadow": "0 0 8px rgba(132,204,22,0.75)" });
          fx.box.appendChild(el);
          drops.push({ el, x: rand(b.left + 4, b.right - 4), y: b.bottom + 14, vy: rand(35, 70), splat: false, age: 0, life: rand(0.6, 0.95) });
        }
      }
      stepList(drops, dt, (p, k) => {
        p.vy += 195 * dt; p.y += p.vy * dt;
        css(p.el, { opacity: (1 - k).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scaleY(${(1 + Math.min(0.65, p.vy / 240)).toFixed(2)})` });
      });
    };
  }

  // ---------- 11. GO AGANE ----------
  function initGoAgane(fx) {
    const outer = svgEl("svg", { width: 76, height: 76, viewBox: "-38 -38 76 76" }, { position: "fixed", filter: "drop-shadow(0 0 12px rgba(34,211,238,0.8))", opacity: "0" });
    outer.append(
      svgEl("path", { d: "M-27 -7 A28 28 0 0 1 22 -18", fill: "none", stroke: "#22d3ee", "stroke-width": 4, "stroke-linecap": "round" }),
      svgEl("polygon", { points: "29,-12 16,-23 20,-7", fill: "#22d3ee" }),
      svgEl("path", { d: "M27 7 A28 28 0 0 1 -22 18", fill: "none", stroke: "#38bdf8", "stroke-width": 4, "stroke-linecap": "round" }),
      svgEl("polygon", { points: "-29,12 -16,23 -20,7", fill: "#38bdf8" })
    );
    const inner = svgEl("svg", { width: 32, height: 32, viewBox: "-16 -16 32 32" }, { position: "fixed", opacity: "0" });
    inner.append(
      svgEl("polygon", { points: "2,-7 -8,0 2,7", fill: "#e0f2fe" }),
      svgEl("polygon", { points: "11,-7 1,0 11,7", fill: "#67e8f9" })
    );
    const badge = h("div", {
      position: "fixed", padding: "1px 6px", "border-radius": "999px",
      "background-color": "rgba(8,51,68,0.92)", border: "1px solid #22d3ee",
      color: "#a5f3fc", font: "800 9.5px/1.3 ui-monospace,monospace", opacity: "0"
    });
    fx.box.append(outer, inner, badge);
    const streaks = [];
    let ts = 0;

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.14, 0.5);
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const pop = easeOutBack(clamp(t / 0.28, 0, 1));
      const ang = -(t * 540 + t * t * 150);
      css(outer, { left: cx - 38 + "px", top: cy - 38 + "px", opacity: (e * 0.94).toFixed(3), transform: `rotate(${ang.toFixed(0)}deg) scale(${(lerp(0.6, 1.05, pop) * clamp(settings.scale, 0.85, 1.2)).toFixed(2)})` });
      css(inner, { left: cx - 16 + "px", top: cy - 16 + "px", opacity: (e * 0.9).toFixed(3), transform: `translate3d(${(Math.sin(t * 14) * -3).toFixed(1)}px, 0, 0) scale(${lerp(0.5, 0.95, pop).toFixed(2)})` });

      const step = t < 0.7 ? "REWIND" : t < 1.3 ? "3" : t < 1.9 ? "2" : t < 2.5 ? "1" : "AGANE";
      badge.textContent = step;
      css(badge, { left: cx - 22 + "px", top: Math.max(8, b.top - 24) + "px", opacity: e.toFixed(3) });

      if (!fx.orphaned && t < fx.dur - 0.55) {
        ts += dt;
        while (ts >= 0.068 && streaks.length < pCount(20)) {
          ts -= 0.068;
          const el = h("div", { position: "fixed", left: "0", top: "0", width: rand(24, 52) + "px", height: "2px", "background-image": "linear-gradient(270deg, rgba(34,211,238,0), #67e8f9)" });
          fx.box.appendChild(el);
          streaks.push({ el, x: b.right + 28, y: rand(b.top - 14, b.bottom + 14), vx: -rand(260, 440), age: 0, life: rand(0.24, 0.42) });
        }
      }
      stepList(streaks, dt, (p, k) => {
        p.x += p.vx * dt;
        css(p.el, { opacity: Math.sin(k * Math.PI).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)` });
      });
    };
  }

  // ---------- 12. SIX CONSOLES ----------
  function initSixConsoles(fx) {
    const cableSvg = svgEl("svg", { width: 200, height: 120, viewBox: "-100 -60 200 120" }, { position: "fixed", opacity: "0" });
    const cableLines = [
      [-46, -24], [0, -24], [46, -24], [-46, 24], [0, 24], [46, 24]
    ].map(([tx, ty]) => {
      const p = svgEl("path", { d: `M0 0 Q${tx * 0.4} ${ty * 0.85} ${tx} ${ty}`, fill: "none", stroke: "#38bdf8", "stroke-width": 1.4, "stroke-dasharray": "4 3", opacity: 0.72 });
      cableSvg.appendChild(p);
      return p;
    });
    fx.box.appendChild(cableSvg);

    const mons = [];
    for (let i = 0; i < 6; i += 1) {
      const m = svgEl("svg", { width: 34, height: 25, viewBox: "0 0 34 25" }, { position: "fixed", filter: "drop-shadow(0 0 7px rgba(56,189,248,0.65))", opacity: "0" });
      const l1 = svgEl("rect", { x: 5, y: 12, width: 4, height: 5, rx: 0.8, fill: "#22d3ee" });
      const l2 = svgEl("rect", { x: 11, y: 8, width: 4, height: 9, rx: 0.8, fill: "#818cf8" });
      const l3 = svgEl("rect", { x: 17, y: 10, width: 4, height: 7, rx: 0.8, fill: "#34d399" });
      const led = svgEl("circle", { cx: 26, cy: 14, r: 1.5, fill: "#34d399" });
      m.append(
        svgEl("rect", { x: 2, y: 2, width: 30, height: 18, rx: 2.2, fill: "#0f172a", stroke: "#60a5fa", "stroke-width": 1.6 }),
        l1, l2, l3, led,
        svgEl("line", { x1: 12, y1: 20, x2: 22, y2: 20, stroke: "#38bdf8", "stroke-width": 2 })
      );
      fx.box.appendChild(m);
      mons.push({ el: m, bars: [l1, l2, l3], led });
    }

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.2, 0.6);
      const snap = easeOutBack(clamp(t / 0.48, 0, 1));
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      css(cableSvg, { left: cx - 100 + "px", top: cy - 60 + "px", opacity: (e * 0.85).toFixed(3) });
      cableLines.forEach((p, i) => p.setAttribute("stroke-dashoffset", String(-(t * 26 + i * 2))));

      mons.forEach((m, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const gx = cx + (col - 1) * 44 - 17;
        const gy = row === 0 ? Math.max(8, b.top - 36) : Math.min(innerHeight - 32, b.bottom + 11);
        const ox = lerp(cx - 17, gx, snap) + Math.sin(t * 3 + i) * 2;
        const oy = lerp(cy - 12, gy, snap) + Math.cos(t * 3.2 + i) * 2;
        m.bars.forEach((bar, j) => {
          const bh = 3 + (Math.sin(t * (7 + j * 2.1) + i * 1.3) * 0.5 + 0.5) * 9;
          bar.setAttribute("y", (17 - bh).toFixed(1));
          bar.setAttribute("height", bh.toFixed(1));
        });
        m.led.setAttribute("fill", Math.sin(t * 8 + i) > 0 ? "#34d399" : "#38bdf8");
        css(m.el, { left: ox.toFixed(1) + "px", top: oy.toFixed(1) + "px", opacity: (e * 0.96).toFixed(3), transform: `scale(${(lerp(0.45, 1, clamp(snap, 0, 1.15)) * clamp(settings.scale, 0.85, 1.2)).toFixed(2)})` });
      });
    };
  }

  // ---------- 13. CHEETO ----------
  function initCheeto(fx) {
    const cloud = makePlate(fx.box, "radial-gradient(ellipse, rgba(249,115,22,0.5), rgba(251,146,60,0.2), rgba(249,115,22,0))", "none", 999);
    const crunch = svgEl("svg", { width: 88, height: 34, viewBox: "0 0 88 34" }, { position: "fixed", filter: "drop-shadow(0 4px 10px rgba(234,88,12,0.55))", opacity: "0" });
    crunch.append(
      svgEl("polygon", { points: "44,2 53,9 74,5 68,15 86,20 67,24 72,32 51,27 44,33 36,27 16,32 21,24 2,20 20,15 14,5 35,9", fill: "#f97316", stroke: "#fef3c7", "stroke-width": 1.6 })
    );
    const cTxt = svgEl("text", { x: 44, y: 21, "text-anchor": "middle", fill: "#fff7ed", "font-family": "system-ui,sans-serif", "font-weight": "900", "font-size": "10.5", "letter-spacing": "0.5" });
    cTxt.textContent = "CRUNCH";
    crunch.appendChild(cTxt);
    fx.box.appendChild(crunch);

    const b0 = mergeRects(fx.lastRects);
    const puffs = [], dust = [];
    let tp = 0;
    const pTotal = pCount(11);
    for (let i = 0; i < pTotal; i += 1) {
      const s = svgEl("svg", { width: 30, height: 15, viewBox: "0 0 30 15" }, { position: "fixed", left: "0", top: "0", opacity: "0" });
      s.append(
        svgEl("path", { d: "M4 10 Q11 2 19 8 T26 6", fill: "none", stroke: "#ea580c", "stroke-width": 7.4, "stroke-linecap": "round" }),
        svgEl("path", { d: "M4 10 Q11 2 19 8 T26 6", fill: "none", stroke: "#fb923c", "stroke-width": 3.8, "stroke-linecap": "round" })
      );
      fx.box.appendChild(s);
      puffs.push({ el: s, x: rand(b0.left, b0.right), y: rand(b0.top, b0.bottom), vx: rand(-125, 125), vy: rand(-150, -52), r: rand(0, 360), vr: rand(-280, 280), bounced: false, age: 0, life: rand(1.25, 2.0) });
    }

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.14, 0.65);
      const pop = easeOutBack(clamp(t / 0.25, 0, 1));
      css(cloud, { left: b.left - 20 + "px", top: b.top - 14 + "px", width: b.width + 40 + "px", height: b.height + 28 + "px", opacity: (e * 0.88).toFixed(3) });
      css(crunch, {
        left: clamp(b.left + b.width / 2 - 44, 8, innerWidth - 96) + "px",
        top: Math.max(8, b.top - 30) + "px",
        opacity: (clamp(1 - (t - 0.1) / 1.4, 0, 1) * e).toFixed(3),
        transform: `rotate(${(Math.sin(t * 9) * 6).toFixed(1)}deg) scale(${lerp(0.4, 1.05, pop).toFixed(2)})`
      });

      const floor = b.bottom + 26;
      stepList(puffs, dt, (p, k) => {
        p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        if (p.y > floor && p.vy > 0 && !p.bounced) { p.y = floor; p.vy *= -0.45; p.vx *= 0.72; p.bounced = true; }
        css(p.el, { opacity: (1 - k * k).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.r.toFixed(0)}deg)` });
      });

      if (!fx.orphaned && t < fx.dur - 0.8) {
        tp += dt;
        while (tp >= 0.055 && dust.length < pCount(32)) {
          tp -= 0.055;
          dust.push(spawnDot(fx.box, rand(b.left - 10, b.right + 10), rand(b.top - 4, b.bottom + 4), rand(2.5, 5), pick(["#f97316", "#fb923c", "#fdba74", "#ea580c"]), rand(-48, 48), rand(-42, 30), rand(0.55, 1.0)));
        }
      }
      stepList(dust, dt, (p, k) => {
        p.vy += 70 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        css(p.el, { opacity: (1 - k).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)` });
      });
    };
  }

  // ---------- 14. DESK SLAM ----------
  function initDeskSlam(fx) {
    const cracks = svgEl("svg", { width: 240, height: 130, viewBox: "-120 -65 240 130" }, { position: "fixed", opacity: "0" });
    const crackPaths = [
      "M0 0 L-18 -14 L-48 -18 L-84 -40",
      "M0 0 L24 -16 L58 -12 L96 -28",
      "M0 0 L-28 12 L-64 26 L-98 20",
      "M0 0 L20 18 L54 30 L92 44",
      "M0 0 L-4 -28 L12 -52",
      "M0 0 L4 26 L-12 48",
      "M-18 -14 L-32 4", "M24 -16 L36 6"
    ].map((d) => {
      const p = svgEl("path", { d, fill: "none", stroke: "#f8fafc", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round", pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": 100 });
      cracks.appendChild(p);
      return p;
    });

    const ring1 = h("div", { position: "fixed", border: "3px solid rgba(251,191,36,0.95)", "border-radius": "50%", opacity: "0" });
    const ring2 = h("div", { position: "fixed", border: "2px solid rgba(248,113,113,0.9)", "border-radius": "50%", opacity: "0" });
    const flash = makePlate(fx.box, "radial-gradient(circle, rgba(255,255,255,0.92), rgba(251,191,36,0.4), rgba(255,255,255,0))", "none", 999);
    const slamTxt = h("div", {
      position: "fixed", padding: "2px 8px", "border-radius": "6px",
      "background-color": "rgba(127,29,29,0.94)", border: "1.5px solid #f87171",
      color: "#fef2f2", font: "900 11px/1.2 system-ui,sans-serif", "letter-spacing": "0.08em", opacity: "0"
    }, { textContent: "SLAM" });
    fx.box.append(cracks, ring1, ring2, slamTxt);

    const b0 = mergeRects(fx.lastRects);
    const shards = [];
    for (let i = 0; i < pCount(12); i += 1) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(95, 220);
      const el = svgEl("svg", { width: 10, height: 10, viewBox: "-5 -5 10 10" }, { position: "fixed", left: "0", top: "0" });
      el.appendChild(svgEl("polygon", { points: "-4,-2 4,-4 2,4 -3,3", fill: pick(["#f8fafc", "#fde047", "#fca5a5"]) }));
      fx.box.appendChild(el);
      shards.push({ el, x: b0.left + b0.width / 2, y: b0.top + b0.height / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, r: rand(0, 360), vr: rand(-420, 420), age: 0, life: rand(0.55, 1.05) });
    }
    triggerVignette("rgba(239,68,68,0.34)", 360);

    fx.update = (dt, t, rects, b) => {
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const e = env(t, fx.dur, 0.04, 0.85);
      const draw = clamp(t / 0.14, 0, 1);
      const shk = intensityCfg().shake;
      const jx = t < 0.36 ? Math.sin(t * 100) * (1 - t / 0.36) * 7 * shk : 0;
      const jy = t < 0.36 ? Math.cos(t * 88) * (1 - t / 0.36) * 4 * shk : 0;
      fx.box.style.setProperty("transform", jx || jy ? `translate3d(${jx.toFixed(1)}px, ${jy.toFixed(1)}px, 0)` : "");

      crackPaths.forEach((p) => p.setAttribute("stroke-dashoffset", String((1 - draw) * 100)));
      css(cracks, { left: cx - 120 + "px", top: cy - 65 + "px", opacity: (e * 0.92).toFixed(3), filter: "drop-shadow(0 0 5px rgba(0,0,0,0.9))" });
      const r1 = 18 + t * 170, r2 = Math.max(4, (t - 0.07) * 215);
      css(ring1, { left: cx - r1 + "px", top: cy - r1 * 0.55 + "px", width: r1 * 2 + "px", height: r1 * 1.1 + "px", opacity: clamp(1 - t / 0.55, 0, 0.95).toFixed(3) });
      css(ring2, { left: cx - r2 + "px", top: cy - r2 * 0.55 + "px", width: r2 * 2 + "px", height: r2 * 1.1 + "px", opacity: (t > 0.07 ? clamp(1 - (t - 0.07) / 0.65, 0, 0.88) : 0).toFixed(3) });
      css(flash, { left: cx - 80 + "px", top: cy - 42 + "px", width: "160px", height: "84px", opacity: clamp(1 - t / 0.24, 0, 0.9).toFixed(3) });
      css(slamTxt, { left: cx - 24 + "px", top: Math.max(8, b.top - 30) + "px", opacity: (clamp(1 - (t - 0.2) / 0.9, 0, 1) * e).toFixed(3), transform: `scale(${lerp(1.5, 1, easeOutCubic(clamp(t / 0.16, 0, 1))).toFixed(2)})` });

      stepList(shards, dt, (p, k) => {
        p.vy += 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        css(p.el, { opacity: (1 - k * k).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.r.toFixed(0)}deg)` });
      });
    };
  }

  // ---------- 15. JUICER ----------
  function initJuicer(fx) {
    const wave = makePlate(fx.box, "linear-gradient(90deg, rgba(163,230,53,0.55), rgba(250,204,21,0.75), rgba(249,115,22,0.55))", "0 0 20px rgba(250,204,21,0.68)", 10);
    const wheel = svgEl("svg", { width: 28, height: 28, viewBox: "-14 -14 28 28" }, { position: "fixed", filter: "drop-shadow(0 2px 8px rgba(250,204,21,0.65))", opacity: "0" });
    wheel.append(svgEl("circle", { cx: 0, cy: 0, r: 12, fill: "#bef264", stroke: "#facc15", "stroke-width": 2.2 }));
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3;
      wheel.appendChild(svgEl("line", { x1: 0, y1: 0, x2: (Math.cos(a) * 10).toFixed(1), y2: (Math.sin(a) * 10).toFixed(1), stroke: "#fef9c3", "stroke-width": 1.6 }));
    }
    fx.box.appendChild(wheel);
    const bubbles = [], drops = [];
    let tb = 0;
    const b0 = mergeRects(fx.lastRects);
    for (let i = 0; i < pCount(10); i += 1) {
      const a = rand(0, Math.PI * 2);
      drops.push(spawnDot(fx.box, b0.left + b0.width / 2, b0.top + b0.height / 2, rand(5, 8), pick(["#fde047", "#a3e635", "#fb923c"]), Math.cos(a) * rand(60, 145), Math.sin(a) * rand(55, 115) - 55, rand(0.55, 0.95), "#facc15"));
    }

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.18, 0.58);
      css(wave, { left: b.left - 5 + "px", top: b.top - 3 + "px", width: b.width + 10 + "px", height: b.height + 6 + "px", opacity: (e * 0.74).toFixed(3), transform: `scaleY(${(1 + Math.sin(t * 9) * 0.08).toFixed(2)})` });
      css(wheel, { left: b.left - 22 + "px", top: b.top + b.height / 2 - 14 + "px", opacity: e.toFixed(3), transform: `rotate(${(t * 170).toFixed(0)}deg) scale(${easeOutBack(clamp(t / 0.35, 0, 1)).toFixed(2)})` });

      if (!fx.orphaned && t < fx.dur - 0.75) {
        tb += dt;
        while (tb >= 0.072 && bubbles.length < pCount(24)) {
          tb -= 0.072;
          const sz = rand(5, 13);
          const col = pick(["#fde047", "#a3e635", "#fb923c"]);
          const el = h("div", { position: "fixed", left: "0", top: "0", width: sz + "px", height: sz + "px", "border-radius": "50%", border: "1.6px solid " + col, "background-color": "rgba(255,255,255,0.22)" });
          fx.box.appendChild(el);
          bubbles.push({ el, x: rand(b.left, b.right), y: rand(b.top, b.bottom), vx: rand(-26, 26), vy: rand(-82, -32), age: 0, life: rand(0.6, 1.15) });
        }
      }
      stepList(bubbles, dt, (p, k) => {
        p.x += (p.vx + Math.sin(t * 8 + p.y * 0.05) * 14) * dt; p.y += p.vy * dt;
        css(p.el, { opacity: Math.sin(k * Math.PI).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${(0.6 + k * 0.8).toFixed(2)})` });
      });
      stepList(drops, dt, (p, k) => {
        p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        css(p.el, { opacity: (1 - k * k).toFixed(3), transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)` });
      });
    };
  }

  // ---------- 16. EL GOBLINO ----------
  let lastPtrX = innerWidth / 2;
  let lastPtrY = innerHeight / 2;
  let ptrCount = 0;
  const onPtrMove = (ev) => { lastPtrX = ev.clientX; lastPtrY = ev.clientY; };
  function holdPtr(on) {
    if (on) { ptrCount += 1; if (ptrCount === 1) window.addEventListener("pointermove", onPtrMove, { passive: true }); }
    else { ptrCount = Math.max(0, ptrCount - 1); if (ptrCount === 0) window.removeEventListener("pointermove", onPtrMove); }
  }

  function initElGoblino(fx) {
    holdPtr(true);
    fx.onEnd = () => holdPtr(false);
    triggerVignette("rgba(127,29,29,0.42)", 650);

    const eyes = svgEl("svg", { width: 68, height: 24, viewBox: "0 0 68 24" }, { position: "fixed", filter: "drop-shadow(0 0 10px rgba(250,204,21,0.9))", opacity: "0" });
    const pupL = svgEl("ellipse", { cx: 18, cy: 12, rx: 1.8, ry: 4.1, fill: "#18181b" });
    const pupR = svgEl("ellipse", { cx: 50, cy: 12, rx: 1.8, ry: 4.1, fill: "#18181b" });
    eyes.append(
      svgEl("path", { d: "M6 12 Q18 2 28 15 Q17 19 6 12 Z", fill: "#facc15", stroke: "#422006", "stroke-width": 1.2 }),
      svgEl("path", { d: "M62 12 Q50 2 40 15 Q51 19 62 12 Z", fill: "#facc15", stroke: "#422006", "stroke-width": 1.2 }),
      pupL, pupR
    );

    const slashes = svgEl("svg", { width: 128, height: 52, viewBox: "0 0 128 52" }, { position: "fixed", opacity: "0" });
    const pairs = [["M14 4 L52 48", 0], ["M46 2 L82 50", 0.11], ["M78 6 L112 46", 0.22]].map(([d, dl]) => {
      const outer = svgEl("path", { d, fill: "none", stroke: "#dc2626", "stroke-width": 5, "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": 100 });
      const core = svgEl("path", { d, fill: "none", stroke: "#fef2f2", "stroke-width": 1.8, "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": 100 });
      slashes.append(outer, core);
      return { outer, core, dl };
    });
    const aura = makePlate(fx.box, "radial-gradient(ellipse, rgba(127,29,29,0.6), rgba(24,24,27,0.28), rgba(0,0,0,0))", "none", 999);
    fx.box.append(eyes, slashes);

    fx.update = (dt, t, rects, b) => {
      const e = env(t, fx.dur, 0.24, 0.65);
      const blink = (t > 1.3 && t < 1.44) || (t > 2.6 && t < 2.72) ? 0.12 : 1;
      const cx = b.left + b.width / 2;
      const ex = cx - 34, ey = Math.max(6, b.top - 30);
      const dx = clamp((lastPtrX - cx) / 160, -1, 1) * 3.8;
      const dy = clamp((lastPtrY - ey) / 160, -1, 1) * 1.8;
      pupL.setAttribute("cx", (18 + dx).toFixed(1));
      pupL.setAttribute("cy", (12 + dy).toFixed(1));
      pupR.setAttribute("cx", (50 + dx).toFixed(1));
      pupR.setAttribute("cy", (12 + dy).toFixed(1));

      css(aura, { left: b.left - 22 + "px", top: b.top - 32 + "px", width: b.width + 44 + "px", height: b.height + 48 + "px", opacity: (e * 0.88).toFixed(3) });
      css(eyes, { left: ex + "px", top: ey + "px", opacity: e.toFixed(3), transform: `translate3d(0, ${(Math.sin(t * 6.5) * 1.5).toFixed(1)}px, 0) scaleY(${blink})` });

      const sp = clamp((t - 0.55) / 0.34, 0, 1);
      pairs.forEach(({ outer, core, dl }) => {
        const loc = clamp((sp - dl) * 1.55, 0, 1);
        outer.setAttribute("stroke-dashoffset", String((1 - loc) * 100));
        core.setAttribute("stroke-dashoffset", String((1 - loc) * 100));
      });
      const fade = t > 0.55 ? clamp(1 - (t - 0.95) / 1.0, 0, 1) : 0;
      css(slashes, { left: cx - 64 + "px", top: b.top + b.height / 2 - 26 + "px", opacity: (e * fade).toFixed(3), filter: "drop-shadow(0 0 8px #ef4444)" });
    };
  }

  const INIT_MAP = {
    megacook: initMegacook, swarm_it: initSwarmIt, zerg_it: initZergIt,
    let_it_cook: initLetItCook, dont_overcook: initDontOvercook, git_thing: initGitThing,
    make_no_mistakes: initMakeNoMistakes, hallucinate: initHallucinate,
    token_smash: initTokenSmash, slop_prompt: initSlopPrompt,
    go_agane: initGoAgane, six_consoles: initSixConsoles, cheeto: initCheeto,
    desk_slam: initDeskSlam, juicer: initJuicer, el_goblino: initElGoblino
  };

  // ---------- Animation Loop ----------
  function disposeEffect(fx) {
    if (typeof fx.onEnd === "function") {
      try { fx.onEnd(); } catch {}
      fx.onEnd = null;
    }
    fx.box.remove();
  }

  function tick(nowMs) {
    if (!activeEffects.length) { rafId = 0; cleanupOverlayIfIdle(); return; }
    const dt = clamp((nowMs - lastFrameMs) / 1000, 0.001, 0.05);
    lastFrameMs = nowMs;

    for (let i = activeEffects.length - 1; i >= 0; i -= 1) {
      const fx = activeEffects[i];
      fx.elapsed += dt;
      if (fx.editor && !fx.orphaned && (fx.dirty || nowMs - fx.lastMeasure >= MIRROR_MS)) {
        fx.dirty = false;
        fx.lastMeasure = nowMs;
        const fresh = getMatchRects(fx.editor, fx.def, fx.occ);
        if (fresh) fx.lastRects = fresh;
        else if (!fx.manual && fx.editor.isConnected && findMatches(getEditorText(fx.editor), fx.def.pattern).length > 0) {
          // keep last known rect
        } else if (fx.manual) {
          fx.lastRects = fallbackRect(fx.editor);
        } else {
          fx.orphaned = true;
          fx.elapsed = Math.max(fx.elapsed, fx.dur - 0.52);
        }
      }
      if (fx.elapsed >= fx.dur) {
        disposeEffect(fx);
        activeEffects.splice(i, 1);
        updateActiveBadge();
        continue;
      }
      const bounds = mergeRects(fx.lastRects);
      if (bounds) fx.update(dt, fx.elapsed, fx.lastRects, bounds);
    }

    if (activeEffects.length) rafId = requestAnimationFrame(tick);
    else { rafId = 0; cleanupOverlayIfIdle(); }
  }

  function launch(editor, def, occIdx, manual) {
    const init = INIT_MAP[def.key];
    if (!init) return;
    const cap = intensityCfg().maxActive;
    while (activeEffects.length >= cap) disposeEffect(activeEffects.shift());
    const box = h("div", { position: "fixed", inset: "0", "pointer-events": "none" });
    getOverlay().appendChild(box);
    const fx = {
      editor, def, occ: occIdx, manual: Boolean(manual), box,
      dur: def.dur, elapsed: 0, orphaned: false, dirty: false,
      lastMeasure: performance.now(),
      lastRects: getMatchRects(editor, def, occIdx) || fallbackRect(editor),
      update: () => {}, onEnd: null
    };
    init(fx);
    playSfx(def.key);
    activeEffects.push(fx);
    syncEnvListeners(true);
    updateActiveBadge();
    if (!rafId) { lastFrameMs = performance.now(); rafId = requestAnimationFrame(tick); }
  }

  function clearActive() {
    while (activeEffects.length) disposeEffect(activeEffects.pop());
    cleanupOverlayIfIdle();
  }

  // ---------- Editor Tracking ----------
  function snapshotCounts(text) {
    const m = new Map();
    for (const def of PHRASES) m.set(def.key, findMatches(text, def.pattern).length);
    return { version: patternVersion, counts: m };
  }

  function rememberCounts(editor) {
    editorStates.set(editor, snapshotCounts(getEditorText(editor)));
  }

  function scanEditor(editor) {
    const text = getEditorText(editor);
    const st = editorStates.get(editor);
    if (!st || st.version !== patternVersion) {
      editorStates.set(editor, snapshotCounts(text));
      return;
    }
    const calm = !settings.ignoreReduced && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const caret = getCaretOffset(editor);
    for (const def of PHRASES) {
      const matches = findMatches(text, def.pattern);
      const prev = st.counts.get(def.key) || 0;
      if (matches.length > prev && !settings.off[def.key] && !calm) {
        launch(editor, def, pickMatchIndex(matches, caret), false);
      }
      st.counts.set(def.key, matches.length);
    }
  }

  const editorFromEvent = (ev) => (uiHost && ev.composedPath().includes(uiHost) ? null : getEditor(ev.composedPath()[0]));

  document.addEventListener("focusin", (ev) => {
    const ed = editorFromEvent(ev);
    if (!ed) return;
    lastEditor = ed;
    const st = editorStates.get(ed);
    if (!st || st.version !== patternVersion) rememberCounts(ed);
  }, true);

  document.addEventListener("paste", (ev) => {
    if (settings.pasteTrigger) return;
    const ed = editorFromEvent(ev);
    if (!ed) return;
    pastePending.add(ed);
    setTimeout(() => pastePending.delete(ed), 140);
  }, true);

  const onInput = (ev) => {
    const ed = editorFromEvent(ev);
    if (!ed) return;
    if (pastePending.has(ed)) {
      pastePending.delete(ed);
      rememberCounts(ed);
      return;
    }
    scanEditor(ed);
  };
  document.addEventListener("input", onInput, true);
  document.addEventListener("compositionend", onInput, true);
  document.addEventListener("keyup", (ev) => {
    if (ev.key === "Enter") {
      const ed = editorFromEvent(ev);
      if (ed) setTimeout(() => { if (ed.isConnected) rememberCounts(ed); }, 150);
    }
  }, true);

  function triggerEffect(def) {
    const ed = lastEditor && lastEditor.isConnected ? lastEditor : null;
    const occ = ed ? Math.max(0, findMatches(getEditorText(ed), def.pattern).length - 1) : 0;
    launch(ed, def, occ, true);
  }

  // ---------- Shadow DOM Control Deck UI ----------
  function showToast(msg) {
    ensureUiShell();
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl && toastEl.classList.remove("show"), 1900);
  }

  function updateActiveBadge() {
    if (!activeChipEl || !activeCountText) return;
    const n = activeEffects.length;
    activeChipEl.classList.toggle("on", n > 0);
    activeCountText.textContent = n === 1 ? "1 active" : `${n} active`;
    if (stopIconBtn) stopIconBtn.disabled = n === 0;
  }

  function syncTheme() {
    if (!uiHost) return;
    uiHost.setAttribute("data-theme", settings.theme);
    uiHost.setAttribute("data-reduce", settings.ignoreReduced ? "0" : "1");
  }

  function syncLauncher() {
    ensureUiShell();
    if (!launcherEl) return;
    launcherEl.classList.toggle("show", Boolean(settings.launcher));
    if (settings.launcherPos) {
      const x = clamp(settings.launcherPos.x, 8, Math.max(8, innerWidth - 52));
      const y = clamp(settings.launcherPos.y, 8, Math.max(8, innerHeight - 52));
      css(launcherEl, { left: x + "px", top: y + "px", right: "auto", bottom: "auto" });
    } else {
      css(launcherEl, { left: "auto", top: "auto", right: "14px", bottom: "84px" });
    }
  }

  const PANEL_CSS = `
    :host{--bg:#12121a;--card:#1a1a25;--card2:#212130;--line:#2b2b3d;--tx:#f4f4f7;--mut:#9ca3af;--acc:#a78bfa;--acc2:#7c3aed;--acc-bg:rgba(167,139,250,0.16);--ok:#34d399;--sh:0 20px 60px rgba(0,0,0,0.58);font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--tx);-webkit-tap-highlight-color:transparent}
    @media (prefers-color-scheme:light){:host([data-theme="auto"]){--bg:#ffffff;--card:#f5f5f8;--card2:#ececf2;--line:#dcdce6;--tx:#18181f;--mut:#64748b;--acc:#7c3aed;--acc2:#6d28d9;--acc-bg:rgba(124,58,237,0.12);--sh:0 18px 50px rgba(15,23,42,0.22)}}
    :host([data-theme="light"]){--bg:#ffffff;--card:#f5f5f8;--card2:#ececf2;--line:#dcdce6;--tx:#18181f;--mut:#64748b;--acc:#7c3aed;--acc2:#6d28d9;--acc-bg:rgba(124,58,237,0.12);--sh:0 18px 50px rgba(15,23,42,0.22)}
    *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
    .launcher{position:fixed;right:14px;bottom:84px;z-index:2147483646;width:44px;height:44px;border-radius:14px;border:1px solid var(--line);background:var(--bg);color:var(--acc);display:none;align-items:center;justify-content:center;cursor:grab;box-shadow:var(--sh);touch-action:none;transition:transform .2s cubic-bezier(.22,1,.36,1),border-color .2s}
    .launcher.show{display:flex}
    .launcher:hover{border-color:var(--acc);transform:translateY(-2px)}
    .launcher:active{cursor:grabbing;transform:scale(.94)}
    .toast{position:fixed;left:50%;bottom:20px;z-index:2147483647;padding:7px 13px;border-radius:999px;background:var(--card2);border:1px solid var(--line);color:var(--tx);font-size:12px;font-weight:600;box-shadow:var(--sh);pointer-events:none;opacity:0;transform:translate3d(-50%,12px,0) scale(.96);transition:opacity .2s,transform .26s cubic-bezier(.22,1,.36,1)}
    .toast.show{opacity:1;transform:translate3d(-50%,0,0) scale(1)}
    .backdrop{position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.38);opacity:0;pointer-events:none;transition:opacity .22s ease;display:none}
    .backdrop.open{display:block}
    .backdrop.vis{opacity:1;pointer-events:auto}
    .panel{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:min(392px,calc(100vw - 24px));max-height:min(82dvh,660px);display:none;flex-direction:column;border-radius:18px;background:var(--bg);color:var(--tx);border:1px solid var(--line);box-shadow:var(--sh);overflow:hidden;opacity:0;transform:translate3d(0,18px,0) scale(.96);transition:opacity .22s ease,transform .28s cubic-bezier(.22,1,.36,1)}
    .panel.open{display:flex}
    .panel.vis{opacity:1;transform:translate3d(0,0,0) scale(1)}
    .head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid var(--line)}
    .brand{display:flex;align-items:center;gap:8px;font-weight:750;font-size:14px;letter-spacing:-.01em}
    .badge-ico{width:26px;height:26px;border-radius:8px;background:var(--acc-bg);color:var(--acc);display:flex;align-items:center;justify-content:center}
    .ver{font:700 10px/1 ui-monospace,monospace;padding:3px 6px;border-radius:999px;background:var(--card2);color:var(--acc);border:1px solid var(--line)}
    .hacts{display:flex;align-items:center;gap:5px}
    .ibtn{height:30px;min-width:30px;padding:0 7px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--tx);display:inline-flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;font-size:11.5px;font-weight:600;transition:border-color .18s,background .18s,transform .16s cubic-bezier(.22,1,.36,1)}
    .ibtn:hover{border-color:var(--acc)}
    .ibtn:active{transform:scale(.92)}
    .ibtn:disabled{opacity:.42;cursor:not-allowed;transform:none}
    .ibtn.on{background:var(--acc-bg);border-color:var(--acc);color:var(--acc)}
    .tabs-wrap{padding:10px 14px 0}
    .seg{position:relative;display:grid;grid-template-columns:1fr 1fr;background:var(--card);border:1px solid var(--line);border-radius:11px;padding:3px}
    .seg-thumb{position:absolute;top:3px;bottom:3px;left:3px;width:calc(50% - 3px);border-radius:8px;background:var(--card2);border:1px solid var(--line);box-shadow:0 2px 6px rgba(0,0,0,.18);transition:transform .28s cubic-bezier(.32,.72,0,1)}
    .seg[data-tab="engine"] .seg-thumb{transform:translate3d(100%,0,0)}
    .seg button{position:relative;z-index:1;border:0;background:transparent;color:var(--mut);font:650 12px/1 system-ui,sans-serif;padding:8px 6px;cursor:pointer;transition:color .2s}
    .seg button.act{color:var(--tx)}
    .pane{display:none;flex:1;min-height:0;flex-direction:column}
    .pane.act{display:flex;animation:paneIn .22s ease}
    @keyframes paneIn{from{opacity:0;transform:translate3d(0,5px,0)}to{opacity:1;transform:none}}
    .tools{display:flex;flex-direction:column;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line)}
    .sbox{position:relative;display:flex;align-items:center}
    .sbox svg{position:absolute;left:10px;color:var(--mut);pointer-events:none}
    .sbox input{width:100%;height:34px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--tx);padding:0 10px 0 30px;font:500 12.5px system-ui,sans-serif;outline:none;transition:border-color .18s}
    .sbox input:focus{border-color:var(--acc)}
    .chips{display:flex;gap:6px;flex-wrap:wrap}
    .chip{height:26px;padding:0 10px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--mut);font:600 11px/1 system-ui,sans-serif;cursor:pointer;transition:all .18s}
    .chip.act{background:var(--acc-bg);border-color:var(--acc);color:var(--acc)}
    .list{overflow-y:auto;padding:8px 12px 12px;display:flex;flex-direction:column;gap:7px;flex:1;overscroll-behavior:contain}
    .card{border:1px solid var(--line);background:var(--card);border-radius:12px;overflow:hidden;transition:border-color .2s}
    .list>*,.eng>*{flex-shrink:0}
    .card.hide{display:none}
    .card.exp{border-color:var(--acc)}
    .card-top{display:flex;align-items:center;gap:8px;padding:9px 10px}
    .dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
    .meta{flex:1;min-width:0;cursor:pointer;user-select:none}
    .name{font-size:12.5px;font-weight:650;line-height:1.25;display:flex;align-items:center;gap:6px}
    .gtag{font:600 9px/1 ui-monospace,monospace;padding:2px 5px;border-radius:5px;background:var(--card2);color:var(--mut);text-transform:uppercase}
    .hint{font-size:11px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
    .chev{color:var(--mut);transition:transform .24s cubic-bezier(.22,1,.36,1)}
    .card.exp .chev{transform:rotate(180deg);color:var(--acc)}
    .sw{position:relative;width:34px;height:20px;border-radius:999px;background:var(--line);border:0;padding:0;cursor:pointer;flex-shrink:0;transition:background .22s}
    .sw::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.3);transition:transform .26s cubic-bezier(.32,1.25,.5,1)}
    .sw[aria-checked="true"]{background:var(--acc)}
    .sw[aria-checked="true"]::after{transform:translate3d(14px,0,0)}
    .play{width:28px;height:28px;border-radius:8px;border:1px solid var(--line);background:var(--card2);color:var(--tx);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:border-color .18s,color .18s,transform .16s}
    .play:hover{border-color:var(--acc);color:var(--acc)}
    .play.pop{animation:btnPop .28s ease}
    @keyframes btnPop{0%{transform:scale(.85)}55%{transform:scale(1.12)}100%{transform:scale(1)}}
    .acc{display:grid;grid-template-rows:0fr;transition:grid-template-rows .26s cubic-bezier(.22,1,.36,1)}
    .card.exp .acc{grid-template-rows:1fr}
    .acc-in{overflow:hidden}
    .acc-body{padding:0 10px 10px;border-top:1px solid var(--line);padding-top:8px;display:flex;flex-direction:column;gap:5px}
    .lbl-sm{font:600 10.5px/1.2 ui-monospace,monospace;color:var(--mut);text-transform:uppercase;letter-spacing:.05em}
    .tin{width:100%;height:32px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--tx);padding:0 9px;font:500 12px ui-monospace,monospace;outline:none}
    .tin:focus{border-color:var(--acc)}
    .eng{overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:10px;flex:1;overscroll-behavior:contain}
    .grp{border:1px solid var(--line);background:var(--card);border-radius:12px;padding:10px 11px;display:flex;flex-direction:column;gap:9px}
    .row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px}
    .row-sub{font-size:11px;color:var(--mut);margin-top:1px}
    .pill-sel{display:flex;gap:4px;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:2px}
    .pill-sel button{border:0;background:transparent;color:var(--mut);font:650 11px/1 system-ui,sans-serif;padding:5px 8px;border-radius:7px;cursor:pointer;transition:all .18s}
    .pill-sel button.act{background:var(--acc-bg);color:var(--acc)}
    input[type="range"]{width:118px;accent-color:var(--acc);cursor:pointer}
    .jbox{width:100%;height:88px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--tx);padding:7px 9px;font:500 11px/1.35 ui-monospace,monospace;resize:vertical;outline:none}
    .jbox:focus{border-color:var(--acc)}
    .btn-row{display:flex;gap:6px;flex-wrap:wrap}
    .btn-row .ibtn{flex:1;height:31px}
    .note{padding:7px 14px;font-size:11px;background:var(--acc-bg);color:var(--acc);border-bottom:1px solid var(--line)}
    .foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 14px;border-top:1px solid var(--line);font-size:11px;color:var(--mut)}
    .live{display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border-radius:999px;background:var(--card);border:1px solid var(--line);font-weight:600}
    .live .ldot{width:7px;height:7px;border-radius:50%;background:var(--mut)}
    .live.on{color:var(--ok);border-color:rgba(52,211,153,.45)}
    .live.on .ldot{background:var(--ok);box-shadow:0 0 8px var(--ok)}
    @media (max-width:520px){
      .panel{left:0;right:0;bottom:0;width:100vw;max-height:82dvh;border-radius:20px 20px 0 0;border-bottom:0;padding-bottom:env(safe-area-inset-bottom);transform:translate3d(0,100%,0)}
      .panel.vis{transform:translate3d(0,0,0)}
    }
    @media (prefers-reduced-motion:reduce){
      :host([data-reduce="1"]) .panel,:host([data-reduce="1"]) .backdrop,:host([data-reduce="1"]) .seg-thumb,:host([data-reduce="1"]) .acc,:host([data-reduce="1"]) .sw::after,:host([data-reduce="1"]) .toast{transition:none}
      :host([data-reduce="1"]) .pane.act,:host([data-reduce="1"]) .play.pop{animation:none}
    }
  `;

  function makeSwitch(checked, onToggle, label) {
    const b = h("button", null, { type: "button", className: "sw" });
    b.setAttribute("role", "switch");
    b.setAttribute("aria-checked", String(Boolean(checked)));
    b.setAttribute("aria-label", label);
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const next = b.getAttribute("aria-checked") !== "true";
      b.setAttribute("aria-checked", String(next));
      onToggle(next);
    });
    return b;
  }

  function makeSegSelector(options, current, onPick) {
    const wrap = h("div", null, { className: "pill-sel" });
    const btns = options.map(([val, lbl]) => {
      const b = h("button", null, { type: "button", textContent: lbl, className: val === current ? "act" : "" });
      b.addEventListener("click", () => {
        btns.forEach((x) => x.classList.remove("act"));
        b.classList.add("act");
        onPick(val);
      });
      wrap.appendChild(b);
      return b;
    });
    return wrap;
  }

  function ensureUiShell() {
    if (uiHost && uiHost.isConnected) return;
    uiHost = document.createElement("div");
    uiHost.setAttribute("id", "catchphrase-fx-ui-host");
    const root = uiHost.attachShadow({ mode: "open" });
    const style = h("style", null, { textContent: PANEL_CSS });

    const backdrop = h("div", null, { className: "backdrop" });
    backdrop.addEventListener("click", closePanel);

    launcherEl = h("button", null, { type: "button", className: "launcher", title: "Catchphrase FX (Alt+Shift+X)" });
    launcherEl.setAttribute("aria-label", "Open Catchphrase FX settings");
    launcherEl.appendChild(ICONS.spark());

    let dragState = null;
    launcherEl.addEventListener("pointerdown", (ev) => {
      const r = launcherEl.getBoundingClientRect();
      dragState = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, ox: r.left, oy: r.top, moved: false };
      launcherEl.setPointerCapture(ev.pointerId);
    });
    launcherEl.addEventListener("pointermove", (ev) => {
      if (!dragState || ev.pointerId !== dragState.id) return;
      const dx = ev.clientX - dragState.sx, dy = ev.clientY - dragState.sy;
      if (!dragState.moved && Math.hypot(dx, dy) < 6) return;
      dragState.moved = true;
      const x = clamp(dragState.ox + dx, 8, Math.max(8, innerWidth - 52));
      const y = clamp(dragState.oy + dy, 8, Math.max(8, innerHeight - 52));
      css(launcherEl, { left: x + "px", top: y + "px", right: "auto", bottom: "auto" });
      settings.launcherPos = { x, y };
    });
    launcherEl.addEventListener("pointerup", (ev) => {
      if (!dragState || ev.pointerId !== dragState.id) return;
      const moved = dragState.moved;
      dragState = null;
      if (moved) saveSettings();
      else togglePanel();
    });

    toastEl = h("div", null, { className: "toast" });
    panelEl = h("div", null, { className: "panel" });
    panelEl.setAttribute("role", "dialog");
    panelEl.setAttribute("aria-label", "Catchphrase FX Settings");
    ["keydown", "keyup", "keypress", "input", "paste"].forEach((type) =>
      panelEl.addEventListener(type, (ev) => {
        if (ev.key === "Escape") closePanel();
        ev.stopPropagation();
      })
    );

    root.append(style, backdrop, launcherEl, panelEl, toastEl);
    panelEl._backdrop = backdrop;
    document.documentElement.appendChild(uiHost);
    syncTheme();
    syncLauncher();
  }

  function renderPanelBody() {
    if (!panelEl) return;
    panelEl.textContent = "";

    // Header
    const head = h("div", null, { className: "head" });
    const brand = h("div", null, { className: "brand" });
    const bIco = h("span", null, { className: "badge-ico" });
    bIco.appendChild(ICONS.spark());
    brand.append(bIco, "Catchphrase FX", h("span", null, { className: "ver", textContent: "v" + VERSION }));

    const hacts = h("div", null, { className: "hacts" });
    const randBtn = h("button", null, { type: "button", className: "ibtn", title: "Preview random effect" });
    randBtn.append(ICONS.shuffle());
    randBtn.addEventListener("click", () => {
      const d = pick(PHRASES);
      triggerEffect(d);
      showToast("Previewing " + d.label);
    });
    const sfxBtn = h("button", null, { type: "button", className: "ibtn" + (settings.sfx ? " on" : ""), title: "Toggle Web Audio SFX" });
    sfxBtn.appendChild(settings.sfx ? ICONS.volOn() : ICONS.volOff());
    sfxBtn.addEventListener("click", () => {
      settings.sfx = !settings.sfx;
      saveSettings();
      sfxBtn.classList.toggle("on", settings.sfx);
      sfxBtn.textContent = "";
      sfxBtn.appendChild(settings.sfx ? ICONS.volOn() : ICONS.volOff());
      if (settings.sfx) playSfx("make_no_mistakes");
      showToast(settings.sfx ? "SFX enabled" : "SFX muted");
    });
    const closeBtn = h("button", null, { type: "button", className: "ibtn", title: "Close (Esc)" });
    closeBtn.appendChild(ICONS.close());
    closeBtn.addEventListener("click", closePanel);
    hacts.append(randBtn, sfxBtn, closeBtn);
    head.append(brand, hacts);
    panelEl.appendChild(head);

    if (!settings.ignoreReduced && matchMedia("(prefers-reduced-motion: reduce)").matches) {
      panelEl.appendChild(h("div", null, { className: "note", textContent: "Reduced motion detected — typing triggers paused (Preview still works)." }));
    }

    // Segmented Tabs
    const tabsWrap = h("div", null, { className: "tabs-wrap" });
    const seg = h("div", null, { className: "seg" });
    seg.setAttribute("data-tab", "phrases");
    const thumb = h("div", null, { className: "seg-thumb" });
    const tabP = h("button", null, { type: "button", className: "act", textContent: "Phrases (" + PHRASES.length + ")" });
    const tabE = h("button", null, { type: "button", textContent: "Engine" });
    seg.append(thumb, tabP, tabE);
    tabsWrap.appendChild(seg);
    panelEl.appendChild(tabsWrap);

    const panePhrases = h("div", null, { className: "pane act" });
    const paneEngine = h("div", null, { className: "pane" });

    function setTab(which) {
      seg.setAttribute("data-tab", which);
      tabP.classList.toggle("act", which === "phrases");
      tabE.classList.toggle("act", which === "engine");
      panePhrases.classList.toggle("act", which === "phrases");
      paneEngine.classList.toggle("act", which === "engine");
    }
    tabP.addEventListener("click", () => setTab("phrases"));
    tabE.addEventListener("click", () => setTab("engine"));

    // --- Phrases Pane ---
    const tools = h("div", null, { className: "tools" });
    const sbox = h("div", null, { className: "sbox" });
    const searchIn = h("input", null, { type: "text", placeholder: "Search phrase, hint, or trigger..." });
    sbox.append(ICONS.search(), searchIn);

    let activeCat = "All";
    const chips = h("div", null, { className: "chips" });
    const chipBtns = ["All", "AI Arc", "Classic"].map((cat) => {
      const cb = h("button", null, { type: "button", className: "chip" + (cat === "All" ? " act" : ""), textContent: cat });
      cb.addEventListener("click", () => {
        activeCat = cat;
        chipBtns.forEach((x) => x.classList.toggle("act", x.textContent === cat));
        applyFilter();
      });
      chips.appendChild(cb);
      return cb;
    });
    tools.append(sbox, chips);

    const list = h("div", null, { className: "list" });
    const cards = [];
    const switches = [];

    for (const def of PHRASES) {
      const card = h("div", null, { className: "card" });
      const top = h("div", null, { className: "card-top" });
      const dot = h("span", { "background-color": def.color }, { className: "dot" });

      const meta = h("div", null, { className: "meta" });
      const nm = h("div", null, { className: "name" });
      nm.append(def.label, h("span", null, { className: "gtag", textContent: def.group }));
      const hint = h("div", null, { className: "hint", textContent: def.hint });
      meta.append(nm, hint);

      const chev = h("span", null, { className: "chev" });
      chev.appendChild(ICONS.chevron());
      meta.addEventListener("click", () => card.classList.toggle("exp"));

      const sw = makeSwitch(!settings.off[def.key], (on) => {
        settings.off[def.key] = !on;
        saveSettings();
      }, "Enable " + def.label);
      switches.push({ sw, def });

      const play = h("button", null, { type: "button", className: "play", title: "Preview " + def.label });
      play.appendChild(ICONS.play());
      play.addEventListener("click", (ev) => {
        ev.stopPropagation();
        play.classList.remove("pop");
        void play.offsetWidth;
        play.classList.add("pop");
        triggerEffect(def);
      });

      top.append(dot, meta, chev, sw, play);

      const acc = h("div", null, { className: "acc" });
      const accIn = h("div", null, { className: "acc-in" });
      const accBody = h("div", null, { className: "acc-body" });
      const lbl = h("div", null, { className: "lbl-sm", textContent: `Triggers (comma-separated) · ${def.dur.toFixed(1)}s` });
      const tin = h("input", null, {
        type: "text", className: "tin", maxLength: 140,
        value: settings.words[def.key] || def.words,
        placeholder: def.words
      });
      tin.addEventListener("change", () => {
        const cleaned = tin.value.trim();
        if (cleaned) settings.words[def.key] = cleaned;
        else delete settings.words[def.key];
        tin.value = cleaned || def.words;
        saveSettings();
        applyPatterns();
        showToast("Updated triggers for " + def.label);
      });
      accBody.append(lbl, tin);
      accIn.appendChild(accBody);
      acc.appendChild(accIn);
      card.append(top, acc);
      list.appendChild(card);
      cards.push({ card, def, tin });
    }

    function applyFilter() {
      const q = searchIn.value.trim().toLowerCase();
      for (const c of cards) {
        const catOk = activeCat === "All" || c.def.group === activeCat;
        const qOk = !q || c.def.label.toLowerCase().includes(q) || c.def.hint.toLowerCase().includes(q) || c.tin.value.toLowerCase().includes(q);
        c.card.classList.toggle("hide", !(catOk && qOk));
      }
    }
    searchIn.addEventListener("input", applyFilter);
    panePhrases.append(tools, list);

    // --- Engine Pane ---
    const eng = h("div", null, { className: "eng" });
    const gPerf = h("div", null, { className: "grp" });
    const rInt = h("div", null, { className: "row" });
    rInt.append(
      h("div", null, null, h("div", null)),
      makeSegSelector([["subtle", "Subtle"], ["normal", "Normal"], ["chaos", "Chaos"]], settings.intensity, (v) => {
        settings.intensity = v; saveSettings(); showToast("Intensity: " + v);
      })
    );
    rInt.firstChild.textContent = "Intensity";
    rInt.firstChild.appendChild(h("div", null, { className: "row-sub", textContent: "Particle density & concurrency" }));

    const scaleVal = h("span", null, { textContent: settings.scale.toFixed(1) + "x" });
    const scaleIn = h("input", null, { type: "range", min: "0.7", max: "1.4", step: "0.05", value: String(settings.scale) });
    scaleIn.addEventListener("input", () => {
      settings.scale = Number(scaleIn.value);
      scaleVal.textContent = settings.scale.toFixed(1) + "x";
    });
    scaleIn.addEventListener("change", saveSettings);
    const rScale = h("div", null, { className: "row" });
    const sLbl = h("div", null, { textContent: "FX Scale " });
    sLbl.appendChild(scaleVal);
    rScale.append(sLbl, scaleIn);

    const volVal = h("span", null, { textContent: settings.sfxVol + "%" });
    const volIn = h("input", null, { type: "range", min: "0", max: "100", step: "5", value: String(settings.sfxVol) });
    volIn.addEventListener("input", () => {
      settings.sfxVol = Number(volIn.value);
      volVal.textContent = settings.sfxVol + "%";
    });
    volIn.addEventListener("change", () => {
      saveSettings();
      if (settings.sfx) playSfx("git_thing");
    });
    const rVol = h("div", null, { className: "row" });
    const vLbl = h("div", null, { textContent: "SFX Volume " });
    vLbl.appendChild(volVal);
    rVol.append(vLbl, volIn);

    const rTheme = h("div", null, { className: "row" });
    rTheme.append(
      h("div", null, { textContent: "Theme" }),
      makeSegSelector([["auto", "Auto"], ["dark", "Dark"], ["light", "Light"]], settings.theme, (v) => {
        settings.theme = v; saveSettings(); syncTheme();
      })
    );
    gPerf.append(rInt, rScale, rVol, rTheme);

    const gBehav = h("div", null, { className: "grp" });
    const mkTogRow = (title, sub, val, cb) => {
      const r = h("div", null, { className: "row" });
      const left = h("div", null, { textContent: title });
      if (sub) left.appendChild(h("div", null, { className: "row-sub", textContent: sub }));
      r.append(left, makeSwitch(val, cb, title));
      return r;
    };
    gBehav.append(
      mkTogRow("Trigger on paste", "Fire FX when pasting matching phrases", settings.pasteTrigger, (v) => { settings.pasteTrigger = v; saveSettings(); }),
      mkTogRow("Screen vignette flash", "Subtle edge pulse on slam, cook & goblino", settings.vignette, (v) => { settings.vignette = v; saveSettings(); }),
      mkTogRow("Floating launcher button", "Draggable button for touch/mobile access", settings.launcher, (v) => { settings.launcher = v; saveSettings(); syncLauncher(); }),
      mkTogRow("Ignore reduced motion", "Run animations even if OS calm mode is on", settings.ignoreReduced, (v) => { settings.ignoreReduced = v; saveSettings(); syncTheme(); })
    );

    // Import / Export & Actions
    const gData = h("div", null, { className: "grp" });
    const jbox = h("textarea", null, { className: "jbox", placeholder: "Click Export to generate JSON, or paste backup JSON here to Import..." });
    const btnRow1 = h("div", null, { className: "btn-row" });
    const expBtn = h("button", null, { type: "button", className: "ibtn" });
    expBtn.append(ICONS.download(), "Export JSON");
    expBtn.addEventListener("click", () => {
      const txt = JSON.stringify(settings, null, 2);
      jbox.value = txt;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => showToast("Copied settings JSON")).catch(() => showToast("JSON ready below"));
      } else showToast("JSON ready below");
    });
    const impBtn = h("button", null, { type: "button", className: "ibtn" });
    impBtn.append(ICONS.upload(), "Import JSON");
    impBtn.addEventListener("click", () => {
      try {
        settings = normalizeSettings(JSON.parse(jbox.value));
        saveSettings();
        applyPatterns();
        syncTheme();
        syncLauncher();
        renderPanelBody();
        showToast("Settings imported");
      } catch {
        showToast("Invalid JSON backup");
      }
    });
    btnRow1.append(expBtn, impBtn);

    const btnRow2 = h("div", null, { className: "btn-row" });
    const togAllBtn = h("button", null, { type: "button", className: "ibtn", textContent: "Toggle all phrases" });
    togAllBtn.addEventListener("click", () => {
      const anyOn = PHRASES.some((d) => !settings.off[d.key]);
      for (const d of PHRASES) settings.off[d.key] = anyOn;
      for (const x of switches) x.sw.setAttribute("aria-checked", String(!anyOn));
      saveSettings();
      showToast(anyOn ? "All phrases disabled" : "All phrases enabled");
    });
    const rstBtn = h("button", null, { type: "button", className: "ibtn" });
    rstBtn.append(ICONS.reset(), "Reset defaults");
    rstBtn.addEventListener("click", () => {
      settings = normalizeSettings(DEFAULT_SETTINGS);
      saveSettings();
      applyPatterns();
      syncTheme();
      syncLauncher();
      renderPanelBody();
      showToast("Reset to v" + VERSION + " defaults");
    });
    btnRow2.append(togAllBtn, rstBtn);
    gData.append(jbox, btnRow1, btnRow2);
    eng.append(gPerf, gBehav, gData);
    paneEngine.appendChild(eng);

    panelEl.append(panePhrases, paneEngine);

    // Footer
    const foot = h("div", null, { className: "foot" });
    activeChipEl = h("span", null, { className: "live" });
    const ldot = h("span", null, { className: "ldot" });
    activeCountText = h("span", null, { textContent: "0 active" });
    activeChipEl.append(ldot, activeCountText);

    stopIconBtn = h("button", null, { type: "button", className: "ibtn" });
    stopIconBtn.append(ICONS.stop(), "Stop FX");
    stopIconBtn.addEventListener("click", clearActive);

    foot.append(activeChipEl, h("span", null, { textContent: "Alt+Shift+X" }), stopIconBtn);
    panelEl.appendChild(foot);
    updateActiveBadge();
  }

  function openPanel() {
    ensureUiShell();
    clearTimeout(panelCloseTimer);
    renderPanelBody();
    panelOpen = true;
    panelEl.classList.add("open");
    panelEl._backdrop.classList.add("open");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!panelOpen || !panelEl) return;
        panelEl.classList.add("vis");
        panelEl._backdrop.classList.add("vis");
      });
    });
  }

  function closePanel() {
    if (!panelEl || !panelOpen) return;
    panelOpen = false;
    panelEl.classList.remove("vis");
    panelEl._backdrop.classList.remove("vis");
    clearTimeout(panelCloseTimer);
    panelCloseTimer = setTimeout(() => {
      if (!panelOpen && panelEl) {
        panelEl.classList.remove("open");
        panelEl._backdrop.classList.remove("open");
      }
    }, 240);
  }

  function togglePanel() {
    if (panelOpen) closePanel();
    else openPanel();
  }

  document.addEventListener("keydown", (ev) => {
    if (ev.altKey && ev.shiftKey && ev.code === "KeyX") {
      ev.preventDefault();
      togglePanel();
    }
  }, true);

  if (settings.launcher) syncLauncher();

  if (typeof GM_registerMenuCommand === "function") {
    GM_registerMenuCommand("Settings (Alt+Shift+X)", togglePanel);
    GM_registerMenuCommand("Preview Random FX", () => triggerEffect(pick(PHRASES)));
    GM_registerMenuCommand("Stop Active FX", clearActive);
    GM_registerMenuCommand("Toggle Floating Launcher", () => {
      settings.launcher = !settings.launcher;
      saveSettings();
      syncLauncher();
    });
  }
})();