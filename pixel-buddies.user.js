// ==UserScript==
// @name         Pixel Buddies for AI Chats
// @namespace    https://github.com/lushyDEE/userscripts
// @version      8.1.0
// @description  A small pixel pet that sits on your AI chat box, reacts while replies are written, and can be repainted in a built-in editor.
// @author       lushy
// @license      MIT
// @noframes
// @match        https://gemini.google.com/*
// @match        https://chatgpt.com/*
// @match        https://chat.openai.com/*
// @match        https://claude.ai/*
// @match        https://chat.deepseek.com/*
// @match        https://www.perplexity.ai/*
// @match        https://perplexity.ai/*
// @match        https://venice.ai/*
// @match        https://*.venice.ai/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==
(() => {
  "use strict";
  if (window.__pbLoaded) return;
  window.__pbLoaded = 1;

  const COLS = 16,
    ROWS = 14,
    MARGIN = 68,
    KEY = "pb_v5_cfg",
    CK = "pb_v5_custom";
  const DEF = {
    mascot: "auto",
    scale: 3,
    walk: 1,
    look: 1,
    sleep: 1,
    work: 1,
    type: 1,
    sfx: 1,
    hide: 0,
    aiWatch: 1,
    aiTricks: 1,
    xp: 0,
    style: {},
    speed: 54,
  };
  const GMg = typeof GM_getValue === "function",
    GMs = typeof GM_setValue === "function";
  const loadCfg = () => {
    try {
      const r = GMg ? GM_getValue(KEY, null) : localStorage.getItem(KEY);
      return Object.assign({}, DEF, r ? (typeof r === "string" ? JSON.parse(r) : r) : {});
    } catch {
      return { ...DEF };
    }
  };
  const saveCfg = (c) => {
    try {
      const s = JSON.stringify(c);
      GMs ? GM_setValue(KEY, s) : localStorage.setItem(KEY, s);
    } catch {}
  };
  let cfg = loadCfg();

  const VMS = ["auto", "spark", "halo", "tide", "mochi", "prism", "keyo"];
  const FNAMES = ["idle", "bk", "hp", "w1", "w2", "sl", "st", "gr", "wv", "dz"];
  cfg.scale = +cfg.scale;
  if (![2, 3, 4, 5].includes(cfg.scale)) cfg.scale = 3;
  if (!VMS.includes(cfg.mascot)) cfg.mascot = "auto";

  const norm = (rows) =>
    Array.from({ length: ROWS }, (_, i) => ((rows && rows[i]) || "").padEnd(COLS, ".").slice(0, COLS));
  const cloneM = (m) => ({
    n: m.n,
    p: m.p,
    a: m.a,
    s: m.s,
    ch: m.ch.slice(),
    f: m.f,
    k: { ...m.k },
    b: m.b.slice(),
    x: Object.fromEntries(Object.entries(m.x).map(([k, v]) => [k, { ...v }])),
  });

  let custom = (() => {
    try {
      const r = GMg ? GM_getValue(CK, null) : localStorage.getItem(CK);
      const o = r ? (typeof r === "string" ? JSON.parse(r) : r) : {};
      return o && typeof o === "object" ? o : {};
    } catch {
      return {};
    }
  })();
  const saveCustom = () => {
    try {
      const s = JSON.stringify(custom);
      GMs ? GM_setValue(CK, s) : localStorage.setItem(CK, s);
    } catch {}
  };

  const PROFILES = {
    gemini: {
      id: "spark",
      in: [
        "rich-textarea [contenteditable='true']",
        ".ql-editor[contenteditable='true']",
        "div[contenteditable='true'][aria-label*='prompt' i]",
        "[contenteditable='true'][role='textbox']",
      ],
      an: ["input-area-v2", ".input-area-container", ".text-input-field", "rich-textarea", "form"],
      st: [
        "button[aria-label*='Stop' i]",
        "button.send-button.stop",
        "button[data-testid='stop-button']",
        ".stop-icon",
        "mat-icon[data-mat-icon-name='stop']",
        "mat-icon[fonticon='stop']",
      ],
      w: ["stop"],
      c: ["#4285f4", "#6e6cf7", "#9b72cb", "#d96570", "#fde047"],
    },
    chatgpt: {
      id: "halo",
      in: [
        "#prompt-textarea",
        "textarea[data-id='root']",
        "div[contenteditable='true'][data-id]",
        "[contenteditable='true'][role='textbox']",
      ],
      an: ["form", "[data-testid='composer-background']", "fieldset"],
      st: [
        "button[data-testid='stop-button']",
        "button[aria-label='Stop generating']",
        "button[aria-label*='Stop' i]",
      ],
      w: ["stop"],
      c: ["#10a37f", "#5eead4", "#f8fafc", "#0d9488", "#0f172a"],
    },
    claude: {
      id: "mochi",
      in: [
        ".ProseMirror[contenteditable='true']",
        "div[data-placeholder][contenteditable='true']",
        "[contenteditable='true'][role='textbox']",
      ],
      an: ["fieldset", "form", "[data-testid='chat-input-ssr']"],
      st: ["button[aria-label*='Stop' i]", "button[data-testid='stop-button']"],
      w: ["stop"],
      c: ["#d97757", "#f3a683", "#fde68a", "#b45334", "#fb923c"],
    },
    deepseek: {
      id: "tide",
      in: ["#chat-input", "textarea[placeholder*='DeepSeek' i]", "textarea"],
      an: ["form", "fieldset", "main"],
      st: ["button[aria-label*='Stop' i]", "button[title*='Stop' i]"],
      w: ["stop", "停止"],
      c: ["#4d6bfe", "#38bdf8", "#bae6fd", "#1d4ed8", "#60a5fa"],
    },
    perplexity: {
      id: "prism",
      in: ["textarea[placeholder]", "textarea", "[contenteditable='true'][role='textbox']"],
      an: ["form", "fieldset"],
      st: ["button[aria-label*='Stop' i]", "button[aria-label*='Cancel' i]"],
      w: ["stop", "cancel"],
      c: ["#22b8cf", "#67e8f9", "#ecfeff", "#0891b2", "#a5f3fc"],
    },
    venice: {
      id: "keyo",
      in: [
        "textarea[placeholder*='message' i]",
        "textarea[placeholder*='Venice' i]",
        "textarea[placeholder]",
        "[contenteditable='true'][role='textbox']",
        "textarea",
        "[contenteditable='true']",
      ],
      an: ["form", "fieldset", "main"],
      st: [
        "button[aria-label*='Stop' i]",
        "button[title*='Stop' i]",
        "button[aria-label*='Cancel' i]",
        "button[data-testid*='stop' i]",
      ],
      w: ["stop", "cancel", "abort"],
      c: ["#3C8FDD", "#f4f4f0", "#0a1628", "#93c5fd", "#7ec0f7"],
    },
  };
  const hn = location.hostname;
  const PROF = hn.includes("gemini")
    ? PROFILES.gemini
    : hn.includes("chatgpt") || hn.includes("openai")
      ? PROFILES.chatgpt
      : hn.includes("claude")
        ? PROFILES.claude
        : hn.includes("deepseek")
          ? PROFILES.deepseek
          : hn.includes("venice")
            ? PROFILES.venice
            : PROFILES.perplexity;

  const M = {
    spark: {
      n: "Spark",
      p: "Gemini",
      a: "#4285f4",
      s: "#9b72cb",
      ch: ["#4285f4", "#f8fafc", "#d96570"],
      f: 1,
      k: {
        O: "#1e1b4b",
        B: "#4285f4",
        I: "#6e6cf7",
        V: "#9b72cb",
        R: "#d96570",
        W: "#ffffff",
        C: "#dbeafe",
        E: "#0f172a",
        P: "#f9a8d4",
        S: "#fde047",
      },
      b: [
        ".......OO.......",
        "......OBIO...S..",
        "......BWIB......",
        ".....BCWIIV.....",
        "...OOBWWIVVOO...",
        ".OOBBIIVVVVRRO..",
        ".OBBBEIVVEVRRO..",
        ".OOBBPIVVPRRBO..",
        "...OOBIVVRROO...",
        ".....BIVVRR.....",
        ".S...OIVVRO.....",
        "......BVRO......",
        "......O..O......",
        "................",
      ],
      x: {
        bk: { 6: ".OBBBIIVVVVRRO.." },
        hp: { 1: "S.....OBIO...S..", 7: ".OOBBPPVVPPBBO..", 10: ".S...OIVVRO..S.." },
        w1: { 10: ".S..OIVVRO......", 11: ".....BVO.O......", 12: ".....O...O......" },
        w2: { 10: ".S....OIVVRO....", 11: "......O.VRO.....", 12: "......O...O....." },
        sl: { 1: "......OBIO......", 6: ".OBBBOIVVOVRRO..", 10: ".....OIVVRO.....", 12: "................" },
        st: { 10: "....OOIVVROO....", 11: ".....OBVVBO.....", 12: ".....OOOOOO....." },
        gr: { 4: "..OOOBWWIVVOOO..", 5: "OOBBBIIVVVVRRBOO", 11: ".....BV..RO.....", 12: ".....O....O....." },
        wv: { 3: ".....BCWIIV..S..", 5: ".OOBBIIVVVVRROO.", 6: ".OBBBEIVVEVRRWO." },
        dz: { 1: "S.....OBIO..S...", 6: ".OBBBOIVVOVRRO..", 7: ".OOBBPIWWPRRBO.." },
      },
    },
    halo: {
      n: "Halo",
      p: "ChatGPT",
      a: "#10a37f",
      s: "#5eead4",
      ch: ["#10a37f", "#f8fafc", "#0f172a"],
      f: 1,
      k: {
        O: "#052e2b",
        G: "#10a37f",
        T: "#0d9488",
        M: "#5eead4",
        W: "#f8fafc",
        D: "#065f46",
        E: "#0f172a",
        P: "#99f6e4",
      },
      b: [
        ".....OOOOOO.....",
        "...OOGGMTTGOO...",
        "..OGMMWWGGTTGO..",
        ".OGMWWOOOWWMTGO.",
        ".OGWOOWWWWOWTGO.",
        "OGMOWWEWWEWOGDGO",
        "OGTOWWPWWPWOGDGO",
        "OGDOWWWWWWWOGDGO",
        ".OGOWWOOOOOWDGO.",
        ".OGTOGMMMMGDDGO.",
        "..OGGTTGGDDDGO..",
        "...OODDDDDDOO...",
        "....OO....OO....",
        "................",
      ],
      x: {
        bk: { 5: "OGMOWWWWWWWOGDGO", 6: "OGTOWWOWWOWOGDGO" },
        hp: { 5: "OGMOWWMWWMWOGDGO", 7: "OGDOWWWOOWWOGDGO" },
        w1: { 12: "...OO.....OO...." },
        w2: { 12: ".....OO..OO....." },
        sl: { 5: "OGMOWWWWWWWOGDGO", 6: "OGTOWWOWWOWOGDGO", 12: "................" },
        st: { 12: "...OO.OOOO.OO..." },
        gr: { 4: "OOGWOOWWWWOWTGOO", 12: "...O......O....." },
        wv: { 3: ".OGMWWOOOWWMTGOO", 4: ".OGWOOWWWWOWTGM." },
        dz: { 5: "OGMOWWOWWOWOGDGO", 7: "OGDOWWWOWWWOGDGO" },
      },
    },
    tide: {
      n: "Tide",
      p: "DeepSeek",
      a: "#4d6bfe",
      s: "#38bdf8",
      ch: ["#4d6bfe", "#e0f2fe", "#0284c7"],
      f: 1,
      k: {
        O: "#0f172a",
        D: "#1d4ed8",
        B: "#4d6bfe",
        L: "#60a5fa",
        S: "#bae6fd",
        W: "#f8fafc",
        E: "#020617",
        C: "#38bdf8",
        P: "#93c5fd",
      },
      b: [
        ".......C..C.....",
        "........CC......",
        "......OOOOOO....",
        "OO...OBBLLWBOO..",
        "OBO.OBBLBBBBBOO.",
        ".OBOOBBBBBBBBBO.",
        "..OBOBBBBWBEBBO.",
        "..OOBBBBBBPBBBO.",
        "...ODSSSSSSSSBO.",
        "....ODDBBBBDDDO.",
        ".....OODDDDDDO..",
        "......OO...OO...",
        "......O.....O...",
        "................",
      ],
      x: {
        bk: { 6: "..OBOBBBBBBBBBO." },
        hp: { 0: ".....C.C..C.C...", 1: "......CCCCCC....", 6: "..OBOBBBBWLBLBO.", 7: "..OOBBBBBPWWPBO." },
        w1: { 11: ".....OO.....OO..", 12: ".....O.......O.." },
        w2: { 11: ".......OO.OO....", 12: ".......O...O...." },
        sl: { 0: "................", 1: "................", 6: "..OBOBBBBBOBOBO.", 12: "................" },
        st: { 11: "......OO...OO...", 12: "......OOOOOOO..." },
        gr: { 3: "OO..OOBBLLWBOO..", 4: "OBOOBBBLBBBBBOO.", 11: ".....O.......O.." },
        wv: { 3: "OO...OBBLLWBOOC.", 4: "OBO.OBBLBBBBBOOC" },
        dz: { 6: "..OBOBBBBOBOBBO.", 7: "..OOBBBBBPWWPBO." },
      },
    },
    mochi: {
      n: "Mochi",
      p: "Claude",
      a: "#fb923c",
      s: "#fdba74",
      ch: ["#fb923c", "#fef3c7", "#7c2d12"],
      f: 1,
      k: {
        O: "#431407",
        L: "#84cc16",
        G: "#3f6212",
        H: "#fed7aa",
        T: "#fb923c",
        S: "#ea580c",
        E: "#1c1917",
        W: "#7c2d12",
        P: "#fda4af",
      },
      b: [
        "........LL......",
        ".......LLG......",
        ".......G........",
        ".....OOOOOO.....",
        "...OOHHHHHHOO...",
        "..OHHTTTTTTTTO..",
        ".OTTTETTTTETTTO.",
        ".OTPTTTWWTTTPTO.",
        ".OTTTTTTTTTTTTO.",
        "..OTTTTTTTTTTO..",
        "..OSSSSSSSSSSO..",
        "...OOOOOOOOOO...",
        "....OO....OO....",
        "................",
      ],
      x: {
        bk: { 6: ".OTTTOTTTTOTTTO." },
        hp: { 6: ".OTTTOTTTTOTTTO.", 7: ".OPPTTWWWWTTPPO." },
        w1: { 12: "...OO.....OO...." },
        w2: { 12: ".....OO..OO....." },
        sl: { 6: ".OTTTOTTTTOTTTO.", 12: "................" },
        st: { 12: "...OOO....OOO..." },
        gr: { 12: "....O......O...." },
        wv: { 2: ".......G.....OO.", 3: ".....OOOOOO..OO." },
        dz: { 6: ".OTTTWTTTTWTTTO." },
      },
    },
    prism: {
      n: "Prism",
      p: "Perplexity",
      a: "#22b8cf",
      s: "#a5f3fc",
      ch: ["#0891b2", "#ecfeff", "#155e75"],
      f: 1,
      k: {
        O: "#083344",
        K: "#0891b2",
        C: "#22b8cf",
        L: "#67e8f9",
        W: "#ecfeff",
        E: "#082f49",
        A: "#f8fafc",
        P: "#a5f3fc",
      },
      b: [
        ".......OO.......",
        ".....OOLWOO.....",
        "....OLWAAWLO....",
        "..OOKCLLLLCKOO..",
        ".OKCLLWWWWLLCKO.",
        "OKCLLWEWWEWLLCKO",
        "OKCLLWWWWWWLLCKO",
        "OKCLLWPWWPWLLCKO",
        ".OKCKCCLLCCKCKO.",
        "..OOKKCCCCKKOO..",
        "....OOKCCKOO....",
        ".....OOKKOO.....",
        "......O..O......",
        "................",
      ],
      x: {
        bk: { 5: "OKCLLWWWWWWLLCKO", 6: "OKCLLWOWWOWLLCKO" },
        hp: { 5: "OKCLLWLWWLWLLCKO", 7: "OKCLLWWOOWWLLCKO" },
        w1: { 11: "....OOK..KOO....", 12: ".....O....O....." },
        w2: { 11: "......OKKO......", 12: "......O..O......" },
        sl: { 5: "OKCLLWWWWWWLLCKO", 6: "OKCLLWOWWOWLLCKO", 12: "................" },
        st: { 10: "...OOKCCCCKOO...", 11: "....OOKKKKOO....", 12: ".....OOOOOO....." },
        gr: { 4: "OOKCLLWWWWLLCKOO", 11: "....OOK..KOO...." },
        wv: { 2: "....OLWAAWLO..A." },
        dz: { 5: "OKCLLWOWWOWLLCKO" },
      },
    },
    keyo: {
      n: "Keyo",
      p: "Venice",
      a: "#3C8FDD",
      s: "#93c5fd",
      ch: ["#3C8FDD", "#f4f4f0", "#0a1628"],
      f: 1,
      k: { O: "#0a1628", D: "#152a4a", B: "#3C8FDD", L: "#7ec0f7", W: "#f4f4f0", E: "#0a1628", P: "#93c5fd" },
      b: [
        ".OOOOO....OOOOO.",
        "OOBLWBO..OBWLBOO",
        "OOBWWBO..OBWWBOO",
        ".OOOBBBBBBBBOOO.",
        ".ODWWWWWWWWWWDO.",
        "ODWWLEWWWWELWWDO",
        "ODWWEEWWWWEEWWDO",
        "ODWPWWWWWWWWPWDO",
        ".ODWWWWWWWWWWDO.",
        "..ODDBBBBBBDDO..",
        "...OOWO..OWOO...",
        "..OBBWO..OWBBO..",
        "..OOOO....OOOO..",
        "................",
      ],
      x: {
        bk: { 5: "ODWWWWWWWWWWWWDO", 6: "ODWWOOWWWWOOWWDO" },
        hp: { 5: "ODWWBBWWWWBBWWDO", 6: "ODWWLWWWWWWLWWDO", 7: "ODWPWWWOOWWWPWDO" },
        w1: { 11: "..OBBO4.OWBBO.", 12: "..3O6.3O.." },
        w2: { 11: "..OBBWO4.OWBO.", 12: "..4O6.OO.." },
        sl: { 5: "ODWWWWWWWWWWWWDO", 6: "ODWWOOWWWWOOWWDO", 11: "3.OO6BOO3.", 12: "3.10O3." },
        st: { 10: "..3OWO..OW3O..", 11: "..O3B4W3BO..", 12: "..12O.." },
        gr: { 3: "OOOOBBBBBBBBOOOO", 4: "OODWWWWWWWWWWDOO", 11: "..OBBO4.OBBO..", 12: "..3O6.3O.." },
        wv: { 0: ".5O3.L5O.", 3: ".3O8B4O" },
        dz: { 5: "ODWWOWWWWWWOEWDO", 6: "ODWWEWWWWWWOWWDO", 7: "ODWPWWWOOWWWPWDO" },
      },
    },
  };

  const ORIG = Object.fromEntries(Object.entries(M).map(([id, m]) => [id, cloneM(m)]));
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);
  const isRow = (r) => typeof r === "string" && r.length <= COLS && !r.includes("<");
  const mergeEdit = (m, name, palette, base, extra) => {
    let changed = 0;
    if (typeof name === "string" && name.trim() && !name.includes("<")) {
      m.n = name.trim().slice(0, 28);
      changed = 1;
    }
    if (isObj(palette))
      for (const [k, v] of Object.entries(palette)) {
        const hex = String(v).trim().replace(/^#/, "");
        if (/^[A-Za-z0-9]$/.test(k) && /^[0-9a-f]{6}$/i.test(hex)) {
          m.k[k] = "#" + hex;
          changed = 1;
        }
      }
    if (Array.isArray(base) && base.length === ROWS && base.every(isRow)) {
      m.b = norm(base);
      changed = 1;
    }
    if (isObj(extra))
      for (const fn of FNAMES) {
        if (!has(extra, fn) || !isObj(extra[fn])) continue;
        for (const [ri, row] of Object.entries(extra[fn])) {
          const i = Number(ri);
          if (Number.isInteger(i) && i >= 0 && i < ROWS && isRow(row)) {
            if (!m.x[fn]) m.x[fn] = {};
            m.x[fn][i] = norm([row])[0];
            changed = 1;
          }
        }
      }
    return changed;
  };
  for (const [id, ov] of Object.entries(custom))
    if (has(M, id) && isObj(ov)) mergeEdit(M[id], ov.n, ov.k, ov.b, ov.x);

  const FRAMES = {};
  const rebuildFrames = (id) => {
    const m = M[id];
    if (!m) return;
    const F = { idle: norm(m.b) };
    for (const [fn, p] of Object.entries(m.x)) {
      const r = m.b.slice();
      for (const [i, s] of Object.entries(p)) {
        const idx = +i;
        if (idx >= 0 && idx < ROWS) r[idx] = String(s).padEnd(COLS, ".").slice(0, COLS);
      }
      F[fn] = norm(r);
    }
    FRAMES[id] = F;
  };
  for (const id of Object.keys(M)) rebuildFrames(id);

  const getMid = () => (cfg.mascot !== "auto" && M[cfg.mascot] ? cfg.mascot : PROF.id);
  const getM = () => M[getMid()] || M.spark;

  const CSS = `
*{box-sizing:border-box}
#pb-root{position:fixed;inset:0;pointer-events:none;z-index:2147483640;font:13px/1.4 system-ui,-apple-system,sans-serif;text-align:left;
  --bg:#17181c;--card:#222329;--line:#34353d;--text:#f3f3f5;--dim:#9b9ca6;--accent:#8b7cf6}
#pb-root.lt{--bg:#fffdf8;--card:#f3f0e8;--line:#ddd8cc;--text:#22211e;--dim:#6f6b62;--accent:#5b4bd6}
#pb-fx{position:fixed;left:0;top:0;pointer-events:none}
#pb-hit{position:fixed;left:0;top:0;pointer-events:auto;cursor:grab;touch-action:none;user-select:none}
#pb-hit.drag{cursor:grabbing}
#pb-hit canvas{display:block;image-rendering:pixelated;pointer-events:none}
#pb-menu,#pb-ed,#pb-toast,#pb-tab{position:fixed;display:none;pointer-events:auto;background:var(--bg);color:var(--text);border:2px solid var(--line);box-shadow:5px 5px 0 rgba(0,0,0,.25)}
#pb-menu{width:272px;max-height:calc(100vh - 16px);overflow:auto;padding:12px;border-radius:8px}
#pb-ed{left:50%;top:50%;transform:translate(-50%,-50%);width:min(420px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;padding:14px;border-radius:8px}
#pb-toast{right:16px;bottom:60px;padding:10px;border-radius:8px;gap:8px;align-items:center;max-width:calc(100vw - 32px)}
#pb-tab{right:14px;bottom:14px;padding:6px 12px;border-radius:6px;cursor:pointer;font:inherit;font-weight:700}
button,input,textarea{font:inherit;color:inherit}
.pb-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:700;font-size:14px;margin-bottom:10px}
.pb-sec{font-size:11px;font-weight:700;color:var(--dim);margin:10px 0 5px}
.pb-row{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-bottom:6px}
.pb-chip,.pb-btn{background:var(--card);border:1px solid var(--line);border-radius:5px;cursor:pointer}
.pb-chip{padding:3px 9px;font-size:12px}
.pb-chip.on{background:var(--accent);border-color:var(--accent);color:#fff}
.pb-btn{padding:6px 4px;font-size:12px}
.pb-chip:hover,.pb-btn:hover{border-color:var(--accent)}
:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.pb-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
.pb-sw-row{display:flex;justify-content:space-between;align-items:center;width:100%;padding:4px 0;border:0;background:none;cursor:pointer}
.pb-knob{width:30px;height:16px;border-radius:9px;background:var(--line);position:relative}
.pb-knob::after{content:"";position:absolute;width:12px;height:12px;border-radius:50%;background:#fff;top:2px;left:2px;transition:left .15s}
[aria-checked=true] .pb-knob{background:var(--accent)}
[aria-checked=true] .pb-knob::after{left:16px}
.pb-in,.pb-ta{width:100%;background:var(--card);border:1px solid var(--line);border-radius:5px;padding:6px 8px}
.pb-ta{min-height:96px;resize:vertical;font:11px ui-monospace,Menlo,Consolas,monospace}
.pb-px{display:grid;grid-template-columns:repeat(16,1fr);gap:1px;max-width:320px;margin:0 auto 10px;touch-action:none;background:var(--line);border:1px solid var(--line)}
.pb-cell{aspect-ratio:1;background:var(--card);cursor:crosshair}
.pb-sw{width:24px;height:24px;border-radius:4px;border:2px solid var(--line);cursor:pointer;padding:0;font:700 10px monospace;color:#fff;text-shadow:0 1px 2px #000}
.pb-sw.on{border-color:var(--text);transform:scale(1.15)}
#pb-menu,#pb-ed,#pb-toast{background:color-mix(in srgb,var(--buddy,#8b7cf6) 9%,var(--bg));border-color:var(--buddy,var(--line));box-shadow:5px 5px 0 color-mix(in srgb,var(--buddy,#000) 35%,transparent)}
#pb-root{--accent:var(--buddy,#8b7cf6)}
#pb-root.lt{--accent:var(--buddy,#5b4bd6)}
.pb-chip.on{color:var(--on,#fff)}
.pb-chip,.pb-btn{transition:transform .12s,border-color .12s,background .2s}
.pb-chip:hover,.pb-btn:hover{transform:translateY(-2px)}
.pb-chip:active,.pb-btn:active{transform:scale(.93)}
.pb-bar{height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin-bottom:4px}
.pb-bar i{display:block;height:100%;background:var(--accent);transition:width .4s}
#pb-say{position:fixed;display:none;pointer-events:none;max-width:210px;padding:6px 10px;border-radius:8px;background:var(--bg);color:var(--text);border:2px solid var(--buddy,var(--line));font-size:12px;font-weight:600}
#pb-menu,#pb-ed{border-width:1px;border-radius:16px;box-shadow:0 12px 34px rgba(0,0,0,.3)}
#pb-menu{padding:10px}
.pb-head{display:flex;gap:10px;align-items:center;margin-bottom:8px}
.pb-head canvas{width:44px;height:44px;image-rendering:pixelated;border-radius:10px;background:var(--card);padding:3px}
.pb-head div{flex:1;min-width:0}
.pb-head b{display:block}
.pb-head small{color:var(--dim)}
.pb-tabs{display:flex;gap:3px;padding:3px;margin-bottom:8px;background:var(--card);border-radius:10px}
.pb-tabs button{flex:1;border:0;background:none;border-radius:8px;padding:4px 0;font-size:12px;cursor:pointer}
.pb-tabs button.on{background:var(--accent);color:var(--on,#fff)}
.pb-body{height:178px;overflow:auto;padding:2px}
.pb-body .pb-btn{padding:9px 4px;border-radius:10px}
.pb-body .pb-sw-row{padding:3px 0}
.pb-msg{font-size:12px;color:var(--dim);min-height:17px;margin-top:6px}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;

  const el = (t, a = {}, ...k) => {
    const n = document.createElement(t);
    for (const [p, v] of Object.entries(a))
      if (p === "cls") n.className = v;
      else if (p === "txt") n.textContent = v;
      else if (p === "st") for (const [sk, sv] of Object.entries(v)) n.style[sk] = sv;
      else n.setAttribute(p, v);
    for (const c of k) if (c) n.appendChild(c);
    return n;
  };

  const host = el("div", { id: "pb-host" }),
    shadow = host.attachShadow({ mode: "open" });
  const root = el("div", { id: "pb-root" }),
    fxCv = el("canvas", { id: "pb-fx" }),
    hit = el("div", { id: "pb-hit", title: "Right-click for menu" }),
    cv = el("canvas"),
    menu = el("div", { id: "pb-menu" }),
    editor = el("div", { id: "pb-ed", role: "dialog" }),
    toast = el("div", { id: "pb-toast", role: "status" }),
    tab = el("button", { id: "pb-tab", type: "button", txt: "Buddy" });
  hit.appendChild(cv);
  for (const n of [fxCv, hit, menu, editor, toast, tab]) root.appendChild(n);
  shadow.appendChild(el("style", { txt: CSS }));
  shadow.appendChild(root);
  /* keep typing inside our panels away from the chat page's own shortcuts */
  for (const type of ["keydown", "keypress", "keyup", "paste"])
    root.addEventListener(type, (e) => {
      if (e.key === "Escape") {
        closeEditor();
        closeMenu();
      }
      e.stopPropagation();
    });
  const mount = () => {
    if (!host.isConnected) document.documentElement.appendChild(host);
  };
  mount();
  const fx = fxCv.getContext("2d"),
    ctx = cv.getContext("2d");

  const sizeFx = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    fxCv.width = Math.floor(innerWidth * dpr);
    fxCv.height = Math.floor(innerHeight * dpr);
    fxCv.style.width = innerWidth + "px";
    fxCv.style.height = innerHeight + "px";
    fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.imageSmoothingEnabled = false;
  };
  const sizeCv = () => {
    const w = COLS * cfg.scale,
      ht = ROWS * cfg.scale;
    cv.width = w + MARGIN * 2;
    cv.height = ht + MARGIN * 2;
    cv.style.width = w + MARGIN * 2 + "px";
    cv.style.height = ht + MARGIN * 2 + "px";
    hit.style.width = w + "px";
    hit.style.height = ht + "px";
    cv.style.marginLeft = -MARGIN + "px";
    cv.style.marginTop = -MARGIN + "px";
    ctx.imageSmoothingEnabled = false;
  };
  sizeFx();
  sizeCv();
  addEventListener("resize", () => {
    sizeFx();
    sizeCv();
    const b = bounds();
    S.x = hX(b, S.rat);
    S.y = b.hy;
  });

  let ac = null;
  const tone = (f0, f1, d = 0.09, t = "triangle", g = 0.038) => {
    if (!cfg.sfx) return;
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      const o = ac.createOscillator(),
        gn = ac.createGain(),
        now = ac.currentTime;
      o.type = t;
      o.frequency.setValueAtTime(f0, now);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), now + d);
      gn.gain.setValueAtTime(g, now);
      gn.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(gn);
      gn.connect(ac.destination);
      o.start(now);
      o.stop(now + d + 0.01);
    } catch {}
  };
  const chime = () => {
    tone(523, 659, 0.08, "triangle", 0.04);
    setTimeout(() => tone(659, 784, 0.08, "triangle", 0.04), 75);
    setTimeout(() => tone(784, 1047, 0.16, "triangle", 0.045), 150);
  };

  let cIn = null,
    cAn = null,
    lastDom = 0;
  const dis = (e) => e.disabled || e.getAttribute("aria-disabled") === "true";
  const vis = (e) => {
    if (!e || !e.isConnected) return 0;
    const r = e.getBoundingClientRect();
    if (r.width < 24 || r.height < 18 || r.bottom < 0 || r.top > innerHeight) return 0;
    const cs = getComputedStyle(e);
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05;
  };
  const visS = (e) => {
    if (!e || !e.isConnected) return 0;
    const r = e.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight) return 0;
    const cs = getComputedStyle(e);
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05;
  };
  const climbAn = (inp) => {
    if (!inp) return null;
    for (const s of PROF.an) {
      const f = inp.closest(s);
      if (f && vis(f)) {
        const r = f.getBoundingClientRect();
        if (r.width >= 180 && r.height >= 36 && r.height <= 420) return f;
      }
    }
    let n = inp.parentElement,
      best = inp,
      d = 0;
    while (n && n !== document.body && d++ < 8) {
      const r = n.getBoundingClientRect();
      if (r.width >= 220 && r.width <= innerWidth * 0.96 && r.height >= 36 && r.height <= 340) best = n;
      if (r.height > 420) break;
      n = n.parentElement;
    }
    return best;
  };
  const refreshDom = (force) => {
    mount();
    const now = performance.now();
    if (!force && now - lastDom < 700) return;
    lastDom = now;
    let inp = null;
    for (const s of PROF.in) {
      for (const e of document.querySelectorAll(s))
        if (vis(e) && !host.contains(e)) {
          inp = e;
          break;
        }
      if (inp) break;
    }
    if (!inp)
      for (const e of document.querySelectorAll("textarea,[contenteditable='true']"))
        if (vis(e) && !host.contains(e) && e.getBoundingClientRect().width > 160) {
          inp = e;
          break;
        }
    cIn = inp;
    cAn = inp ? climbAn(inp) : null;
  };
  const NOT_REPLY = /voice|record|dictat|mic|shar|read|speak|listen|video|call/i;
  const isGen = () => {
    for (const s of PROF.st)
      for (const e of document.querySelectorAll(s)) {
        if (host.contains(e) || dis(e) || NOT_REPLY.test(e.getAttribute("aria-label") || "")) continue;
        if (visS(e)) return 1;
      }
    if (cAn)
      for (const b of cAn.querySelectorAll("button,[role='button']")) {
        if (dis(b) || NOT_REPLY.test(b.getAttribute("aria-label") || "")) continue;
        const r = b.getBoundingClientRect();
        if (r.width <= 6 || r.height <= 6) continue;
        const tx = [b.getAttribute("aria-label") || "", b.getAttribute("title") || "", b.textContent || ""]
          .join(" ")
          .toLowerCase();
        for (const w of PROF.w)
          if (/^[a-z]+$/.test(w) ? new RegExp("\\b" + w + "\\b", "i").test(tx) : tx.includes(w)) return 1;
      }
    return 0;
  };
  const isLight = () => {
    for (let n of [cAn, document.body, document.documentElement]) {
      let d = 0;
      while (n && d++ < 5) {
        const m = getComputedStyle(n).backgroundColor.match(
          /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/,
        );
        if (m && (m[4] === undefined || +m[4] > 0.2))
          return 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3] > 155;
        n = n.parentElement;
      }
    }
    return window.matchMedia("(prefers-color-scheme: light)").matches;
  };
  const syncTheme = (id = getMid()) => {
    const color = accentOf(id);
    const n = parseInt(color.slice(1), 16);
    const bright = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
    root.classList.toggle("lt", !!isLight());
    root.style.setProperty("--buddy", color);
    root.style.setProperty("--on", bright ? "#111" : "#fff");
    if (document.body) root.style.fontFamily = getComputedStyle(document.body).fontFamily;
    const bg = cAn && getComputedStyle(cAn).backgroundColor;
    if (bg && /^rgb\(/.test(bg)) root.style.setProperty("--bg", bg);
    else root.style.removeProperty("--bg");
  };

  const GLY = {
    heart: [".#.#.", "#####", "#####", ".###.", "..#.."],
    zzz: ["####", "..#.", ".#..", "####"],
    note: ["..###", "..#.#", "..#..", "###..", "###.."],
    star: ["..#..", "#####", ".###.", ".#.#."],
    bulb: [".###.", "#.#.#", "#####", ".###.", "..#.."],
    check: ["....#", "...#.", "#.#..", ".#..."],
    bolt: ["..##.", ".##..", "#####", "..##.", ".##.."],
    cookie: [".###.", "#.#.#", "#.##.", ".#.#.", ".###."],
  };
  const pts = [],
    pushP = (p) => {
      if (pts.length >= 180) pts.shift();
      pts.push(p);
    };
  const drawBmp = (c, g, x, y, u, col) => {
    c.fillStyle = col;
    for (let r = 0; r < g.length; r++)
      for (let k = 0; k < g[r].length; k++)
        if (g[r][k] === "#") c.fillRect(Math.round(x + k * u), Math.round(y + r * u), u, u);
  };
  const confetti = (x, y, n = 28) => {
    const p = PROF.c;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84,
        sp = 140 + Math.random() * 230;
      pushP({
        k: "c",
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        w: 4 + ((Math.random() * 4) | 0),
        h: 3 + ((Math.random() * 3) | 0),
        col: p[i % p.length],
        an: Math.random() * 6.28,
        sp: (Math.random() - 0.5) * 12,
        l: 0,
        ml: 1.2 + Math.random() * 0.9,
        ph: Math.random() * 6.28,
      });
    }
  };
  const spark = (x, y, col, n = 1) => {
    for (let i = 0; i < n; i++)
      pushP({
        k: "s",
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 44,
        vy: -22 - Math.random() * 38,
        sz: 2 + ((Math.random() * 2) | 0),
        col: col || getM().s,
        l: 0,
        ml: 0.45 + Math.random() * 0.35,
      });
  };
  const dust = (x, y, n = 4) => {
    for (let i = 0; i < n; i++) {
      const d = i % 2 ? -1 : 1;
      pushP({
        k: "d",
        x: x + d * (5 + Math.random() * 9),
        y: y - 2,
        vx: d * (22 + Math.random() * 42),
        vy: -12 - Math.random() * 22,
        sz: 3 + ((Math.random() * 3) | 0),
        col: "#cbd5e1",
        l: 0,
        ml: 0.38 + Math.random() * 0.2,
      });
    }
  };
  const smoke = (x, y) => {
    const cs = ["#f97316", "#fde047", "#e2e8f0", "#cbd5e1"],
      col = cs[(Math.random() * cs.length) | 0];
    pushP({
      k: "d",
      x: x + (Math.random() - 0.5) * 10,
      y,
      vx: (Math.random() - 0.5) * 34,
      vy: 55 + Math.random() * 85,
      sz: col[1] === "f" ? 4 : 5,
      col,
      l: 0,
      ml: 0.26 + Math.random() * 0.22,
    });
  };
  const glyph = (k, x, y, col, u = 2, vx = 0, vy = -38) =>
    pushP({
      k: "g",
      g: GLY[k] || GLY.star,
      x,
      y,
      vx: vx + (Math.random() - 0.5) * 16,
      vy,
      u,
      col,
      l: 0,
      ml: 1.1 + Math.random() * 0.35,
      ph: Math.random() * 6.28,
    });

  const met = () => {
    const m = getM(),
      sc = cfg.scale,
      w = COLS * sc,
      ht = ROWS * sc;
    return { m, sc, w, ht, trim: m.f * sc };
  };
  const bounds = () => {
    const { w, ht, trim } = met();
    if (vis(cAn)) {
      const r = cAn.getBoundingClientRect(),
        l = Math.max(8, r.left + 10),
        ri = Math.min(innerWidth - w - 8, r.right - w - 10),
        mn = ri >= l ? l : Math.max(8, Math.min(innerWidth - w - 8, r.left + (r.width - w) / 2));
      return {
        ok: 1,
        min: mn,
        max: ri >= l ? ri : mn,
        hy: Math.max(12, Math.min(innerHeight - ht + trim - 8, r.top - ht + trim - snow.lift)),
        r,
      };
    }
    return {
      ok: 0,
      min: 12,
      max: Math.max(12, innerWidth - w - 28),
      hy: Math.max(12, innerHeight - ht - 22 - snow.lift),
    };
  };

  const S = {
    mode: "idle",
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rat: 0.78,
    dir: 1,
    tRat: 0.78,
    pause: 2,
    clk: 0,
    bT: 3,
    bL: 0,
    celT: 0,
    wvT: 1.4,
    dnT: 0,
    spT: 0,
    dzT: 0,
    hopY: 0,
    hopV: 0,
    sx: 1,
    sy: 1,
    sw: 0,
    rot: 0,
    lastI: performance.now(),
    lastGen: 0,
    gen: 0,
    wasGen: 0,
    doneT: 0,
    zT: 0.5,
    smT: 0,
    shimmerT: 1.8,
    flip: 0,
    pSide: 0,
    pT: 0,
    shakeE: 0,
    drag: 0,
    pid: null,
    dx: 0,
    dy: 0,
    dsx: 0,
    dsy: 0,
    dm: 0,
    px: 0,
    py: 0,
    pt: 0,
    lp: null,
    menu: 0,
    init: 0,
    lastF: performance.now(),
    mx: innerWidth / 2,
    my: innerHeight / 2,
    clkN: 0,
    clkT: 0,
    emote: null,
    emT: 0,
    ball: null,
    treat: null,
  };
  const hX = (b, r) => b.min + (b.max - b.min) * Math.max(0, Math.min(1, r));
  const ratOf = (b, x) => {
    const s = b.max - b.min;
    return s <= 2 ? 0.5 : Math.max(0, Math.min(1, (x - b.min) / s));
  };
  const popEmote = (g, d = 1.4) => {
    S.emote = g;
    S.emT = d;
  };
  const wake = () => {
    S.lastI = performance.now();
    if (S.mode === "sleep" || S.mode === "sit") {
      S.mode = "idle";
      S.pause = 1.5 + Math.random() * 1.4;
      S.hopV = -140;
      S.sx = 0.88;
      S.sy = 1.14;
    }
  };
  const busy = () => S.mode === "parachute" || S.mode === "rocket";

  const pet = (sfx = 1) => {
    if (cfg.hide) return;
    const { w, m } = met();
    wake();
    S.hopV = -190;
    S.sx = 1.22;
    S.sy = 0.8;
    S.celT = Math.max(S.celT, 0.75);
    glyph("heart", S.x + w / 2 - 5, S.y + 2, "#f472b6", 2, 0, -48);
    spark(S.x + w / 2, S.y + 10, m.a, 3);
    if (sfx) tone(460, 760, 0.08, "triangle", 0.045);
  };
  const spin = () => {
    if (cfg.hide || busy()) return;
    wake();
    S.mode = "spin";
    S.spT = 0.65;
    S.hopV = -285;
    S.rot = 0;
    const { w, m } = met();
    spark(S.x + w / 2, S.y + 10, m.s, 6);
    confetti(S.x + w / 2, S.y + 6, 14);
    tone(420, 980, 0.14, "sine", 0.04);
  };
  const dance = () => {
    if (cfg.hide || busy()) return;
    wake();
    S.mode = "dance";
    S.dnT = 3.2;
    popEmote("note", 3.2);
    tone(520, 660, 0.07, "square", 0.03);
    setTimeout(() => tone(660, 780, 0.08, "square", 0.03), 120);
  };
  const wave = () => {
    if (cfg.hide || busy()) return;
    wake();
    S.mode = "wave";
    S.wvT = 1.4;
    S.hopV = -120;
    tone(480, 680, 0.09, "triangle", 0.035);
  };
  const celebrate = () => {
    if (cfg.hide) return;
    const { w, m } = met();
    S.lastI = performance.now();
    if (!S.drag && !busy()) {
      S.mode = "celebrate";
      S.hopV = -275;
      S.sx = 0.84;
      S.sy = 1.2;
    }
    S.celT = 2.7;
    popEmote("check", 2.1);
    confetti(S.x + w / 2, S.y + 6, 32);
    spark(S.x + w / 2, S.y + 8, m.s, 5);
    chime();
  };
  const dizzy = () => {
    S.mode = "dizzy";
    S.dzT = 2.1;
    popEmote("star", 2);
    tone(280, 140, 0.22, "sawtooth", 0.032);
  };
  const dropTest = () => {
    const b = bounds();
    wake();
    S.x = hX(b, S.rat);
    S.y = Math.max(20, b.hy - 210);
    S.vx = S.vy = S.hopY = S.hopV = 0;
    S.mode = "parachute";
    tone(320, 560, 0.12, "sine", 0.04);
  };
  const rocketTest = () => {
    const b = bounds();
    wake();
    S.x = hX(b, S.rat);
    S.y = Math.min(innerHeight - met().ht - 10, b.hy + 135);
    S.vx = S.vy = S.hopY = S.hopV = 0;
    S.mode = "rocket";
    tone(130, 320, 0.14, "sawtooth", 0.035);
  };
  const tossBall = (tx) => {
    const b = bounds();
    if (b.max - b.min < 40) {
      spin();
      return;
    }
    wake();
    const target =
      tx !== undefined ? Math.max(b.min, Math.min(b.max, tx)) : S.rat > 0.5 ? b.min + 16 : b.max - 16;
    S.ball = {
      x: S.x + met().w / 2,
      y: S.y - 10,
      vx: (target - S.x) * 2.1,
      vy: -220,
      hy: b.hy + met().ht - met().trim - 4,
      life: 0,
    };
    popEmote("bolt", 1.1);
    tone(360, 640, 0.08, "triangle", 0.04);
  };
  const dropTreat = () => {
    const { w, ht, trim } = met(),
      b = bounds();
    wake();
    S.treat = { x: hX(b, S.rat) + w / 2, y: Math.max(20, b.hy - 130), vy: 20, hy: b.hy + ht - trim - 6 };
    tone(560, 720, 0.08, "sine", 0.035);
  };

  const closeMenu = () => {
    S.menu = 0;
    menu.style.display = "none";
  };
  const applyHide = () => {
    hit.style.display = cfg.hide ? "none" : "block";
    tab.style.display = cfg.hide ? "inline-flex" : "none";
    if (cfg.hide) {
      closeMenu();
      pts.length = 0;
      S.ball = null;
      S.treat = null;
      fx.clearRect(0, 0, innerWidth, innerHeight);
    } else tab.textContent = getM().n;
  };

  const pickFrame = () => {
    if (S.drag) return "gr";
    if (S.mode === "dizzy") return "dz";
    if (S.mode === "wave") return Math.floor(S.clk * 7) % 2 ? "wv" : "idle";
    if (S.mode === "dance") return Math.floor(S.clk * 6) % 2 ? "hp" : "wv";
    if (S.mode === "rocket" || S.mode === "celebrate" || S.mode === "spin" || S.celT > 0) return "hp";
    if (S.mode === "sleep") return "sl";
    if (S.mode === "sit") return "st";
    if (S.mode === "walk" || S.mode === "fetch")
      return Math.floor(S.clk * (S.mode === "fetch" ? 11 : 6.5)) % 2 ? "w1" : "w2";
    if (S.bL > 0) return "bk";
    return "idle";
  };

  const drawSprite = (rows, m, ox, oy, sc) => {
    const pal = m.k;
    for (let r = 0; r < rows.length; r++)
      for (let c = 0; c < rows[r].length; c++) {
        const k = rows[r][c];
        if (k === ".") continue;
        ctx.fillStyle = pal[k] || "#f0f";
        ctx.fillRect(Math.round(ox + c * sc), Math.round(oy + r * sc), sc, sc);
      }
  };
  const styleOf = (id) => cfg.style[id] || {};
  const setStyle = (id, key, value) => {
    cfg.style = { ...cfg.style, [id]: { ...styleOf(id), [key]: value } };
    saveCfg(cfg);
  };
  const accentOf = (id) => (/^#[0-9a-f]{6}$/i.test(styleOf(id).color) ? styleOf(id).color : M[id].a);

  const HATS = {
    none: [],
    cap: ["..rrrr..", ".rrrrrr.", ".rrrrrrrrr"],
    crown: ["y..yy..y", "yy.yy.yy", "yyyyyyyy", "yryyyyry"],
    bow: [".rr..rr.", ".rrrrrr.", ".rr..rr."],
    party: ["...ww...", "...bb...", "..byyb..", "..bbbb..", ".yyyyyy."],
    wizard: ["....b...", "...bb...", "..bbyb..", "..bbbb..", "bbbbbbbb"],
    sprout: [".gg..gg.", "..gggg..", "...gg..."],
  };
  const HAT_COLORS = { r: "#ef4444", y: "#facc15", b: "#6366f1", w: "#ffffff", g: "#22c55e" };

  /* first filled row, plus the outer pixels of the "shoulder" row */
  const shapeOf = (rows) => {
    const top = Math.max(
      0,
      rows.findIndex((r) => /[^.]/.test(r)),
    );
    let row = Math.min(ROWS - 1, top + 4);
    while (row > top && !/[^.]/.test(rows[row])) row--;
    const left = rows[row].search(/[^.]/);
    const right = rows[row].replace(/\.+$/, "").length;
    return { top, row, left: Math.max(0, left), right: right || COLS };
  };
  const drawHat = (g, id, rows, ox, oy, sc) => {
    const hat = HATS[styleOf(id).hat] || [];
    const top = shapeOf(rows).top;
    hat.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) {
        if (line[c] === ".") continue;
        g.fillStyle = HAT_COLORS[line[c]];
        g.fillRect(Math.round(ox + (c + 4) * sc), Math.round(oy + (top - hat.length + 1 + r) * sc), sc, sc);
      }
    });
  };

  /* Drawn in the sprite's own transform, so the strings always stay attached. */
  const drawChute = (m, rows, ox, oy, sc) => {
    const shape = shapeOf(rows);
    const u = Math.max(2, Math.min(4, sc));
    const cx = ox + (COLS * sc) / 2;
    const pattern = [
      "....######....",
      "..##WW##WW##..",
      ".##WW####WW##.",
      "##AAWW##WWAA##",
      "##AAWW##WWAA##",
    ];
    const hatRows = (HATS[styleOf(getMid()).hat] || []).length;
    const bottom = oy + (shape.top - hatRows) * sc - 2 * u;
    const y = oy + shape.row * sc + sc / 2;
    const half = (pattern[0].length * u) / 2;
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const [from, to] of [
      [-half + u, ox + shape.left * sc + 1],
      [-half / 2, ox + shape.left * sc + 1],
      [half / 2, ox + shape.right * sc - 1],
      [half - u, ox + shape.right * sc - 1],
    ]) {
      ctx.moveTo(cx + from, bottom);
      ctx.lineTo(to, y);
    }
    ctx.stroke();
    pattern.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) {
        if (line[c] === ".") continue;
        ctx.fillStyle = line[c] === "W" ? m.ch[1] : line[c] === "A" ? m.ch[2] : m.ch[0];
        ctx.fillRect(Math.round(cx - half + c * u), Math.round(bottom - (pattern.length - r) * u), u, u);
      }
    });
  };
  const drawBubble = (m, w, u, kind) => {
    const gu = Math.max(2, Math.min(3, u)),
      bw = kind === "think" ? 9 * u : 7 * gu + 4,
      bh = kind === "think" ? 5 * u : 6 * gu + 4,
      bx = Math.round(MARGIN + w * 0.52),
      by = Math.round(MARGIN - bh - 3 * u + Math.sin(S.clk * 5) * 2);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(bx + u, by + bh, u + 2, u + 1);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(bx + u + 1, by + bh - 1, u, u);
    if (kind === "think") {
      const act = Math.floor(S.clk * 5) % 3;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i === act ? m.a : "#64748b";
        ctx.fillRect(
          Math.round(bx + (1.5 + i * 2.5) * u),
          Math.round(by + 2 * u - (i === act ? u * 0.45 : 0)),
          u,
          u,
        );
      }
    } else if (GLY[kind]) {
      const g = GLY[kind];
      drawBmp(
        ctx,
        g,
        bx + (bw - g[0].length * gu) / 2,
        by + (bh - g.length * gu) / 2,
        gu,
        kind === "heart" ? "#f472b6" : kind === "check" ? "#10b981" : kind === "bolt" ? "#f59e0b" : m.a,
      );
    }
  };

  const render = () => {
    const { m, sc, w, ht, trim } = met(),
      u = Math.max(2, Math.min(4, sc)),
      fn = pickFrame(),
      rows = (FRAMES[getMid()] || FRAMES.spark)[fn] || m.b;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!S.drag && S.mode !== "parachute" && S.mode !== "rocket") {
      const ss = Math.max(0.38, 1 - Math.abs(S.hopY) / 95),
        sw = Math.round(w * 0.62 * ss),
        sh = Math.max(3, Math.round(sc * 1.1));
      ctx.fillStyle = "rgba(0,0,0,.24)";
      ctx.fillRect(Math.round(MARGIN + (w - sw) / 2), Math.round(MARGIN + ht - trim - sh / 2), sw, sh);
    }
    if (S.gen && !S.drag && S.mode !== "rocket") {
      ctx.save();
      ctx.globalAlpha = 0.2 + Math.sin(S.clk * 6) * 0.1;
      ctx.fillStyle = m.a;
      ctx.fillRect(MARGIN + w * 0.12, MARGIN + ht * 0.18, w * 0.76, ht * 0.68);
      ctx.restore();
    }
    if (S.mode === "rocket") {
      const cx = MARGIN + w / 2,
        by = MARGIN + ht - trim,
        fl = (5 + (Math.floor(S.clk * 22) % 3) * 2) * u;
      ctx.fillStyle = "#475569";
      ctx.fillRect(cx - 3 * u, by - u, 6 * u, 2 * u);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(cx - 2.5 * u, by + u, 5 * u, fl);
      ctx.fillStyle = "#f97316";
      ctx.fillRect(cx - 1.8 * u, by + u, 3.6 * u, Math.max(2 * u, fl - u));
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(cx - u, by + u, 2 * u, Math.max(u, fl - 2.5 * u));
    }
    ctx.save();
    const px = MARGIN + w / 2,
      py = MARGIN + ht - trim;
    const gB =
      S.gen && !S.drag && S.mode !== "parachute" && S.mode !== "rocket"
        ? Math.round(Math.sin(S.clk * 11) * 1.8)
        : 0;
    const br =
      S.mode === "sleep"
        ? 1 + Math.sin(S.clk * 2.2) * 0.04
        : S.mode === "idle"
          ? 1 + Math.sin(S.clk * 3.2) * 0.022
          : S.mode === "dance"
            ? 1 + Math.abs(Math.sin(S.clk * 9)) * 0.07
            : 1;
    const swayX =
      S.mode === "dance" ? Math.sin(S.clk * 9) * 4 : S.mode === "dizzy" ? Math.sin(S.clk * 22) * 2 : 0;
    const tilt =
      S.mode === "parachute"
        ? Math.sin(S.sw * 3.1) * 0.11
        : S.drag
          ? Math.max(-0.24, Math.min(0.24, S.vx * 0.0005))
          : S.mode === "dance"
            ? Math.sin(S.clk * 9) * 0.12
            : S.mode === "spin"
              ? S.rot
              : S.mode === "dizzy"
                ? Math.sin(S.clk * 15) * 0.14
                : 0;
    ctx.translate(px + swayX, py + gB - (S.mode === "spin" ? ht * 0.42 : 0));
    ctx.rotate(tilt);
    ctx.scale(S.sx * (S.dir < 0 ? -1 : 1), S.sy * br);
    const top = -(ht - trim) + (S.mode === "spin" ? ht * 0.42 : 0);
    if (S.mode === "parachute") drawChute(m, rows, -w / 2, top, sc);
    drawSprite(rows, m, -w / 2, top, sc);
    drawSnowCap(rows, -w / 2, top, sc);
    drawHat(ctx, getMid(), rows, -w / 2, top, sc);
    ctx.restore();
    if (S.mode === "dizzy")
      for (let i = 0; i < 2; i++) {
        const a = S.clk * 6 + i * Math.PI;
        drawBmp(
          ctx,
          GLY.star,
          MARGIN + w / 2 + Math.cos(a) * w * 0.48 - 4,
          MARGIN - 4 + Math.sin(a) * 4,
          2,
          "#fde047",
        );
      }
    if (S.gen && cfg.work && !S.drag && S.mode !== "rocket") drawBubble(m, w, u, "think");
    else if (S.emT > 0 && S.emote && !S.drag && S.mode !== "rocket") drawBubble(m, w, u, S.emote);
    hit.style.transform = `translate3d(${Math.round(S.x)}px,${Math.round(S.y + S.hopY)}px,0)`;
  };

  const drawFx = (dt) => {
    fx.clearRect(0, 0, innerWidth, innerHeight);
    if (S.ball) {
      const b = S.ball;
      b.life += dt;
      b.vy += 760 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y >= b.hy) {
        b.y = b.hy;
        b.vy = -Math.abs(b.vy) * 0.55;
        b.vx *= 0.82;
        if (Math.abs(b.vy) > 45) tone(240, 360, 0.04, "sine", 0.015);
      }
      const bd = bounds();
      if (b.x < bd.min) {
        b.x = bd.min;
        b.vx = Math.abs(b.vx) * 0.75;
      }
      if (b.x > bd.max + met().w) {
        b.x = bd.max + met().w;
        b.vx = -Math.abs(b.vx) * 0.75;
      }
      drawBmp(fx, GLY.star, b.x - 5, b.y - 5, 2, "#fde047");
      if (b.life > 8) S.ball = null;
    }
    if (S.treat) {
      const t = S.treat;
      t.vy += 520 * dt;
      t.y += t.vy * dt;
      if (t.y >= t.hy) {
        t.y = t.hy;
        t.vy = 0;
      }
      drawBmp(fx, GLY.cookie, t.x - 5, t.y - 5, 2, "#f59e0b");
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      p.l += dt;
      if (p.l >= p.ml) {
        pts.splice(i, 1);
        continue;
      }
      const a = p.l / p.ml < 0.7 ? 1 : Math.max(0, 1 - (p.l / p.ml - 0.7) / 0.3);
      fx.save();
      fx.globalAlpha = a;
      if (p.k === "c") {
        p.vy += 460 * dt;
        p.vx *= 0.985;
        p.x += (p.vx + Math.sin(p.l * 6 + p.ph) * 26) * dt;
        p.y += p.vy * dt;
        p.an += p.sp * dt;
        fx.translate(Math.round(p.x), Math.round(p.y));
        fx.rotate(p.an);
        fx.fillStyle = p.col;
        fx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      } else if (p.k === "g") {
        p.x += (p.vx + Math.sin(p.l * 5 + p.ph) * 12) * dt;
        p.y += p.vy * dt;
        drawBmp(fx, p.g, p.x, p.y, p.u, p.col);
      } else if (p.k === "s") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        fx.fillStyle = p.col;
        fx.fillRect(Math.round(p.x), Math.round(p.y - p.sz), p.sz, p.sz * 3);
        fx.fillRect(Math.round(p.x - p.sz), Math.round(p.y), p.sz * 3, p.sz);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        fx.fillStyle = p.col;
        fx.fillRect(Math.round(p.x), Math.round(p.y), p.sz, p.sz);
      }
      fx.restore();
    }
  };

  const watchReply = () => {
    if (cfg.hide) return;
    refreshDom(0);
    const now = performance.now(),
      gap = Math.min(now - S.lastGen, 1000);
    S.lastGen = now;
    S.gen = isGen();
    if (S.gen) {
      if (!S.wasGen) popEmote("bulb", 1.5);
      S.wasGen = 1;
      S.doneT = 0;
      followReply(true, false);
      if (S.mode === "sleep" || S.mode === "sit") S.mode = "idle";
      S.lastI = now;
    } else if (S.wasGen) {
      S.doneT += gap;
      if (S.doneT >= 900) {
        S.wasGen = 0;
        S.doneT = 0;
        celebrate();
        followReply(false, true);
      }
    }
  };
  setInterval(watchReply, 300);
  /* pressing Stop yourself should not trigger a celebration */
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest && e.target.closest("button");
      if (b && /stop/i.test((b.getAttribute("aria-label") || "") + (b.getAttribute("data-testid") || "")))
        S.wasGen = 0;
    },
    true,
  );

  const step = (dt, now) => {
    S.clk += dt;
    const { m, w, ht, trim } = met(),
      b = bounds();
    if (!S.init) {
      S.x = hX(b, S.rat);
      S.y = b.hy;
      S.init = 1;
      S.wvT = 1.5;
      S.mode = "wave";
    }
    const lerp = Math.min(1, dt * 14);
    S.sx += (1 - S.sx) * lerp;
    S.sy += (1 - S.sy) * lerp;
    if (S.emT > 0) {
      S.emT = Math.max(0, S.emT - dt);
      if (!S.emT) S.emote = null;
    }
    if (
      (getMid() === "spark" || getMid() === "prism" || getMid() === "keyo") &&
      !S.drag &&
      S.mode !== "sleep"
    ) {
      S.shimmerT -= dt;
      if (S.shimmerT <= 0) {
        S.shimmerT = 1.4 + Math.random() * 2;
        spark(S.x + w / 2, S.y + ht * 0.3, m.s, 1);
      }
    }
    if (S.hopY < 0 || S.hopV < 0) {
      S.hopV += 1080 * dt;
      S.hopY += S.hopV * dt;
      if (S.hopY >= 0) {
        S.hopY = S.hopV = 0;
        S.sx = 1.16;
        S.sy = 0.86;
        dust(S.x + w / 2, S.y + ht - trim, 4);
      }
    }
    if (S.celT > 0) {
      S.celT = Math.max(0, S.celT - dt);
      if (!S.celT && S.mode === "celebrate") S.mode = "idle";
    }
    if (S.bL > 0) S.bL = Math.max(0, S.bL - dt);
    else {
      S.bT -= dt;
      if (S.bT <= 0) {
        S.bL = 0.14;
        S.bT = 2.5 + Math.random() * 3.8;
      }
    }
    if (S.drag) return;
    const mxX = Math.max(8, innerWidth - w - 8),
      mxY = Math.max(8, innerHeight - ht + trim - 8);
    if (S.mode === "parachute") {
      S.sw += dt;
      S.vy = Math.min(130, S.vy + 420 * dt);
      S.vx = Math.max(-95, Math.min(95, (hX(b, S.rat) - S.x) * 1.35)) + Math.sin(S.sw * 3.1) * 32;
      S.x = Math.max(8, Math.min(mxX, S.x + S.vx * dt));
      S.y += S.vy * dt;
      if (S.y >= b.hy) {
        S.y = b.hy;
        S.vx = S.vy = 0;
        S.rat = ratOf(b, S.x);
        S.mode = "idle";
        S.sx = 1.24;
        S.sy = 0.78;
        dust(S.x + w / 2, S.y + ht - trim, 6);
        tone(190, 110, 0.08, "triangle", 0.035);
      }
      return;
    }
    if (S.mode === "rocket") {
      S.vy = Math.max(-520, S.vy - 980 * dt);
      S.vx = Math.max(-240, Math.min(240, (hX(b, S.rat) - S.x) * 4.5));
      S.x = Math.max(8, Math.min(mxX, S.x + S.vx * dt));
      S.y = Math.min(mxY, S.y + S.vy * dt);
      S.smT -= dt;
      if (S.smT <= 0) {
        S.smT = 0.032;
        smoke(S.x + w / 2, S.y + ht - trim + 8);
      }
      if (S.y <= b.hy) {
        S.y = b.hy;
        S.vx = S.vy = 0;
        S.rat = ratOf(b, S.x);
        S.mode = "idle";
        S.hopV = -120;
        S.sx = 0.85;
        S.sy = 1.18;
        dust(S.x + w / 2, S.y + ht - trim, 8);
        tone(300, 520, 0.09, "square", 0.03);
      }
      return;
    }
    S.y = b.hy;
    if (S.mode === "spin") {
      S.spT -= dt;
      S.rot = Math.PI * 2 * (1 - Math.max(0, S.spT) / 0.65);
      if (S.spT <= 0) {
        S.rot = 0;
        S.mode = "idle";
      }
      S.x = hX(b, S.rat);
      return;
    }
    if (S.mode === "wave") {
      S.wvT -= dt;
      if (S.wvT <= 0) S.mode = "idle";
      S.x = hX(b, S.rat);
      return;
    }
    if (S.mode === "dizzy") {
      S.dzT -= dt;
      if (S.dzT <= 0) S.mode = "idle";
      S.x = hX(b, S.rat);
      return;
    }
    if (S.mode === "dance") {
      S.dnT -= dt;
      if (Math.floor(S.clk * 4) % 2 && S.hopY === 0) S.hopV = -95;
      if (Math.random() < dt * 3.5)
        glyph("note", S.x + w / 2, S.y + 2, m.a, 2, (Math.random() - 0.5) * 30, -44);
      if (S.dnT <= 0) S.mode = "idle";
      S.x = hX(b, S.rat);
      return;
    }
    if (S.treat) {
      const dx = S.treat.x - (S.x + w / 2);
      S.dir = dx >= 0 ? 1 : -1;
      if (Math.abs(S.treat.y - S.treat.hy) < 6 && Math.abs(dx) < 32) {
        const t = S.treat;
        S.treat = null;
        pet(1);
        addXp(4);
        say("Yum!");
        spark(t.x, t.y, "#fde047", 6);
        popEmote("heart", 1.2);
        S.mode = "idle";
      } else if (Math.abs(dx) > 6) {
        S.mode = "fetch";
        S.x = Math.max(b.min, Math.min(b.max, S.x + Math.sign(dx) * 120 * dt));
        S.rat = ratOf(b, S.x);
        return;
      } else {
        S.mode = "idle";
        S.x = hX(b, S.rat);
        return;
      }
    }
    if (S.ball) {
      S.mode = "fetch";
      const dx = S.ball.x - (S.x + w / 2);
      S.dir = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) < 20 && Math.abs(S.ball.y - (S.y + ht - trim)) < 40) {
        S.ball = null;
        S.hopV = -220;
        S.sx = 1.2;
        S.sy = 0.82;
        spark(S.x + w / 2, S.y + 6, "#fde047", 7);
        popEmote("star", 1.2);
        chime();
        S.mode = "idle";
      } else {
        S.x = Math.max(b.min, Math.min(b.max, S.x + Math.sign(dx) * 135 * dt));
        S.rat = ratOf(b, S.x);
      }
      return;
    }
    if (S.mode === "fetch") S.mode = "idle";
    const idl = now - S.lastI;
    if (cfg.sleep && !S.gen && S.mode !== "celebrate") {
      if (idl >= 45000) S.mode = "sleep";
      else if (idl >= 16000 && S.mode !== "sleep") S.mode = "sit";
    }
    if (S.mode === "sleep") {
      S.zT -= dt;
      if (S.zT <= 0) {
        S.zT = 1.2;
        glyph("zzz", S.x + w * 0.7, S.y + 2, m.a, 2, 14, -28);
      }
      S.x = hX(b, S.rat);
      return;
    }
    if (S.mode === "sit" || S.mode === "celebrate") {
      S.x = hX(b, S.rat);
      if (cfg.look && S.mode === "sit") S.dir = S.mx >= S.x + w / 2 ? 1 : -1;
      return;
    }
    if (cfg.walk && !S.gen && b.max - b.min > 40) {
      if (S.mode === "walk") {
        const tx = hX(b, S.tRat),
          dx = tx - S.x;
        if (Math.abs(dx) <= 3) {
          S.x = tx;
          S.rat = S.tRat;
          S.mode = "idle";
          S.pause = 2 + Math.random() * 3.2;
        } else {
          S.dir = dx >= 0 ? 1 : -1;
          S.x += Math.sign(dx) * Math.min(Math.abs(dx), cfg.speed * dt);
          S.rat = ratOf(b, S.x);
        }
      } else {
        S.x = hX(b, S.rat);
        if (cfg.look) S.dir = S.mx >= S.x + w / 2 ? 1 : -1;
        S.pause -= dt;
        if (S.pause <= 0) {
          let nr = Math.random();
          if (Math.abs(nr - S.rat) < 0.18)
            nr = S.rat > 0.5 ? 0.12 + Math.random() * 0.28 : 0.6 + Math.random() * 0.28;
          S.tRat = Math.max(0, Math.min(1, nr));
          S.mode = "walk";
        }
      }
    } else {
      S.x = hX(b, S.rat);
      S.mode = "idle";
      if (cfg.look) S.dir = S.mx >= S.x + w / 2 ? 1 : -1;
    }
  };

  /* Buddy editor */

  const persistBuddy = (id) => {
    const m = M[id];
    if (!m) return;
    rebuildFrames(id);
    custom[id] = {
      n: m.n,
      k: { ...m.k },
      b: m.b.slice(),
      x: Object.fromEntries(Object.entries(m.x).map(([k, v]) => [k, { ...v }])),
    };
    saveCustom();
    tab.textContent = getM().n;
  };

  const resetBuddy = (id) => {
    if (!ORIG[id]) return;
    M[id] = cloneM(ORIG[id]);
    delete custom[id];
    saveCustom();
    rebuildFrames(id);
    tab.textContent = getM().n;
    sizeCv();
    const bd = bounds();
    S.x = hX(bd, S.rat);
    S.y = bd.hy;
    wave();
  };

  const parseEdit = (txt) => {
    if (!txt) return null;
    const blocks = [...txt.matchAll(/```(?:pb-edit|json)?\s*([\s\S]*?)```/gi)].map((x) => x[1]);
    blocks.push(txt);
    for (const raw of blocks) {
      const match = raw.match(/\{[\s\S]*\}/);
      if (!match) continue;
      try {
        const o = JSON.parse(match[0]);
        if (isObj(o) && (o.name || o.palette || o.base || o.extra) && !match[0].includes("<name>")) return o;
      } catch {}
    }
    return null;
  };

  const applyEdit = (ed) => {
    const id = typeof ed.mascot === "string" && has(M, ed.mascot) ? ed.mascot : getMid();
    if (!mergeEdit(M[id], ed.name, ed.palette, ed.base, ed.extra)) return null;
    persistBuddy(id);
    popEmote("check", 1.8);
    celebrate();
    return id;
  };

  const buildAiPrompt = (id, request) => {
    const m = M[id];
    return [
      `Edit my 16x14 pixel art mascot "${m.n}" (id: "${id}").`,
      request ? `Requested change: ${request}` : "Requested change: improve or redesign this mascot.",
      `Current palette: ${JSON.stringify(m.k)}`,
      `Current idle sprite (14 strings, 16 chars each, "." = transparent):`,
      JSON.stringify(m.b),
      `Reply with ONLY one fenced code block tagged pb-edit containing valid JSON with any fields you change:`,
      "```pb-edit",
      `{"mascot":"${id}","name":"<name>","palette":{"O":"#111827","A":"#38bdf8"},"base":["<16 chars>",...14 rows],"extra":{"hp":{"5":"<16 chars>"}}}`,
      "```",
    ].join("\n");
  };

  let toastTimer = null;
  const showToast = (label, onApply) => {
    toast.replaceChildren();
    syncTheme();
    toast.appendChild(el("span", { txt: label, st: { flex: "1" } }));
    if (onApply) {
      const ab = el("button", { cls: "pb-chip on", type: "button", txt: "Apply" });
      ab.addEventListener("click", (e) => {
        e.stopPropagation();
        onApply();
        toast.style.display = "none";
      });
      toast.appendChild(ab);
    }
    const cb = el("button", { cls: "pb-chip", type: "button", txt: "Dismiss" });
    cb.addEventListener("click", (e) => {
      e.stopPropagation();
      toast.style.display = "none";
    });
    toast.appendChild(cb);
    toast.style.display = "flex";
    popIn(toast);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.style.display = "none";
    }, 16000);
  };

  /* Offer to apply a buddy edit when one shows up in a reply */
  const seenEditSig = new Set();
  const scanResp = () => {
    if (!cfg.aiWatch) return;
    for (const node of document.querySelectorAll("pre,code")) {
      if (host.contains(node)) continue;
      const t = node.textContent || "";
      if (t.length < 18 || !/["']?(?:palette|base|extra)["']?\s*:/i.test(t)) continue;
      if (!/"(?:mascot|name|base|palette|extra)"/i.test(t)) continue;
      const ed = parseEdit(t);
      if (!ed) continue;
      const sig = t.slice(0, 120) + "|" + t.length;
      if (seenEditSig.has(sig)) continue;
      seenEditSig.add(sig);
      const target = has(M, ed.mascot) ? M[ed.mascot].n : getM().n;
      showToast(`Detected buddy edit for ${target}`, () => applyEdit(ed));
      break;
    }
  };
  setInterval(scanResp, 1200);

  const ED = {
    tool: "pen",
    open: 0,
    id: "spark",
    tab: "paint",
    frame: "idle",
    brush: "O",
    painting: 0,
    msg: "",
    req: "",
    paste: "",
  };
  const getFrameRows = (id, frame) =>
    FRAMES[id] && FRAMES[id][frame] ? FRAMES[id][frame].slice() : norm(M[id].b);
  const setPixel = (id, frame, r, c, key) => {
    const m = M[id];
    if (frame === "idle") {
      const rows = norm(m.b);
      rows[r] = rows[r].slice(0, c) + key + rows[r].slice(c + 1);
      m.b = rows;
    } else {
      if (!m.x[frame]) m.x[frame] = {};
      const rows = getFrameRows(id, frame);
      rows[r] = rows[r].slice(0, c) + key + rows[r].slice(c + 1);
      m.x[frame][r] = rows[r];
    }
    rebuildFrames(id);
  };

  const history = [];
  const snapshot = () => {
    const m = M[ED.id];
    history.push({ id: ED.id, data: JSON.stringify({ k: m.k, b: m.b, x: m.x }) });
    if (history.length > 40) history.shift();
  };
  const writeFrame = (rows) => {
    const m = M[ED.id];
    if (ED.frame === "idle") m.b = rows;
    else m.x[ED.frame] = { ...rows };
    persistBuddy(ED.id);
    renderEditor();
  };
  const useTool = (r, c) => {
    const rows = getFrameRows(ED.id, ED.frame).map((row) => row.split(""));
    const from = rows[r][c];
    if (ED.tool === "pick") {
      ED.brush = from;
      ED.tool = "pen";
      return renderEditor();
    }
    if (from === ED.brush) return;
    const queue = [[r, c]];
    while (queue.length) {
      const [y, x] = queue.pop();
      if (!rows[y] || rows[y][x] !== from) continue;
      rows[y][x] = ED.brush;
      queue.push([y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]);
    }
    writeFrame(rows.map((row) => row.join("")));
  };
  const shift = (dx, dy) => {
    snapshot();
    const rows = getFrameRows(ED.id, ED.frame);
    writeFrame(
      rows.map((_, y) => {
        const row = rows[(y - dy + ROWS) % ROWS];
        return dx > 0 ? row.slice(-1) + row.slice(0, -1) : dx < 0 ? row.slice(1) + row[0] : row;
      }),
    );
  };
  const toolRow = () => {
    const tool = (id, label) =>
      press(ED.tool === id ? "pb-chip on" : "pb-chip", label, () => {
        ED.tool = id;
        renderEditor();
      });
    return el(
      "div",
      { cls: "pb-row" },
      tool("pen", "Pen"),
      tool("fill", "Fill"),
      tool("pick", "Pick"),
      press("pb-chip", "Undo", () => {
        const last = history.pop();
        if (!last) return;
        Object.assign(M[last.id], JSON.parse(last.data));
        ED.id = last.id;
        persistBuddy(last.id);
        renderEditor();
      }),
      press("pb-chip", "\u2190", () => shift(-1, 0)),
      press("pb-chip", "\u2192", () => shift(1, 0)),
      press("pb-chip", "\u2191", () => shift(0, -1)),
      press("pb-chip", "\u2193", () => shift(0, 1)),
      press("pb-chip", "Clear", () => {
        snapshot();
        writeFrame(Array(ROWS).fill(".".repeat(COLS)));
      }),
    );
  };

  const styleTab = () => {
    const current = styleOf(ED.id);
    const heading = (txt) => editor.appendChild(el("div", { cls: "pb-sec", txt }));
    const choose = (key, values, fallback) =>
      editor.appendChild(
        chips(
          values,
          current[key] || fallback,
          (v) => v[0].toUpperCase() + v.slice(1),
          (v) => {
            setStyle(ED.id, key, v);
            renderEditor();
          },
        ),
      );
    heading("Hat");
    choose("hat", Object.keys(HATS), "none");
    heading("Trail while walking");
    choose("trail", ["none", "sparkle", "hearts", "notes"], "none");
    heading("Walking speed");
    editor.appendChild(
      chips(
        [30, 54, 100],
        cfg.speed,
        (v) => ({ 30: "Slow", 54: "Normal", 100: "Zippy" })[v],
        (v) => {
          cfg.speed = v;
          saveCfg(cfg);
          renderEditor();
        },
      ),
    );
    heading("Theme colour");
    const colour = el("input", { type: "color", value: accentOf(ED.id) });
    colour.addEventListener("change", () => {
      setStyle(ED.id, "color", colour.value);
      renderEditor();
    });
    editor.appendChild(
      el(
        "div",
        { cls: "pb-row" },
        colour,
        press("pb-chip", "Use default", () => {
          setStyle(ED.id, "color", "");
          renderEditor();
        }),
      ),
    );
    heading("Catchphrase (said when you pet it)");
    const phrase = el("input", { cls: "pb-in", maxlength: "60", value: current.phrase || "" });
    phrase.addEventListener("input", () => setStyle(ED.id, "phrase", phrase.value));
    editor.appendChild(phrase);
  };

  const closeEditor = () => {
    ED.open = 0;
    editor.style.display = "none";
  };
  const openEditor = () => {
    closeMenu();
    ED.open = 1;
    ED.id = getMid();
    ED.frame = "idle";
    ED.brush = Object.keys(M[ED.id].k)[0] || "O";
    ED.msg = "";
    renderEditor();
    editor.style.display = "block";
    popIn(editor, "translate(-50%,-50%)");
  };

  const renderEditor = () => {
    const m = M[ED.id];
    editor.replaceChildren();
    syncTheme(ED.id);

    const hd = el(
      "div",
      { cls: "pb-hd" },
      el("span", { txt: `Edit Buddy: ${m.n}` }),
      el("button", { cls: "pb-chip", type: "button", txt: "Close" }),
    );
    hd.lastChild.addEventListener("click", closeEditor);
    editor.appendChild(hd);

    const mRow = el("div", { cls: "pb-row" });
    Object.keys(M).forEach((id) => {
      const chip = el("button", {
        cls: ED.id === id ? "pb-chip on" : "pb-chip",
        type: "button",
        txt: M[id].n,
      });
      chip.addEventListener("click", () => {
        ED.id = id;
        ED.brush = Object.keys(M[id].k)[0] || "O";
        ED.msg = "";
        renderEditor();
      });
      mRow.appendChild(chip);
    });
    editor.appendChild(mRow);

    const tabs = el("div", { cls: "pb-tabs" });
    [
      ["paint", "Paint"],
      ["style", "Style"],
      ["ai", "AI edit"],
    ].forEach(([key, lbl]) => {
      const b = el("button", { cls: ED.tab === key ? "pb-chip on" : "pb-chip", type: "button", txt: lbl });
      b.addEventListener("click", () => {
        ED.tab = key;
        renderEditor();
      });
      tabs.appendChild(b);
    });
    editor.appendChild(tabs);

    if (ED.tab === "paint") {
      const nameRow = el("div", { cls: "pb-row" });
      const nameIn = el("input", {
        cls: "pb-in",
        type: "text",
        value: m.n,
        placeholder: "Buddy name",
        st: { flex: "1" },
      });
      const saveName = el("button", { cls: "pb-chip", type: "button", txt: "Rename" });
      saveName.addEventListener("click", () => {
        const v = nameIn.value.trim();
        if (v) {
          m.n = v.slice(0, 28);
          persistBuddy(ED.id);
          ED.msg = "Saved name.";
          renderEditor();
        }
      });
      nameRow.appendChild(nameIn);
      nameRow.appendChild(saveName);
      editor.appendChild(nameRow);

      const fRow = el("div", { cls: "pb-row" });
      FNAMES.forEach((fn) => {
        const b = el("button", { cls: ED.frame === fn ? "pb-chip on" : "pb-chip", type: "button", txt: fn });
        b.addEventListener("click", () => {
          ED.frame = fn;
          renderEditor();
        });
        fRow.appendChild(b);
      });
      editor.appendChild(fRow);

      const rows = getFrameRows(ED.id, ED.frame);
      const grid = el("div", { cls: "pb-px" });
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          const ch = rows[r][c];
          const cell = el("div", { cls: "pb-cell", st: { background: ch === "." ? "" : m.k[ch] || "#f0f" } });
          const paintCell = () => {
            setPixel(ED.id, ED.frame, r, c, ED.brush);
            cell.style.background = ED.brush === "." ? "" : m.k[ED.brush] || "#f0f";
          };
          cell.paint = () => (ED.tool === "pen" ? paintCell() : useTool(r, c));
          grid.appendChild(cell);
        }
      grid.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        snapshot();
        ED.painting = ED.tool === "pen" ? 1 : 0;
        if (e.target.paint) e.target.paint();
      });
      /* elementFromPoint makes drag painting work on touch screens too */
      grid.addEventListener("pointermove", (e) => {
        if (!ED.painting) return;
        const cell = shadow.elementFromPoint(e.clientX, e.clientY);
        if (cell && cell.paint) cell.paint();
      });
      editor.appendChild(grid);
      editor.appendChild(toolRow());

      const palRow = el("div", { cls: "pb-row" });
      const eraseBtn = el("button", {
        cls: ED.brush === "." ? "pb-sw on" : "pb-sw",
        type: "button",
        txt: ".",
        title: "Eraser",
        st: { background: "rgba(148,163,184,.35)" },
      });
      eraseBtn.addEventListener("click", () => {
        ED.brush = ".";
        renderEditor();
      });
      palRow.appendChild(eraseBtn);

      Object.entries(m.k).forEach(([k, col]) => {
        const sw = el("button", {
          cls: ED.brush === k ? "pb-sw on" : "pb-sw",
          type: "button",
          txt: k,
          title: `${k}: ${col}`,
          st: { background: col },
        });
        sw.addEventListener("click", () => {
          ED.brush = k;
          renderEditor();
        });
        palRow.appendChild(sw);
      });
      editor.appendChild(palRow);

      const colRow = el("div", { cls: "pb-row" });
      const colorPick = el("input", {
        type: "color",
        value: ED.brush !== "." && m.k[ED.brush] ? m.k[ED.brush] : "#38bdf8",
        st: { width: "34px", height: "26px", border: "0", background: "transparent", cursor: "pointer" },
      });
      colorPick.addEventListener("input", () => {
        if (ED.brush !== ".") {
          m.k[ED.brush] = colorPick.value;
          persistBuddy(ED.id);
          const sws = palRow.querySelectorAll(".pb-sw");
          sws.forEach((s) => {
            if (s.textContent === ED.brush) s.style.background = colorPick.value;
          });
          grid.querySelectorAll(".pb-cell").forEach((cell, idx) => {
            const r = (idx / COLS) | 0,
              c = idx % COLS;
            if (getFrameRows(ED.id, ED.frame)[r][c] === ED.brush) cell.style.background = colorPick.value;
          });
        }
      });
      const addColorBtn = el("button", { cls: "pb-chip", type: "button", txt: "+ Color" });
      addColorBtn.addEventListener("click", () => {
        const pool = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        const next = [...pool].find((ch) => !m.k[ch]);
        if (!next) {
          ED.msg = "Palette full.";
          renderEditor();
          return;
        }
        m.k[next] = colorPick.value;
        ED.brush = next;
        persistBuddy(ED.id);
        ED.msg = `Added key ${next}`;
        renderEditor();
      });
      const mirrorBtn = el("button", { cls: "pb-chip", type: "button", txt: "Mirror" });
      mirrorBtn.addEventListener("click", () => {
        const cur = getFrameRows(ED.id, ED.frame).map((row) => row.split("").reverse().join(""));
        if (ED.frame === "idle") m.b = cur;
        else {
          if (!m.x[ED.frame]) m.x[ED.frame] = {};
          cur.forEach((row, i) => {
            m.x[ED.frame][i] = row;
          });
        }
        persistBuddy(ED.id);
        ED.msg = "Mirrored frame.";
        renderEditor();
      });
      const resetBtn = el("button", { cls: "pb-chip", type: "button", txt: "Reset" });
      resetBtn.addEventListener("click", () => {
        resetBuddy(ED.id);
        ED.msg = "Reset to default.";
        renderEditor();
      });
      colRow.appendChild(colorPick);
      colRow.appendChild(addColorBtn);
      colRow.appendChild(mirrorBtn);
      colRow.appendChild(resetBtn);
      editor.appendChild(colRow);
    } else if (ED.tab === "style") {
      styleTab();
    } else {
      editor.appendChild(el("div", { cls: "pb-sec", txt: "1. Describe your edit & copy prompt" }));
      const reqIn = el("input", {
        cls: "pb-in",
        type: "text",
        value: ED.req,
        placeholder: "e.g. turn it into a cyber frog with neon green eyes",
      });
      reqIn.addEventListener("input", () => {
        ED.req = reqIn.value;
      });
      editor.appendChild(reqIn);

      const copyRow = el("div", { cls: "pb-row", st: { marginTop: "6px" } });
      const copyBtn = el("button", { cls: "pb-chip on", type: "button", txt: "Copy AI Prompt" });
      copyBtn.addEventListener("click", () => {
        const prompt = buildAiPrompt(ED.id, ED.req.trim());
        if (navigator.clipboard && navigator.clipboard.writeText)
          navigator.clipboard
            .writeText(prompt)
            .then(() => {
              ED.msg = "Copied prompt! Paste it into the chat.";
              renderEditor();
            })
            .catch(() => {
              ED.paste = prompt;
              ED.msg = "Prompt placed below (copy manually).";
              renderEditor();
            });
        else {
          ED.paste = prompt;
          ED.msg = "Prompt placed below (copy manually).";
          renderEditor();
        }
      });
      const expBtn = el("button", { cls: "pb-chip", type: "button", txt: "Export JSON" });
      expBtn.addEventListener("click", () => {
        ED.paste = JSON.stringify({ mascot: ED.id, name: m.n, palette: m.k, base: m.b, extra: m.x }, null, 2);
        ED.msg = "Exported current buddy JSON.";
        renderEditor();
      });
      copyRow.appendChild(copyBtn);
      copyRow.appendChild(expBtn);
      editor.appendChild(copyRow);

      editor.appendChild(el("div", { cls: "pb-sec", txt: "2. Paste AI reply or JSON to apply" }));
      const ta = el("textarea", { cls: "pb-ta", placeholder: "Paste ```pb-edit ...``` or raw JSON here" });
      ta.value = ED.paste;
      ta.addEventListener("input", () => {
        ED.paste = ta.value;
      });
      editor.appendChild(ta);

      const appRow = el("div", { cls: "pb-row", st: { marginTop: "6px" } });
      const appBtn = el("button", { cls: "pb-chip on", type: "button", txt: "Apply Edit" });
      appBtn.addEventListener("click", () => {
        const parsed = parseEdit(ta.value);
        if (!parsed) {
          ED.msg = "Could not find valid edit JSON.";
          renderEditor();
          return;
        }
        const tid = applyEdit(parsed);
        if (!tid) {
          ED.msg = "Nothing valid to change. Rows need 16 characters and base needs 14 rows.";
          renderEditor();
          return;
        }
        ED.id = tid;
        ED.msg = `Applied edit to ${M[tid].n}!`;
        renderEditor();
      });
      const rstBtn = el("button", { cls: "pb-chip", type: "button", txt: "Reset Buddy" });
      rstBtn.addEventListener("click", () => {
        resetBuddy(ED.id);
        ED.msg = "Reset to default.";
        renderEditor();
      });
      appRow.appendChild(appBtn);
      appRow.appendChild(rstBtn);
      editor.appendChild(appRow);
    }

    editor.appendChild(el("div", { cls: "pb-msg", txt: ED.msg }));
  };

  const stopPaint = () => {
    if (ED.painting) {
      ED.painting = 0;
      persistBuddy(ED.id);
    }
  };
  addEventListener("pointerup", stopPaint);
  addEventListener("pointercancel", stopPaint);

  /* Speech, bond level and chat interactions */
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const popIn = (node, base = "") => {
    if (!node.animate || reduced()) return;
    node.animate(
      [
        { opacity: 0, transform: `${base} translateY(10px) scale(.9)` },
        { opacity: 1, transform: `${base} translateY(0) scale(1)` },
      ],
      { duration: 220, easing: "cubic-bezier(.2,1.4,.4,1)" },
    );
  };

  const bubble = el("div", { id: "pb-say", role: "status" });
  root.appendChild(bubble);
  let sayTimer = 0;
  const say = (text, ms = 2600) => {
    if (cfg.hide) return;
    syncTheme();
    bubble.textContent = text;
    bubble.style.display = "block";
    const { w } = met();
    const left = Math.max(
      8,
      Math.min(innerWidth - bubble.offsetWidth - 8, S.x + w / 2 - bubble.offsetWidth / 2),
    );
    bubble.style.left = left + "px";
    bubble.style.top = Math.max(8, S.y - bubble.offsetHeight - 24) + "px";
    popIn(bubble);
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => (bubble.style.display = "none"), ms);
  };
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  const level = () => Math.floor((cfg.xp || 0) / 50) + 1;
  const addXp = (n) => {
    const before = level();
    cfg.xp = (cfg.xp || 0) + n;
    saveCfg(cfg);
    if (level() > before) {
      celebrate();
      say(`Level ${level()}! We're getting closer.`);
    }
  };

  const highFive = () => {
    wake();
    wave();
    spark(S.x + met().w, S.y, "#fde047", 8);
    tone(700, 1100, 0.07, "square", 0.035);
    say("High five!");
    addXp(3);
  };
  const fortune = () => {
    popEmote("bulb", 2);
    say(
      pick([
        "Your next bug is a missing comma.",
        "Save your work. Just saying.",
        "A great idea arrives after a glass of water.",
        "Ask the question you think is silly.",
        "Today's build works on the second try.",
      ]),
      3500,
    );
  };

  /* Puts text in the chat box. You still decide whether to send it. */
  const fillChat = (text) => {
    refreshDom(1);
    if (!cIn) return say("I can't find the chat box.");
    cIn.focus();
    if (cIn.tagName === "TEXTAREA") {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      set.call(cIn, (cIn.value ? cIn.value + "\n" : "") + text);
      cIn.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      getSelection().selectAllChildren(cIn);
      getSelection().collapseToEnd();
      document.execCommand("insertText", false, text);
    }
    say("It's in the box. Press send!");
  };

  const TRICKS = { wave, dance, spin, party: celebrate, love: () => pet(1), fly: rocketTest };
  const teachTricks = () =>
    fillChat(
      `I have a tiny pixel pet called ${getM().n} on my screen. You can control it: write the word buddy, a colon and a trick name, all inside double square brackets. Tricks: ${Object.keys(TRICKS).join(", ")}. Say hello to it and use one trick.`,
    );
  const askChat = (kind) =>
    fillChat(
      {
        joke: `Tell me one short joke that my pixel pet ${getM().n} would love.`,
        story: `Write a tiny four-sentence adventure starring my pixel pet ${getM().n}.`,
        coach: `Act as my pixel pet ${getM().n}: give me one cheerful sentence of motivation and one small next step for what we were discussing.`,
      }[kind],
    );

  /* The AI can trigger tricks. Only commands that appear while a reply is being written count. */
  const trickCounts = () => {
    const counts = {};
    for (const hit of (document.body.textContent || "").matchAll(/\[\[buddy:(\w+)\]\]/g))
      counts[hit[1]] = (counts[hit[1]] || 0) + 1;
    return counts;
  };
  let seenTricks = null;
  let replyStart = 0;
  const followReply = (generating, finished) => {
    if (generating && !seenTricks) {
      seenTricks = trickCounts();
      replyStart = Date.now();
      say(pick(["Ooh, a reply!", "Thinking along...", "I'll keep watch."]), 1800);
    }
    if (!seenTricks || !cfg.aiTricks) {
      if (finished) seenTricks = null;
      return;
    }
    const now = trickCounts();
    for (const name of Object.keys(now)) {
      if (Object.prototype.hasOwnProperty.call(TRICKS, name) && now[name] > (seenTricks[name] || 0))
        TRICKS[name]();
    }
    seenTricks = now;
    if (finished) {
      seenTricks = null;
      const secs = Math.max(1, Math.round((Date.now() - replyStart) / 1000));
      say(secs > 40 ? `Phew, ${secs}s. That was a long one!` : `Done in ${secs}s!`);
      addXp(5);
    }
  };

  const TRAILS = { sparkle: "star", hearts: "heart", notes: "note" };
  setInterval(() => {
    const glyphName = TRAILS[styleOf(getMid()).trail];
    if (!glyphName || cfg.hide || S.mode !== "walk" || document.hidden) return;
    glyph(glyphName, S.x + (S.dir > 0 ? 0 : met().w), S.y + met().ht / 2, accentOf(getMid()), 2, 0, -22);
  }, 280);

  let lastReaction = 0;
  const react = (text) => {
    if (Date.now() - lastReaction < 4000) return;
    lastReaction = Date.now();
    popEmote("bulb", 1.2);
    say(text, 1600);
  };
  document.addEventListener("copy", (e) => {
    if (!e.composedPath().includes(host)) react("Copied! Good pick.");
  });
  document.addEventListener("paste", (e) => {
    const length = (e.clipboardData && e.clipboardData.getData("text").length) || 0;
    if (!e.composedPath().includes(host) && length > 600) react("Whoa, big paste!");
  });
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 300000) {
      wake();
      wave();
      say("Welcome back!");
    }
  });
  hit.addEventListener("click", () => {
    const phrase = styleOf(getMid()).phrase;
    if (phrase) say(phrase, 1800);
  });

  /* Menu */

  const press = (cls, txt, fn) => {
    const b = el("button", { cls, type: "button", txt });
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      fn();
    });
    return b;
  };
  const tog = (label, key, after) => {
    const b = el(
      "button",
      { cls: "pb-sw-row", type: "button", role: "switch", "aria-checked": String(!!cfg[key]) },
      el("span", { txt: label }),
      el("span", { cls: "pb-knob" }),
    );
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      cfg[key] = cfg[key] ? 0 : 1;
      saveCfg(cfg);
      if (after) after();
      buildMenu();
    });
    return b;
  };
  const section = (title, cls, items) => {
    menu.appendChild(el("div", { cls: "pb-sec", txt: title }));
    menu.appendChild(el("div", { cls }, ...items));
  };

  let menuTab = "Play";
  const tabBar = (names, current, onPick) =>
    el(
      "div",
      { cls: "pb-tabs" },
      ...names.map((name) => press(name === current ? "on" : "", name, () => onPick(name))),
    );
  const portrait = () => {
    const id = getMid();
    const canvas = el("canvas", { width: "80", height: "95" });
    const g = canvas.getContext("2d");
    FRAMES[id].idle.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] === ".") continue;
        g.fillStyle = M[id].k[row[c]] || "#f0f";
        g.fillRect(c * 5, 25 + r * 5, 5, 5);
      }
    });
    drawHat(g, id, FRAMES[id].idle, 0, 25, 5);
    return canvas;
  };

  const actions = (list) =>
    el(
      "div",
      { cls: "pb-grid" },
      ...list.map(([label, fn]) =>
        press("pb-btn", label, () => {
          closeMenu();
          fn();
        }),
      ),
    );
  const chips = (values, current, label, onPick) =>
    el(
      "div",
      { cls: "pb-row" },
      ...values.map((v) => press(v === current ? "pb-chip on" : "pb-chip", label(v), () => onPick(v))),
    );

  const comeHere = () => {
    const b = bounds();
    wake();
    S.tRat = ratOf(b, S.mx - met().w / 2);
    S.mode = "walk";
    say("Coming!", 1200);
  };
  const nap = () => {
    S.lastI = performance.now() - 60000;
    say("Just five minutes...", 1500);
  };
  const jump = () => {
    wake();
    S.hopV = -360;
    S.sx = 0.8;
    S.sy = 1.25;
    tone(300, 700, 0.12, "square", 0.03);
  };

  const buildMenu = () => {
    const m = getM();
    menu.replaceChildren();
    syncTheme();
    const bar = el("i");
    bar.style.width = ((cfg.xp || 0) % 50) * 2 + "%";
    const info = el(
      "div",
      {},
      el("b", { txt: m.n }),
      el("small", { txt: `Bond level ${level()}` }),
      el("div", { cls: "pb-bar" }, bar),
    );
    menu.appendChild(el("div", { cls: "pb-head" }, portrait(), info, press("pb-chip", "\u00d7", closeMenu)));
    menu.appendChild(
      tabBar(["Play", "AI", "Buddy", "Settings"], menuTab, (name) => {
        menuTab = name;
        buildMenu();
      }),
    );
    const body = el("div", { cls: "pb-body" });
    menu.appendChild(body);
    const add = (...nodes) => nodes.forEach((n) => body.appendChild(n));

    if (menuTab === "Play") {
      add(
        actions([
          ["Wave", wave],
          ["Dance", dance],
          ["Spin", spin],
          ["Jump", jump],
          ["Come here", comeHere],
          ["High five", highFive],
          ["Toss toy", () => tossBall()],
          ["Treat", dropTreat],
          ["Confetti", celebrate],
          ["Parachute", dropTest],
          ["Rocket", rocketTest],
          ["Nap", nap],
        ]),
      );
      if (snowLive())
        add(
          el("div", { cls: "pb-sec", txt: "Snow" }),
          actions([
            ["Throw ball", () => snowPlay("throw")],
            ["Roll ball", () => snowPlay("roll")],
            ["Build one", () => snowPlay("build")],
          ]),
        );
    } else if (menuTab === "AI") {
      add(
        actions([
          ["Teach tricks", teachTricks],
          ["Ask a joke", () => askChat("joke")],
          ["Story time", () => askChat("story")],
          ["Pep talk", () => askChat("coach")],
          ["Fortune", fortune],
        ]),
        el("div", { cls: "pb-sec", txt: "These fill the chat box. You press send." }),
        tog("Let the AI do tricks", "aiTricks"),
        tog("Offer buddy edits from chat", "aiWatch"),
      );
    } else if (menuTab === "Buddy") {
      add(
        chips(
          VMS,
          cfg.mascot,
          (id) => (id === "auto" ? "Auto" : M[id].n),
          (id) => {
            cfg.mascot = id;
            saveCfg(cfg);
            wave();
            buildMenu();
          },
        ),
        el("div", { cls: "pb-sec", txt: "Size" }),
        chips(
          [2, 3, 4, 5],
          cfg.scale,
          (v) => v + "x",
          (v) => {
            cfg.scale = v;
            saveCfg(cfg);
            sizeCv();
            const b = bounds();
            S.x = hX(b, S.rat);
            S.y = b.hy;
            buildMenu();
          },
        ),
        press("pb-chip on", "Customize buddy", openEditor),
      );
    } else {
      add(
        tog("Walk around", "walk", wake),
        tog("Watch the cursor", "look"),
        tog("Fall asleep when idle", "sleep", wake),
        tog("Thinking bubble", "work"),
        tog("React to typing", "type"),
        tog("Sound effects", "sfx", () => tone(520, 740, 0.08, "square", 0.035)),
        press("pb-chip", "Hide buddy", () => {
          cfg.hide = 1;
          saveCfg(cfg);
          applyHide();
        }),
      );
    }
  };
  const openMenu = (x, y) => {
    buildMenu();
    menu.style.display = "block";
    popIn(menu);
    const mw = menu.offsetWidth || 220,
      mh = menu.offsetHeight || 410;
    menu.style.left = Math.max(8, Math.min(innerWidth - mw - 8, x)) + "px";
    menu.style.top = Math.max(8, Math.min(innerHeight - mh - 8, y - mh + 16)) + "px";
    S.menu = 1;
  };
  const clrLp = () => {
    if (S.lp !== null) {
      clearTimeout(S.lp);
      S.lp = null;
    }
  };

  let lastTickle = 0;
  hit.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (Date.now() - lastTickle < 900) return;
      lastTickle = Date.now();
      pet(1);
      say(pick(["Hehe!", "That tickles!", "Stop it! (don't)"]), 1400);
      addXp(1);
    },
    { passive: false },
  );
  hit.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
    clrLp();
    S.drag = 0;
    S.pid = null;
    hit.classList.remove("drag");
    openMenu(e.clientX, e.clientY);
  });
  hit.addEventListener("pointerdown", (e) => {
    if (e.button === 2) return;
    if (e.altKey) {
      e.preventDefault();
      tossBall();
      return;
    }
    if (e.shiftKey) {
      e.preventDefault();
      openMenu(e.clientX, e.clientY);
      return;
    }
    closeMenu();
    wake();
    S.drag = 1;
    S.pid = e.pointerId;
    S.dsx = e.clientX;
    S.dsy = e.clientY;
    S.dx = e.clientX - S.x;
    S.dy = e.clientY - (S.y + S.hopY);
    S.dm = 0;
    S.hopY = S.hopV = S.vx = S.vy = S.shakeE = 0;
    S.px = e.clientX;
    S.py = e.clientY;
    S.pt = performance.now();
    hit.classList.add("drag");
    try {
      hit.setPointerCapture(e.pointerId);
    } catch {}
    if (e.pointerType === "touch") {
      clrLp();
      S.lp = setTimeout(() => {
        if (S.drag && !S.dm) {
          S.drag = 0;
          S.pid = null;
          hit.classList.remove("drag");
          openMenu(e.clientX, e.clientY);
        }
      }, 520);
    }
  });
  hit.addEventListener("pointermove", (e) => {
    if (S.drag && e.pointerId === S.pid) {
      if (Math.hypot(e.clientX - S.dsx, e.clientY - S.dsy) > 5) {
        S.dm = 1;
        clrLp();
      }
      const now = performance.now(),
        dt = Math.max(0.012, (now - S.pt) / 1000),
        nvx = (e.clientX - S.px) / dt;
      if (Math.abs(nvx) > 550 && Math.sign(nvx) !== Math.sign(S.vx)) S.shakeE += 1;
      S.vx = nvx;
      S.vy = (e.clientY - S.py) / dt;
      S.px = e.clientX;
      S.py = e.clientY;
      S.pt = now;
      const { w, ht, trim } = met();
      S.x = Math.max(8, Math.min(innerWidth - w - 8, e.clientX - S.dx));
      S.y = Math.max(8, Math.min(innerHeight - ht + trim - 8, e.clientY - S.dy));
      return;
    }
    if (!S.drag && e.pointerType === "mouse") {
      const r = hit.getBoundingClientRect(),
        sd = e.clientX - (r.left + r.width / 2) >= 0 ? 1 : -1,
        now = performance.now();
      if (now - S.pT > 900) S.flip = 0;
      if (S.pSide && sd !== S.pSide) {
        S.flip++;
        S.pT = now;
        if (S.flip >= 4) {
          S.flip = 0;
          pet(1);
        }
      }
      S.pSide = sd;
    }
  });
  const endDrag = (e) => {
    clrLp();
    if (!S.drag || (e && e.pointerId !== S.pid)) return;
    S.drag = 0;
    S.pid = null;
    hit.classList.remove("drag");
    if (!S.dm) {
      const now = performance.now();
      S.clkN = now - S.clkT < 480 ? S.clkN + 1 : 1;
      S.clkT = now;
      if (S.clkN === 3) {
        S.clkN = 0;
        dance();
      } else if (S.clkN === 2) spin();
      else pet(1);
      return;
    }
    const b = bounds(),
      dy = S.y - b.hy;
    S.rat = ratOf(b, S.x);
    if (S.shakeE >= 5 || Math.abs(S.vx) > 1100) {
      S.y = b.hy;
      S.x = hX(b, S.rat);
      dizzy();
    } else if (dy < -26) {
      S.mode = "parachute";
      S.vy = Math.max(-40, Math.min(30, S.vy * 0.15));
      tone(300, 520, 0.1, "sine", 0.035);
    } else if (dy > 26) {
      S.mode = "rocket";
      S.vy = 0;
      tone(130, 310, 0.12, "sawtooth", 0.03);
    } else {
      S.y = b.hy;
      S.x = hX(b, S.rat);
      S.mode = "idle";
      S.sx = 1.18;
      S.sy = 0.84;
      dust(S.x + met().w / 2, S.y + met().ht - met().trim, 4);
    }
  };
  hit.addEventListener("pointerup", endDrag);
  hit.addEventListener("pointercancel", endDrag);
  addEventListener("blur", () => {
    clrLp();
    if (S.drag) endDrag();
  });
  tab.addEventListener("click", () => {
    cfg.hide = 0;
    saveCfg(cfg);
    applyHide();
    wave();
  });
  document.addEventListener(
    "pointermove",
    (e) => {
      S.mx = e.clientX;
      S.my = e.clientY;
    },
    { passive: true },
  );
  document.addEventListener("pointerdown", (e) => {
    const path = e.composedPath();
    if (S.menu && !path.includes(menu) && !path.includes(hit)) closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (ED.open) closeEditor();
      else if (S.menu) closeMenu();
    }
    if (e.composedPath().includes(host)) return;
    if (cIn && e.target instanceof Node && (e.target === cIn || cIn.contains(e.target))) {
      wake();
      if (cfg.type && !S.drag) {
        if (e.key === "Enter" && !e.shiftKey) {
          S.hopV = -145;
          S.sx = 0.9;
          S.sy = 1.12;
          spark(S.x + met().w / 2, S.y + 4, getM().a, 3);
        } else if (e.key.length === 1 && S.hopY === 0) {
          S.sy = 0.93;
          S.sx = 1.06;
        }
      }
    }
  });

  /* Snow on the page */
  const snow = { seen: 0, depth: 0, lift: 0, snowing: false, cap: 0, play: 30 };
  const snowLive = () => performance.now() - snow.seen < 500;
  const toSnow = (message) =>
    document.dispatchEvent(new CustomEvent("pbx:pet", { detail: JSON.stringify(message) }));

  const snowPlay = (cmd, manual = true) => {
    if (!snowLive() || busy()) return;
    wake();
    toSnow({ type: "command", cmd, manual });
    if (cmd === "throw") {
      S.dir = S.x + met().w / 2 > innerWidth / 2 ? -1 : 1;
      wave();
    } else if (cmd === "roll") {
      const b = bounds();
      S.tRat = S.x + met().w / 2 > innerWidth / 2 ? 0 : 1;
      if (b.max - b.min > 40) S.mode = "walk";
      popEmote("bolt", 1.2);
    } else popEmote("bulb", 1.5);
  };

  const SNOW_LINES = [
    [/built a 2-tier/, "A snow friend!", wave],
    [/upgraded a snowman/, "Ooh, a top hat!", spin],
    [/unstacked/, "Aw, my friend...", null],
    [/hit a snowman/, "Bullseye!", dance],
    [/crumbled|smashed/, "Poof!", null],
    [/cleared all snow/, "Where did it all go?", null],
    [/snow flurry/, "More snow!", dance],
  ];

  document.addEventListener("pbx:snow", (event) => {
    let message;
    try {
      message = JSON.parse(event.detail);
    } catch {
      return;
    }
    if (message.type === "tick") {
      snow.seen = performance.now();
      snow.depth = message.depth;
      snow.snowing = message.snowing;
    } else if (cfg.hide || !snowLive()) {
      return;
    } else if (message.type === "hit") {
      wake();
      snow.cap = 1;
      if (message.speed > 750) dizzy();
      else {
        S.hopV = -220;
        S.sx = 1.25;
        S.sy = 0.76;
        popEmote("bolt", 1.2);
        tone(300, 180, 0.12, "square", 0.03);
      }
      say(pick(["Hey! Snowball!", "Brr, cold!", "I'll get you back!"]), 1600);
    } else if (message.type === "action") {
      const found = SNOW_LINES.find(([pattern]) => pattern.test(message.text));
      if (!found || Date.now() - lastReaction < 4000) return;
      lastReaction = Date.now();
      say(found[1], 1800);
      if (found[2] && !S.drag && S.mode !== "walk") found[2]();
    }
  });

  /* Tells the snow where the pet is, and gathers flakes on its head. */
  const syncSnow = (dt) => {
    const { w, ht, trim } = met();
    toSnow({
      type: "state",
      x: S.x + w / 2,
      feet: S.y + S.hopY + ht - trim,
      w,
      h: ht - trim,
      mode: S.mode,
      drag: !!S.drag,
    });
    const live = snowLive();
    const sink = live && !busy() && !S.drag ? Math.min(30, snow.depth * 0.5) : 0;
    snow.lift += (sink - snow.lift) * Math.min(1, dt * 8);
    if (!live) {
      snow.cap = 0;
      return;
    }
    const shaking = S.drag || busy() || ["spin", "dance", "dizzy", "celebrate"].includes(S.mode) || S.hopY < -8;
    if (shaking) {
      if (snow.cap > 0.25) toSnow({ type: "shake" });
      snow.cap = 0;
    } else if (snow.snowing) snow.cap = Math.min(1, snow.cap + dt / 40);
    else snow.cap = Math.max(0, snow.cap - dt / 20);

    /* now and then the pet plays on its own */
    if (cfg.walk && !S.gen && !S.menu && S.mode === "idle") {
      snow.play -= dt;
      if (snow.play <= 0) {
        snow.play = 35 + Math.random() * 40;
        snowPlay(Math.random() < 0.6 ? "roll" : "throw", false);
      }
    }
  };

  const drawSnowCap = (rows, ox, oy, sc) => {
    if (snow.cap < 0.15) return;
    const depth = Math.max(1, Math.round(snow.cap * sc * 1.3));
    for (let c = 0; c < COLS; c++) {
      const r = rows.findIndex((row) => row[c] !== ".");
      if (r < 0 || r > ROWS / 2) continue;
      ctx.fillStyle = "#f8fbff";
      ctx.fillRect(Math.round(ox + c * sc), Math.round(oy + r * sc - depth / 2), sc, depth);
    }
  };

  const loop = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - S.lastF) / 1000));
    S.lastF = now;
    refreshDom(0);
    if (!cfg.hide) {
      step(dt, now);
      syncSnow(dt);
      render();
      drawFx(dt);
    } else fx.clearRect(0, 0, innerWidth, innerHeight);
    requestAnimationFrame(loop);
  };
  refreshDom(1);
  syncTheme();
  applyHide();
  requestAnimationFrame(loop);
})();
