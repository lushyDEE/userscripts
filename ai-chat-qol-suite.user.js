// ==UserScript==
// @name         AI Chat QoL Suite
// @namespace    https://github.com/lushyDEE/userscripts
// @version      2.4.2
// @author       lushy
// @description  Prompt jump rail, prompt library, draft saver, chat export, reliable reply alerts, compact code blocks and customizable paste-to-.txt for AI chat sites.
// @license      MIT
// @match        https://chatgpt.com/*
// @match        https://chat.openai.com/*
// @match        https://claude.ai/*
// @match        https://gemini.google.com/*
// @match        https://chat.deepseek.com/*
// @match        https://www.perplexity.ai/*
// @match        https://perplexity.ai/*
// @match        https://venice.ai/*
// @match        https://grok.com/*
// @match        https://x.com/i/grok*
// @match        https://copilot.microsoft.com/*
// @match        https://poe.com/*
// @match        https://huggingface.co/chat/*
// @match        https://chat.qwen.ai/*
// @match        https://www.kimi.com/*
// @match        https://chat.mistral.ai/*
// @match        https://lmarena.ai/*
// @match        https://aistudio.google.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

// v2.4.2 changelog:
// - Rebuilt reply-done detection: a send must be detected, assistant output must
//   actually change, and the output must become stable before an alert can fire.
// - Prevented repeated/false completion alerts from stale or decorative Stop buttons.
// - Added alert sound, tab-title, background-only and completion-idle settings.
// - Added dock side, collapsed startup, compact code, code wrapping and line-number settings.
// - Added an optional custom filename to Paste to .TXT; blank names use a random snippet-*.txt.


(function () {
  "use strict";

  const HOST_ID = "ai-qol-host";
  if (document.getElementById(HOST_ID)) return;

  const SVG_NS = "http://www.w3.org/2000/svg";
  const STORAGE_PREFIX = "ai_qol_";
  const CODE_BAR_ATTR = "data-qol-bar";
  const CODE_CLAMP_ATTR = "data-qol-clamped";

  const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
  const EASE_SPRING = "cubic-bezier(0.22, 1.24, 0.36, 1)";
  const MAX_PREVIEW_CHARS = 150;
  const MAX_SEARCH_CHARS = 420;
  const SCAN_DEBOUNCE_MS = 400;
  const FLASH_DURATION_MS = 1050;
  const TICK_ROW_HEIGHT = 14;
  const CODE_MIN_LINES = 10;
  const CODE_HEIGHT_DESKTOP = 220;
  const CODE_HEIGHT_MOBILE = 186;
  const STREAM_IDLE_MS = 1400;
  const STREAM_POLL_MS = 190;
  const GUTTER_WRAP_LIMIT = 1500;

  const ICONS = {
    rail: ["M4 6h10", "M4 12h16", "M4 18h7", "M19 4v16"],
    txt: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"],
    code: ["M16 18l6-6-6-6", "M8 6l-6 6 6 6"],
    chevRight: ["M9 18l6-6-6-6"],
    chevLeft: ["M15 18l-6-6 6-6"],
    chevUp: ["M18 15l-6-6-6 6"],
    chevDown: ["M6 9l6 6 6-6"],
    search: ["M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z", "M21 21l-4.35-4.35"],
    close: ["M18 6L6 18", "M6 6l12 12"],
    copy: ["M9 9h10v10H9z", "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"],
    check: ["M20 6L9 17l-5-5"],
    full: ["M15 3h6v6", "M9 21H3v-6", "M21 3l-7 7", "M3 21l7-7"],
    save: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"],
    trash: ["M3 6h18", "M8 6V4h8v2", "M19 6l-1 14H6L5 6"],
    grip: ["M9 5h.01", "M9 12h.01", "M9 19h.01", "M15 5h.01", "M15 12h.01", "M15 19h.01"],
    wrap: ["M3 6h18", "M3 12h15a3 3 0 1 1 0 6h-4", "M16 16l-2 2 2 2", "M3 18h7"],
    lines: ["M10 6h11", "M10 12h11", "M10 18h11", "M4 6h1v4", "M4 10h2"],
    file: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6"],
  };

  const STYLES = {
    helper: "position:fixed;top:-9999px;left:-9999px;opacity:0",
    btn: "display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 ",
    shell:
      "position:relative;width:100%;box-sizing:border-box;z-index:2;user-select:none;-webkit-tap-highlight-color:transparent",
    fadeMask:
      "position:absolute;left:0;right:0;bottom:100%;height:42px;pointer-events:none;opacity:0;transition:opacity 200ms ease",
    bar: "display:flex;align-items:center;justify-content:space-between;gap:8px;height:36px;padding:0 8px 0 12px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,sans-serif;font-size:11px;line-height:1",
    leftMeta: "display:flex;align-items:center;gap:6px;min-width:0;flex:1;cursor:pointer;height:100%",
    liveDot: "width:6px;height:6px;border-radius:50%;flex-shrink:0;display:none",
    langPill:
      "font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;flex-shrink:0",
    metaSep: "opacity:0.5;flex-shrink:0",
    metaText:
      "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;font-variant-numeric:tabular-nums",
    rightBtns: "display:flex;align-items:center;gap:3px;flex-shrink:0",
    btnAlt:
      "display:inline-flex;align-items:center;justify-content:center;gap:5px;height:32px;padding:0 10px;border-radius:8px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;flex-shrink:0;-webkit-tap-highlight-color:transparent;transition:background-color 140ms ease,color 140ms ease,transform 110ms ease",
    row: "display:flex;align-items:stretch;min-width:max-content;min-height:100%",
    barAlt:
      "border-radius:999px;pointer-events:none;transition:width 140ms cubic-bezier(0.22,1.2,0.36,1),height 120ms ease,background-color 120ms ease,box-shadow 140ms ease,opacity 120ms ease",
    btnAltAlt:
      "position:relative;display:flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:none;border-radius:8px;background:transparent;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color 140ms ease,color 140ms ease,transform 110ms ease",
    hostEl:
      "position:fixed;inset:0;pointer-events:none;z-index:2147483645;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,sans-serif;-webkit-tap-highlight-color:transparent",
    handleBtn:
      "position:fixed;top:50%;transform:translateY(-50%);display:none;align-items:center;justify-content:center;width:24px;height:52px;padding:0;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);pointer-events:auto;cursor:pointer;opacity:0.86;-webkit-tap-highlight-color:transparent;transition:transform 180ms cubic-bezier(0.22,1.2,0.36,1),opacity 160ms ease",
    handleDot:
      "position:absolute;top:7px;left:50%;transform:translateX(-50%);width:5px;height:5px;border-radius:50%;display:none;pointer-events:none",
    dockEl:
      "position:fixed;top:50%;transform:translateY(-50%);display:none;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border-radius:14px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);pointer-events:auto;user-select:none;box-sizing:border-box;transition:opacity 180ms ease",
    txtDot:
      "position:absolute;top:4px;right:4px;width:5px;height:5px;border-radius:50%;display:none;pointer-events:none",
    railPanel:
      "position:fixed;top:50%;transform:translateY(-50%);display:none;flex-direction:column;align-items:center;gap:3px;padding:7px 3px;border-radius:14px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);pointer-events:auto;user-select:none;box-sizing:border-box",
    counterPill:
      "font-size:10px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-0.02em;line-height:1.1;padding:1px 2px;text-align:center",
    ticksBox:
      "display:flex;flex-direction:column;align-items:stretch;max-height:48vh;overflow-y:auto;overflow-x:hidden;width:36px;padding:3px 0;scrollbar-width:none;touch-action:none",
    previewCard:
      "position:fixed;top:0;left:0;display:none;opacity:0;min-width:192px;max-width:min(268px,calc(100vw - 104px));padding:9px 11px;border-radius:12px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);pointer-events:none;box-sizing:border-box;will-change:transform,opacity",
    previewHead: "display:flex;align-items:center;gap:6px;margin-bottom:5px;font-size:10.5px;line-height:1",
    previewBadge: "padding:2px 6px;border-radius:999px;font-weight:700;font-variant-numeric:tabular-nums",
    previewStatus: "font-weight:650;display:none",
    previewMeta: "margin-left:auto;font-variant-numeric:tabular-nums",
    previewText:
      "font-size:12.5px;line-height:1.42;word-break:break-word;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden",
    listPopover:
      "position:fixed;display:none;flex-direction:column;padding:10px;border-radius:14px;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);pointer-events:auto;box-sizing:border-box;gap:8px",
    listHead: "display:flex;align-items:center;justify-content:space-between;padding:0 2px",
    listTitle: "font-size:12.5px;font-weight:650",
    listInput:
      "width:100%;padding:7px 10px;border-radius:8px;font-size:12.5px;font-family:inherit;outline:none;box-sizing:border-box",
    listBody: "display:flex;flex-direction:column;gap:2px;overflow-y:auto;max-height:310px;padding-right:2px",
    txtPanel:
      "position:fixed;display:none;flex-direction:column;padding:12px;border-radius:14px;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);pointer-events:auto;box-sizing:border-box;gap:9px",
    txtHead: "display:flex;align-items:center;justify-content:space-between",
    txtArea:
      "width:100%;height:150px;resize:vertical;border-radius:8px;padding:9px;font-size:12px;line-height:1.45;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;outline:none;box-sizing:border-box",
    txtName: "width:100%;height:33px;border-radius:8px;padding:0 9px;font-size:12px;font-family:inherit;outline:none;box-sizing:border-box",
    txtRow: "display:flex;align-items:center;gap:6px",
    txtAttachBtn:
      "flex:1;height:33px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;padding:0 10px;display:inline-flex;align-items:center;justify-content:center;gap:6px;-webkit-tap-highlight-color:transparent;transition:transform 110ms ease",
    txtDownloadBtn:
      "height:33px;width:34px;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent",
    txtClearBtn:
      "height:33px;width:34px;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent",
    txtDragChip:
      "display:none;align-items:center;gap:8px;border-radius:8px;padding:7px 9px;font-size:12px;cursor:grab;user-select:none",
    txtDragLabel: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap",
    txtStatus: "font-size:11px;min-height:14px;word-break:break-word",
    toastEl:
      "position:fixed;top:16px;left:50%;transform:translateX(-50%);display:none;opacity:0;align-items:center;padding:7px 14px;border-radius:999px;font-size:12px;font-weight:600;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);pointer-events:none;z-index:2147483647;white-space:nowrap",
    flashEl:
      "position:fixed;display:none;opacity:0;border-radius:10px;pointer-events:none;box-sizing:border-box",
    viewerEl:
      "position:fixed;inset:0;width:100vw;height:100vh;display:none;flex-direction:column;pointer-events:auto;z-index:2147483647;box-sizing:border-box",
    viewerHeader:
      "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;flex-shrink:0;box-sizing:border-box",
    vLeft: "display:flex;align-items:center;gap:8px;min-width:0",
    viewerLangBadge:
      "padding:3px 8px;border-radius:999px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em",
    viewerLivePill:
      "display:none;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:650",
    viewerLiveDot: "width:6px;height:6px;border-radius:50%;flex-shrink:0",
    viewerMeta: "font-size:11.5px;font-variant-numeric:tabular-nums;white-space:nowrap",
    vActions: "display:flex;flex-wrap:wrap;align-items:center;gap:6px",
    viewerBody: "flex:1;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch",
  };

  const SKIPPED_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEMPLATE",
    "SVG",
    "PATH",
    "CIRCLE",
    "RECT",
    "LINE",
    "POLYLINE",
    "POLYGON",
    "CANVAS",
    "IMG",
    "PICTURE",
    "VIDEO",
    "AUDIO",
    "IFRAME",
    "SELECT",
    "TEXTAREA",
    "INPUT",
  ]);
  const BLOCK_TAGS = new Set([
    "P",
    "DIV",
    "LI",
    "BR",
    "PRE",
    "BLOCKQUOTE",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "TR",
  ]);
  const ACTION_LABEL_RE =
    /^(copy|edit|retry|regenerate|more|share|show|hide|expand|collapse|download|delete|thumbs|good|bad|voice|speak|read|listen|save|fork|branch|pin|unpin|bookmark|report|flag|fullscreen|wrap)/i;
  const ACTION_TESTID_RE =
    /copy|edit|action|retry|share|thumb|feedback|collapse|expand|toolbar|footer|header|avatar|icon/i;

  const LANG_EXT = {
    js: ".js",
    javascript: ".js",
    mjs: ".mjs",
    cjs: ".cjs",
    jsx: ".jsx",
    ts: ".ts",
    typescript: ".ts",
    tsx: ".tsx",
    py: ".py",
    python: ".py",
    html: ".html",
    htm: ".html",
    css: ".css",
    scss: ".scss",
    json: ".json",
    jsonc: ".json",
    md: ".md",
    markdown: ".md",
    sh: ".sh",
    bash: ".sh",
    zsh: ".sh",
    shell: ".sh",
    ps1: ".ps1",
    powershell: ".ps1",
    bat: ".bat",
    cmd: ".bat",
    lua: ".lua",
    luau: ".luau",
    gd: ".gd",
    gdscript: ".gd",
    kt: ".kt",
    kotlin: ".kt",
    java: ".java",
    c: ".c",
    h: ".h",
    cpp: ".cpp",
    cc: ".cpp",
    csharp: ".cs",
    cs: ".cs",
    go: ".go",
    golang: ".go",
    rs: ".rs",
    rust: ".rs",
    php: ".php",
    rb: ".rb",
    ruby: ".rb",
    sql: ".sql",
    xml: ".xml",
    svg: ".svg",
    yaml: ".yml",
    yml: ".yml",
    toml: ".toml",
    ini: ".ini",
    txt: ".txt",
    text: ".txt",
    plaintext: ".txt",
  };
  const IGNORE_LANG = new Set([
    "copy",
    "copied",
    "edit",
    "run",
    "download",
    "wrap",
    "expand",
    "collapse",
    "fullscreen",
    "code",
    "codeblock",
    "use",
    "apply",
    "preview",
    "save",
    "share",
  ]);
  const THINKING_EXCLUDE =
    ".ds-think-content,[class*='think-content'],[class*='thinking-content'],[data-testid*='thinking'],.qwen-chat-thinking-status-card";

  const SITE_ADAPTERS = [
    {
      name: "gemini",
      match: (host) => host === "gemini.google.com",
      promptSel: "user-query,user-query-content",
      textSel: ".query-text,[data-test-id='query-text'],.query-text-line",
      aiExclude: "model-response,response-container,.model-response-text",
    },
    {
      name: "aistudio",
      match: (host) => host === "aistudio.google.com",
      promptSel: "ms-chat-turn .chat-turn-container.user,ms-chat-turn:has([data-turn-role='User'])",
      textSel: ".user-prompt-container,.turn-content",
      aiExclude: ".chat-turn-container.model,[data-turn-role='Model']",
    },
    {
      name: "chatgpt",
      match: (host) => host === "chatgpt.com" || host === "chat.openai.com",
      promptSel: "[data-message-author-role='user'],li[data-message-role='user']",
      textSel: ".whitespace-pre-wrap",
      aiExclude: "[data-message-author-role='assistant'],li[data-message-role='assistant']",
    },
    {
      name: "claude",
      match: (host) => host === "claude.ai",
      promptSel: "[data-testid='user-message'],.font-user-message",
      textSel: "",
      aiExclude: "[data-testid='assistant-message'],.font-claude-message",
    },
    {
      name: "deepseek",
      match: (host) => host === "chat.deepseek.com",
      promptSel: ".ds-message",
      textSel: ".ds-collapsible-text",
      aiExclude: ".ds-assistant-message-main-content,.ds-markdown,.ds-think-content",
      filter: (node) =>
        !node.querySelector(".ds-assistant-message-main-content,.ds-markdown,.ds-think-content") &&
        !node.closest(".ds-assistant-message-main-content,.ds-think-content"),
    },
    {
      name: "grok",
      match: (host) => host === "grok.com",
      promptSel: "[data-user-message-bubble],[class*='items-end'] .message-bubble",
      textSel: "",
      aiExclude: "[data-markdown-text-style='assistant-message'],.response-content-markdown",
    },
    {
      name: "x-grok",
      match: (host) => host === "x.com" || host === "www.x.com",
      routeCheck: () => window.location.pathname.startsWith("/i/grok"),
      promptSel: ".message-bubble",
      textSel: "",
      aiExclude: ".response-content-markdown",
      filter: (node) =>
        !node.querySelector(".response-content-markdown") &&
        !node.closest("[class*='items-start']") &&
        Boolean(node.closest("[class*='items-end']")),
    },
    {
      name: "perplexity",
      match: (host) => host === "www.perplexity.ai" || host === "perplexity.ai",
      promptSel: "div.group\\/title,[data-testid='query-text']",
      textSel: "",
      aiExclude: ".prose",
    },
    {
      name: "venice",
      match: (host) => host === "venice.ai",
      promptSel: "[data-testid='user-message']",
      textSel: "",
      aiExclude: "[data-testid='text-chat-message'],.assistant",
    },
    {
      name: "copilot",
      match: (host) => host === "copilot.microsoft.com",
      promptSel: "div[data-testid='send_message'],[data-content='user-message']",
      textSel: "",
      aiExclude: "[data-testid='ai-message'],[data-content='ai-message']",
    },
    {
      name: "mistral",
      match: (host) => host === "chat.mistral.ai",
      promptSel: "[data-message-author-role='user']",
      textSel: "",
      aiExclude: "[data-message-author-role='assistant']",
    },
    {
      name: "qwen",
      match: (host) => host === "chat.qwen.ai",
      promptSel: ".qwen-chat-message-user,.user-message-content",
      textSel: ".user-message-content",
      aiExclude:
        ".qwen-chat-message-assistant,.response-message-content,.qwen-chat-thinking-status-card-title-text",
    },
    {
      name: "kimi",
      match: (host) => host === "www.kimi.com" || host === "kimi.com",
      promptSel: ".segment-user,[data-role='user'],[class*='user-content']",
      textSel: "",
      aiExclude: ".segment-assistant,[data-role='assistant'],[class*='markdown']",
    },
    {
      name: "poe",
      match: (host) => host === "poe.com" || host === "www.poe.com",
      promptSel: "[class*='ChatMessage_rightSideMessageWrapper'],[class*='rightSideMessage']",
      textSel: "",
      aiExclude: "[class*='Markdown_markdownContainer'],[class*='leftSideMessage']",
    },
    {
      name: "huggingchat",
      match: (host) => host === "huggingface.co",
      routeCheck: () => window.location.pathname.startsWith("/chat"),
      promptSel: "[data-role='user'],[class*='self-end'] [class*='rounded']",
      textSel: "",
      aiExclude: "[data-role='assistant']",
    },
    {
      name: "lmarena",
      match: (host) => host === "lmarena.ai" || host === "www.lmarena.ai",
      promptSel: "[data-role='user'],.message.user",
      textSel: "",
      aiExclude: "[data-role='assistant'],.message.assistant",
    },
  ];

  const THEMES = {
    dark: {
      surface: "rgba(18, 20, 27, 0.88)",
      surfaceSolid: "rgba(14, 16, 22, 0.97)",
      border: "rgba(255, 255, 255, 0.12)",
      divider: "rgba(255, 255, 255, 0.09)",
      shadow: "0 12px 32px rgba(0, 0, 0, 0.42)",
      text: "#f1f5f9",
      muted: "#94a3b8",
      accent: "#60a5fa",
      accentSoft: "rgba(96, 165, 250, 0.18)",
      accentText: "#93c5fd",
      accentGlow: "0 0 10px rgba(96, 165, 250, 0.55)",
      tickIdle: "rgba(226, 232, 240, 0.28)",
      tickNear: "rgba(241, 245, 249, 0.62)",
      tickHover: "#f8fafc",
      btnBg: "rgba(255, 255, 255, 0.07)",
      btnHover: "rgba(255, 255, 255, 0.13)",
      primaryBg: "#f1f5f9",
      primaryText: "#0b0f17",
      inputBg: "rgba(8, 10, 15, 0.9)",
      rowActive: "rgba(96, 165, 250, 0.16)",
      rowHover: "rgba(255, 255, 255, 0.08)",
      live: "#34d399",
      liveSoft: "rgba(52, 211, 153, 0.16)",
      viewerBg: "#0d1017",
      viewerHeader: "#131722",
      gutterBg: "#10141e",
      gutterText: "#64748b",
      flashBorder: "rgba(96, 165, 250, 0.85)",
      flashBg: "rgba(96, 165, 250, 0.10)",
    },
    light: {
      surface: "rgba(255, 255, 255, 0.90)",
      surfaceSolid: "rgba(255, 255, 255, 0.98)",
      border: "rgba(15, 23, 42, 0.12)",
      divider: "rgba(15, 23, 42, 0.09)",
      shadow: "0 12px 30px rgba(15, 23, 42, 0.14)",
      text: "#0f172a",
      muted: "#64748b",
      accent: "#2563eb",
      accentSoft: "rgba(37, 99, 235, 0.12)",
      accentText: "#1d4ed8",
      accentGlow: "0 0 8px rgba(37, 99, 235, 0.36)",
      tickIdle: "rgba(15, 23, 42, 0.22)",
      tickNear: "rgba(15, 23, 42, 0.56)",
      tickHover: "#0f172a",
      btnBg: "rgba(15, 23, 42, 0.055)",
      btnHover: "rgba(15, 23, 42, 0.11)",
      primaryBg: "#0f172a",
      primaryText: "#f8fafc",
      inputBg: "rgba(241, 245, 249, 0.95)",
      rowActive: "rgba(37, 99, 235, 0.10)",
      rowHover: "rgba(15, 23, 42, 0.055)",
      live: "#059669",
      liveSoft: "rgba(5, 150, 105, 0.12)",
      viewerBg: "#f8fafc",
      viewerHeader: "#f1f5f9",
      gutterBg: "#edf2f7",
      gutterText: "#64748b",
      flashBorder: "rgba(37, 99, 235, 0.80)",
      flashBg: "rgba(37, 99, 235, 0.08)",
    },
  };

  const activeAdapter = SITE_ADAPTERS.find((item) => item.match(window.location.hostname.toLowerCase()));
  if (!activeAdapter) return;

  const isSupportedRoute = () =>
    typeof activeAdapter.routeCheck === "function" ? activeAdapter.routeCheck() : true;
  const prefersReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const clampVal = (value, minVal, maxVal) => Math.max(minVal, Math.min(maxVal, value));
  const isMobile = () => window.innerWidth <= 640;
  const compactHeightPx = () => (isMobile() ? CODE_HEIGHT_MOBILE : CODE_HEIGHT_DESKTOP);

  function loadSetting(key, fallback) {
    try {
      if (typeof GM_getValue === "function") return GM_getValue(STORAGE_PREFIX + key, fallback);
    } catch (err) {
      /* fallback */
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function saveSetting(key, value) {
    try {
      if (typeof GM_setValue === "function") {
        GM_setValue(STORAGE_PREFIX + key, value);
        return;
      }
    } catch (err) {
      /* fallback */
    }
    try {
      window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (err) {
      /* ignore */
    }
  }

  // Dock starts collapsed by default; Jump Rail stays hidden until toggled on from the dock.
  const userState = {
    side: loadSetting("side", "right") === "left" ? "left" : "right",
    collapsed: Boolean(loadSetting("collapsed", true)),
    enabled: Boolean(loadSetting("enabled", true)),
    compactCode: Boolean(loadSetting("compactCode", true)),
    viewerWrap: Boolean(loadSetting("viewerWrap", false)),
    viewerLineNums: Boolean(loadSetting("viewerLineNums", true)),
  };

  function setCss(node, rules) {
    if (!node || !rules) return node;
    if (node.exitAnimation && /display:\s*(flex|block)/.test(rules)) {
      node.exitAnimation.cancel();
      node.exitAnimation = null;
    }
    const items = rules.split(";");
    for (let i = 0; i < items.length; i += 1) {
      const entry = items[i].trim();
      if (!entry) continue;
      const colonIdx = entry.indexOf(":");
      if (colonIdx === -1) continue;
      const prop = entry.slice(0, colonIdx).trim();
      let value = entry.slice(colonIdx + 1).trim();
      let prio = "";
      if (value.endsWith("!important")) {
        value = value.slice(0, -10).trim();
        prio = "important";
      }
      node.style.setProperty(prop, value, prio);
    }
    return node;
  }

  function makeEl(tagName, rules, textValue) {
    const node = document.createElement(tagName);
    if (rules) setCss(node, rules);
    if (typeof textValue === "string") node.textContent = textValue;
    return node;
  }

  function addPressEffect(button, scale) {
    const release = () => button.style.setProperty("transform", "scale(1)");
    button.addEventListener("pointerdown", () => button.style.setProperty("transform", `scale(${scale})`));
    ["pointerup", "pointercancel", "pointerleave"].forEach((type) => button.addEventListener(type, release));
  }

  function setSvgPaths(svgNode, pathList) {
    while (svgNode.firstChild) svgNode.removeChild(svgNode.firstChild);
    for (let i = 0; i < pathList.length; i += 1) {
      const pathNode = document.createElementNS(SVG_NS, "path");
      pathNode.setAttribute("d", pathList[i]);
      svgNode.appendChild(pathNode);
    }
  }

  function makeIcon(pathList, sizePx, strokeWidth) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", String(sizePx || 14));
    svg.setAttribute("height", String(sizePx || 14));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", String(strokeWidth || 1.85));
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    setCss(svg, "display:block;flex-shrink:0;pointer-events:none");
    setSvgPaths(svg, pathList);
    return svg;
  }

  function playAnim(node, frames, options) {
    if (!node || prefersReducedMotion() || typeof node.animate !== "function") return null;
    try {
      return node.animate(frames, options.delay ? Object.assign({ fill: "backwards" }, options) : options);
    } catch (err) {
      return null;
    }
  }

  // Holds the last frame until the element is really hidden, so it can't flash back.
  function animateOut(node, frames, options, done) {
    if (node.exitAnimation) node.exitAnimation.cancel();
    const anim = playAnim(node, frames, Object.assign({ fill: "forwards" }, options));
    node.exitAnimation = anim;
    if (!anim) {
      done();
      return;
    }
    anim.onfinish = () => {
      node.exitAnimation = null;
      done();
      anim.cancel();
    };
  }

  function parseRgba(colorStr) {
    if (!colorStr) return null;
    const match = colorStr.match(
      /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i,
    );
    if (!match) return null;
    return {
      red: parseFloat(match[1]),
      green: parseFloat(match[2]),
      blue: parseFloat(match[3]),
      alpha: match[4] === undefined ? 1 : parseFloat(match[4]),
    };
  }

  const getLuminance = (rgb) => 0.2126 * rgb.red + 0.7152 * rgb.green + 0.0722 * rgb.blue;
  const rgbaStr = (rgb, alpha) =>
    `rgba(${Math.round(rgb.red)}, ${Math.round(rgb.green)}, ${Math.round(rgb.blue)}, ${alpha})`;
  const mixColor = (baseRgb, targetRgb, ratio) => ({
    red: baseRgb.red + (targetRgb.red - baseRgb.red) * ratio,
    green: baseRgb.green + (targetRgb.green - baseRgb.green) * ratio,
    blue: baseRgb.blue + (targetRgb.blue - baseRgb.blue) * ratio,
    alpha: 1,
  });

  function detectThemeName() {
    const probes = [document.body, document.documentElement, document.querySelector("main")];
    for (let i = 0; i < probes.length; i += 1) {
      const node = probes[i];
      if (!node) continue;
      const rgb = parseRgba(window.getComputedStyle(node).backgroundColor);
      if (rgb && rgb.alpha > 0.25) return getLuminance(rgb) < 130 ? "dark" : "light";
    }
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  // Runtime State
  let currentTheme = "dark";
  let lastUrl = window.location.href;
  let railOpen = false;
  let listOpen = false;
  let txtOpen = false;
  let isDockHovered = false;
  let isHandleHovered = false;
  let previewVisible = false;
  let scanTimer = 0;
  let streamTimer = 0;
  let activeRaf = 0;
  let flashRaf = 0;
  let resizeRaf = 0;
  let toastTimer = 0;
  let dockHideTimer = 0;
  let railHideTimer = 0;
  let listHideTimer = 0;
  let txtHideTimer = 0;
  let viewerHideTimer = 0;
  let handlePulseAnim = null;
  let observer = null;
  let scrollTargetRef = null;

  let promptEntries = [];
  let lastPromptSig = "";
  let activeIndex = -1;
  let hoveredIndex = -1;
  let isScrubbing = false;
  let scrubPointerId = null;
  let listFocusIdx = 0;
  let tickNodes = [];
  let filteredRows = [];
  let flashTarget = null;
  let flashStartMs = 0;

  const codeStateMap = new WeakMap();
  const codeStates = new Set();

  let viewerState = null;
  let viewerRenderedText = "";
  let viewerAutoFollow = true;
  let viewerPushedHistory = false;
  let ignorePopState = false;
  let viewerPulseAnim = null;
  let savedBodyOverflow = "";

  let preparedFile = null;
  let generatedTxtFilename = "";

  // Shadow DOM Refs
  let hostEl, shadowRoot, dockEl, handleBtn, handleIcon, handleDot;
  let railBtn, txtBtn, txtDot, codeBtn, collapseBtn;
  let railPanel, counterPill, prevPromptBtn, ticksBox, nextPromptBtn, searchToggleBtn;
  let previewCard, previewBadge, previewStatus, previewMeta, previewText;
  let listPopover, listTitle, listInput, listBody;
  let txtPanel, txtArea, txtNameInput, txtAttachBtn, txtDownloadBtn, txtClearBtn, txtDragChip, txtDragLabel, txtStatus;
  let toastEl, flashEl;
  let viewerEl, viewerHeader, viewerLangBadge, viewerLivePill, viewerLiveDot, viewerMeta;
  let viewerWrapBtn, viewerLinesBtn, viewerCopyBtn, viewerSaveBtn, viewerTxtBtn, viewerCloseBtn, viewerBody;

  const palette = () => THEMES[currentTheme] || THEMES.dark;
  const sideDir = () => (userState.side === "left" ? -1 : 1);

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    setCss(toastEl, "display:flex;opacity:1");
    playAnim(
      toastEl,
      [
        { opacity: 0, transform: "translate(-50%, -10px) scale(0.94)" },
        { opacity: 1, transform: "translate(-50%, 0) scale(1)" },
      ],
      { duration: 220, easing: EASE_SPRING },
    );
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      animateOut(
        toastEl,
        [
          { opacity: 1, transform: "translate(-50%, 0) scale(1)" },
          { opacity: 0, transform: "translate(-50%, -8px) scale(0.96)" },
        ],
        { duration: 180, easing: EASE_OUT },
        () => setCss(toastEl, "display:none;opacity:0"),
      );
    }, 1550);
  }

  function formatBytes(byteCount) {
    return byteCount < 1024 ? byteCount + " B" : (byteCount / 1024).toFixed(1) + " KB";
  }

  function randomToken(length) {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    let token = "";
    for (let i = 0; i < length; i += 1) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  }

  function triggerDownload(content, fileName, mimeType) {
    const blobUrl = URL.createObjectURL(
      new Blob([content], { type: mimeType || "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  }

  function legacyCopy(textValue) {
    const helper = makeEl("textarea", STYLES.helper);
    helper.value = textValue;
    document.body.appendChild(helper);
    helper.select();
    try {
      document.execCommand("copy");
    } catch (err) {
      /* ignore */
    }
    helper.remove();
  }

  function writeClipboard(textValue) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(textValue).catch(() => legacyCopy(textValue));
    }
    legacyCopy(textValue);
    return Promise.resolve();
  }

  // -------------------- Prompt Extraction --------------------

  function isHiddenNode(node) {
    if (node.hasAttribute("hidden") || node.getAttribute("aria-hidden") === "true") return true;
    const cls = typeof node.className === "string" ? node.className : "";
    return cls.includes("sr-only") || cls.includes("cdk-visually-hidden") || cls.includes("visually-hidden");
  }

  function shouldSkipButton(btn) {
    const cls = typeof btn.className === "string" ? btn.className : "";
    if (cls.includes("ds-toggle-button")) return true;
    if (ACTION_TESTID_RE.test(btn.getAttribute("data-testid") || "")) return true;
    const aria = (btn.getAttribute("aria-label") || "").trim();
    if (aria && ACTION_LABEL_RE.test(aria)) return true;
    const text = (btn.textContent || "").trim();
    return (
      (btn.querySelector("svg") && text.length <= 20) || (text.length <= 16 && ACTION_LABEL_RE.test(text))
    );
  }

  function collectCleanText(rootNode, maxChars) {
    const chunks = [];
    let len = 0;
    function walk(node) {
      if (len >= maxChars) return;
      if (node.nodeType === Node.TEXT_NODE) {
        const val = node.nodeValue || "";
        if (val) {
          chunks.push(val);
          len += val.length;
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.hasAttribute(CODE_BAR_ATTR) || SKIPPED_TAGS.has(node.tagName) || isHiddenNode(node)) return;
      if (activeAdapter.aiExclude && node.matches(activeAdapter.aiExclude)) return;
      if (node.tagName === "BUTTON" && shouldSkipButton(node)) return;
      const isBlock = BLOCK_TAGS.has(node.tagName);
      if (isBlock && chunks.length > 0) {
        chunks.push(" ");
        len += 1;
      }
      for (let i = 0; i < node.childNodes.length && len < maxChars; i += 1) walk(node.childNodes[i]);
      if (isBlock && chunks.length > 0) {
        chunks.push(" ");
        len += 1;
      }
    }
    walk(rootNode);
    return chunks.join("").replace(/\s+/g, " ").trim();
  }

  function extractPromptText(element) {
    let raw = "";
    if (activeAdapter.textSel) {
      const preferred = element.querySelectorAll(activeAdapter.textSel);
      if (preferred.length > 0) {
        const parts = [];
        let total = 0;
        for (let i = 0; i < preferred.length && total < MAX_SEARCH_CHARS; i += 1) {
          const item = preferred[i];
          if (item.parentElement && item.parentElement.closest(activeAdapter.textSel)) continue;
          const chunk = collectCleanText(item, MAX_SEARCH_CHARS - total);
          if (chunk) {
            parts.push(chunk);
            total += chunk.length + 1;
          }
        }
        raw = parts.join(" ").replace(/\s+/g, " ").trim();
      }
    }
    return raw || collectCleanText(element, MAX_SEARCH_CHARS);
  }

  function findPromptEntries() {
    let found = [];
    try {
      found = Array.from(document.querySelectorAll(activeAdapter.promptSel));
    } catch (err) {
      return [];
    }
    const candidates = found.filter((node) => {
      if (!(node instanceof HTMLElement) || !node.isConnected) return false;
      if (node.closest("#" + HOST_ID)) return false;
      if (activeAdapter.aiExclude && node.closest(activeAdapter.aiExclude)) return false;
      if (typeof activeAdapter.filter === "function" && !activeAdapter.filter(node)) return false;
      const rect = node.getBoundingClientRect();
      return rect.width > 0 || rect.height > 0;
    });

    const outermost = candidates.filter(
      (node, i) => !candidates.some((other, otherIdx) => otherIdx !== i && other.contains(node)),
    );

    return outermost.map((element, index) => {
      const fullText = extractPromptText(element);
      const hasMedia = Boolean(
        element.querySelector("img,video,[data-testid*='attachment'],[data-testid*='file']"),
      );
      const sourceText = fullText || (hasMedia ? "Attachment prompt" : "Attachment or non-text prompt");
      const preview =
        sourceText.length > MAX_PREVIEW_CHARS
          ? sourceText.slice(0, MAX_PREVIEW_CHARS).trimEnd() + "..."
          : sourceText;
      return {
        index,
        element,
        preview,
        searchText: (fullText || preview).toLowerCase(),
        isEmpty: !fullText,
        charLength: fullText.length,
        wordCount: fullText ? fullText.split(/\s+/).length : 0,
      };
    });
  }

  function findScrollContainer(refNode) {
    let walker = refNode ? refNode.parentElement : null;
    while (walker && walker !== document.body && walker !== document.documentElement) {
      const overflowY = window.getComputedStyle(walker).overflowY;
      if (
        (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
        walker.scrollHeight > walker.clientHeight + 8
      ) {
        return walker;
      }
      walker = walker.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function getScrollBounds(target) {
    const isRoot =
      !target ||
      target === document.documentElement ||
      target === document.body ||
      target === document.scrollingElement;
    if (isRoot) return { top: 0, height: window.innerHeight, isRoot: true };
    const rect = target.getBoundingClientRect();
    return { top: rect.top, height: Math.max(100, rect.height), isRoot: false };
  }

  function bindScrollTarget(refNode) {
    const container = findScrollContainer(refNode);
    const listenerTarget =
      container === document.documentElement ||
      container === document.body ||
      container === document.scrollingElement
        ? window
        : container;
    if (scrollTargetRef === listenerTarget) return container;
    if (scrollTargetRef) scrollTargetRef.removeEventListener("scroll", scheduleActiveUpdate);
    listenerTarget.addEventListener("scroll", scheduleActiveUpdate, { passive: true });
    scrollTargetRef = listenerTarget;
    return container;
  }

  // -------------------- Integrated Compact Code Blocks --------------------

  const countLines = (rawText) => {
    if (!rawText) return 0;
    const trimmed = rawText.endsWith("\n") ? rawText.slice(0, -1) : rawText;
    return trimmed ? trimmed.split("\n").length : 0;
  };

  function cleanLang(raw) {
    const val = (raw || "")
      .trim()
      .toLowerCase()
      .replace(/^language-/, "");
    if (!val || val.length > 20 || IGNORE_LANG.has(val) || !/^[a-z0-9_+#.-]+$/i.test(val)) return "";
    return val;
  }

  function detectLang(preEl, codeEl, cardRoot) {
    for (const node of [codeEl, preEl]) {
      if (node && typeof node.className === "string") {
        const hit = node.className.match(/(?:language|lang)-([a-z0-9_+#-]+)/i);
        if (hit && cleanLang(hit[1])) return cleanLang(hit[1]);
      }
    }
    const root = cardRoot || preEl.parentElement;
    if (root) {
      for (const sel of [
        ".md-code-block-infostring",
        ".code-block-decoration > span",
        "[class*='infostring']",
        "[data-testid*='lang']",
        "[class*='banner'] span",
      ]) {
        const match = root.querySelector(sel);
        if (match && !match.closest("[" + CODE_BAR_ATTR + "]") && cleanLang(match.textContent))
          return cleanLang(match.textContent);
      }
      const head = preEl.querySelector("div:first-child span, div:first-child > div:first-child");
      if (
        head &&
        !codeEl.contains(head) &&
        !head.closest("[" + CODE_BAR_ATTR + "]") &&
        cleanLang(head.textContent)
      ) {
        return cleanLang(head.textContent);
      }
    }
    return "code";
  }

  function resolveCodeStructure(preEl) {
    const codeEl = preEl.querySelector("code") || preEl;
    let scrollEl = preEl;
    if (codeEl !== preEl) {
      let climber = codeEl.parentElement;
      while (climber && climber !== preEl) {
        if (climber.tagName === "DIV") {
          const style = window.getComputedStyle(climber);
          const hasScroll =
            style.overflowY === "auto" ||
            style.overflowY === "scroll" ||
            style.overflowX === "auto" ||
            style.overflowX === "scroll" ||
            String(climber.className).includes("overflow-");
          if (hasScroll && climber.parentElement && climber.parentElement.children.length > 1) {
            scrollEl = climber;
            break;
          }
        }
        climber = climber.parentElement;
      }
    }
    if (scrollEl === preEl && preEl.parentElement) {
      const parentCls =
        typeof preEl.parentElement.className === "string" ? preEl.parentElement.className : "";
      if (
        preEl.parentElement.tagName === "DIV" &&
        preEl.parentElement.children.length === 1 &&
        (parentCls.includes("formatted-code-block-internal-container") ||
          parentCls.includes("code-container"))
      ) {
        scrollEl = preEl.parentElement;
      }
    }
    const cardRoot =
      preEl.closest(".md-code-block,.code-block,code-block") ||
      (scrollEl !== preEl && scrollEl.parentElement ? scrollEl.parentElement : preEl.parentElement);
    return { preEl, codeEl, scrollEl, cardRoot };
  }

  function sampleCodeSurface(state) {
    const chain = [
      state.scrollEl,
      state.preEl,
      state.cardRoot,
      state.cardRoot && state.cardRoot.parentElement,
      document.body,
    ];
    let bgRgb = null;
    for (let i = 0; i < chain.length; i += 1) {
      const node = chain[i];
      if (!node) continue;
      const parsed = parseRgba(window.getComputedStyle(node).backgroundColor);
      if (parsed && parsed.alpha > 0.25) {
        bgRgb = parsed;
        break;
      }
    }
    const isDark = bgRgb ? getLuminance(bgRgb) < 135 : currentTheme === "dark";
    if (!bgRgb)
      bgRgb = isDark
        ? { red: 20, green: 23, blue: 31, alpha: 1 }
        : { red: 244, green: 246, blue: 249, alpha: 1 };

    const tintTarget = isDark ? { red: 255, green: 255, blue: 255 } : { red: 15, green: 23, blue: 42 };
    const barRgb = mixColor(bgRgb, tintTarget, isDark ? 0.045 : 0.035);
    const refNode = state.barMount === "card-end" && state.cardRoot ? state.cardRoot : state.scrollEl;
    const refStyle = refNode ? window.getComputedStyle(refNode) : null;
    const radiusLeft =
      refStyle && parseFloat(refStyle.borderBottomLeftRadius) > 0 ? refStyle.borderBottomLeftRadius : "10px";
    const radiusRight =
      refStyle && parseFloat(refStyle.borderBottomRightRadius) > 0
        ? refStyle.borderBottomRightRadius
        : "10px";
    const hostBorder =
      refStyle && parseFloat(refStyle.borderBottomWidth) > 0 ? refStyle.borderBottomColor : "";

    return {
      isDark,
      bgRgb,
      barBg: rgbaStr(barRgb, 0.96),
      fadeGrad: `linear-gradient(to bottom, ${rgbaStr(bgRgb, 0)} 0%, ${rgbaStr(bgRgb, 0.86)} 68%, ${rgbaStr(bgRgb, 1)} 100%)`,
      divider: hostBorder || (isDark ? "rgba(255, 255, 255, 0.085)" : "rgba(15, 23, 42, 0.09)"),
      text: isDark ? "#e2e8f0" : "#1e293b",
      muted: isDark ? "#94a3b8" : "#64748b",
      ghostHover: isDark ? "rgba(255, 255, 255, 0.09)" : "rgba(15, 23, 42, 0.07)",
      accent: isDark ? "#60a5fa" : "#2563eb",
      accentSoft: isDark ? "rgba(96, 165, 250, 0.14)" : "rgba(37, 99, 235, 0.10)",
      accentHover: isDark ? "rgba(96, 165, 250, 0.24)" : "rgba(37, 99, 235, 0.17)",
      live: isDark ? "#34d399" : "#059669",
      radiusLeft,
      radiusRight,
      matchBorder: state.barMount !== "card-end" && hostBorder ? `1px solid ${hostBorder}` : "none",
    };
  }

  function saveInlineStyles(node) {
    const props = [
      "max-height",
      "overflow-y",
      "overflow-x",
      "overscroll-behavior",
      "scroll-behavior",
      "border-bottom-left-radius",
      "border-bottom-right-radius",
      "transition",
    ];
    const map = {};
    for (let i = 0; i < props.length; i += 1) {
      map[props[i]] = [node.style.getPropertyValue(props[i]), node.style.getPropertyPriority(props[i])];
    }
    return map;
  }

  function restoreInlineStyles(node, saved) {
    if (!node || !saved) return;
    Object.keys(saved).forEach((prop) => {
      const pair = saved[prop];
      if (pair[0]) node.style.setProperty(prop, pair[0], pair[1]);
      else node.style.removeProperty(prop);
    });
    node.removeAttribute(CODE_CLAMP_ATTR);
  }

  function applyFadeMaskState(state) {
    if (!state.fadeMask) return;
    const target = state.scrollEl;
    const atBottom = target.scrollHeight - target.scrollTop - target.clientHeight <= 6;
    const show = state.isClamped && !state.userExpanded && !atBottom;
    state.fadeMask.style.setProperty("opacity", show ? "1" : "0");
  }

  function applyClampInstant(state) {
    const target = state.scrollEl;
    if (!state.savedStyles) state.savedStyles = saveInlineStyles(target);
    target.style.removeProperty("transition");
    target.style.setProperty("max-height", compactHeightPx() + "px", "important");
    target.style.setProperty("overflow-y", "auto", "important");
    target.style.setProperty("overflow-x", "auto", "important");
    target.style.setProperty("overscroll-behavior", "contain");
    target.style.setProperty("scroll-behavior", "auto");
    target.style.setProperty("border-bottom-left-radius", "0px", "important");
    target.style.setProperty("border-bottom-right-radius", "0px", "important");
    target.setAttribute(CODE_CLAMP_ATTR, "1");
    state.isClamped = true;
    applyFadeMaskState(state);
  }

  function releaseClampInstant(state) {
    window.clearTimeout(state.animTimer);
    const wasAnimating = state.isAnimating;
    state.isAnimating = false;
    if (state.isClamped || wasAnimating) {
      restoreInlineStyles(state.scrollEl, state.savedStyles);
      state.isClamped = false;
    }
    applyFadeMaskState(state);
  }

  function animateCodeExpand(state, expandToFull) {
    window.clearTimeout(state.animTimer);
    const target = state.scrollEl;
    if (prefersReducedMotion()) {
      if (expandToFull) releaseClampInstant(state);
      else applyClampInstant(state);
      updateCodeBar(state);
      return;
    }

    state.isAnimating = true;
    if (!state.savedStyles) state.savedStyles = saveInlineStyles(target);
    const compactPx = compactHeightPx();

    if (expandToFull) {
      const startH = Math.max(compactPx, Math.round(target.getBoundingClientRect().height));
      const endH = Math.max(startH, target.scrollHeight);
      target.style.setProperty("max-height", startH + "px", "important");
      target.style.setProperty("overflow-y", "hidden", "important");
      void target.offsetHeight;
      target.style.setProperty("transition", `max-height 270ms ${EASE_OUT}`);
      target.style.setProperty("max-height", endH + "px", "important");
      state.isClamped = false;
      applyFadeMaskState(state);
      state.animTimer = window.setTimeout(() => {
        restoreInlineStyles(target, state.savedStyles);
        target.style.setProperty("border-bottom-left-radius", "0px", "important");
        target.style.setProperty("border-bottom-right-radius", "0px", "important");
        state.isAnimating = false;
      }, 290);
    } else {
      const startH = Math.min(Math.round(target.getBoundingClientRect().height), target.scrollHeight);
      target.style.setProperty("max-height", startH + "px", "important");
      target.style.setProperty("overflow-y", "hidden", "important");
      target.style.setProperty("border-bottom-left-radius", "0px", "important");
      target.style.setProperty("border-bottom-right-radius", "0px", "important");
      void target.offsetHeight;
      target.style.setProperty("transition", `max-height 250ms ${EASE_OUT}`);
      target.style.setProperty("max-height", compactPx + "px", "important");
      state.isClamped = true;
      state.animTimer = window.setTimeout(() => {
        target.style.removeProperty("transition");
        target.style.setProperty("overflow-y", "auto", "important");
        target.style.setProperty("overflow-x", "auto", "important");
        target.style.setProperty("overscroll-behavior", "contain");
        target.style.setProperty("scroll-behavior", "auto");
        target.setAttribute(CODE_CLAMP_ATTR, "1");
        state.isAnimating = false;
        applyFadeMaskState(state);
      }, 270);
    }
    updateCodeBar(state);
  }

  function makeCodeGhostBtn(paths, labelText, onClick, isAccent) {
    const btn = makeEl(
      "button",
      STYLES.btn +
        (labelText ? "8px" : "6px") +
        ";border-radius:6px;border:none;background:transparent;font-family:inherit;font-size:11px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap;flex-shrink:0;-webkit-tap-highlight-color:transparent;transition:background-color 140ms ease,color 140ms ease,transform 110ms ease",
    );
    btn.type = "button";
    const svg = makeIcon(paths, 12.5, 1.9);
    btn.appendChild(svg);
    const label = labelText ? makeEl("span", null, labelText) : null;
    if (label) btn.appendChild(label);
    btn.dataset.accent = isAccent ? "1" : "0";
    btn.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      btn.style.setProperty("transform", "scale(0.92)");
    });
    const resetScale = () => btn.style.setProperty("transform", "scale(1)");
    btn.addEventListener("pointerup", resetScale);
    btn.addEventListener("pointercancel", resetScale);
    btn.addEventListener("pointerleave", resetScale);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return { btn, svg, label };
  }

  function styleCodeBar(state) {
    if (!state.barShell) return;
    const info = sampleCodeSurface(state);
    state.surface = info;
    setCss(
      state.barEl,
      `background-color:${info.barBg};border-top:1px solid ${info.divider};color:${info.text};border-bottom-left-radius:${info.radiusLeft};border-bottom-right-radius:${info.radiusRight};border-left:${info.matchBorder};border-right:${info.matchBorder};border-bottom:${info.matchBorder}`,
    );
    setCss(state.fadeMask, `background-image:${info.fadeGrad}`);
    setCss(state.langPill, `color:${info.text}`);
    setCss(state.metaSep, `color:${info.muted}`);
    setCss(state.metaText, `color:${info.muted}`);
    setCss(state.liveDot, `background-color:${info.live}`);

    const applyBtnPalette = (ctrl, accent) => {
      const baseBg = accent ? info.accentSoft : "transparent";
      const hoverBg = accent ? info.accentHover : info.ghostHover;
      const fg = accent ? info.accent : info.muted;
      setCss(ctrl.btn, `background-color:${baseBg};color:${fg}`);
      ctrl.btn.onmouseenter = () =>
        setCss(ctrl.btn, `background-color:${hoverBg};color:${accent ? info.accent : info.text}`);
      ctrl.btn.onmouseleave = () => setCss(ctrl.btn, `background-color:${baseBg};color:${fg}`);
    };
    applyBtnPalette(state.copyCtrl, false);
    applyBtnPalette(state.expandCtrl, false);
    applyBtnPalette(state.fullCtrl, true);
  }

  function mountCodeBar(state, shell) {
    const canStack = (node) => {
      if (!node || node === document.body || node === document.documentElement) return false;
      const style = window.getComputedStyle(node);
      return style.display === "flex" || style.display === "inline-flex"
        ? style.flexDirection.startsWith("column")
        : style.display === "block" || style.display === "flow-root";
    };
    if (state.cardRoot && canStack(state.cardRoot)) {
      state.cardRoot.appendChild(shell);
      state.barMount = "card-end";
    } else if (state.scrollEl.parentElement && canStack(state.scrollEl.parentElement)) {
      state.scrollEl.parentElement.insertBefore(shell, state.scrollEl.nextSibling);
      state.barMount = "after-scroll";
    } else if (state.cardRoot && state.cardRoot.parentElement) {
      state.cardRoot.parentElement.insertBefore(shell, state.cardRoot.nextSibling);
      state.barMount = "after-card";
    }
  }

  function ensureCodeBar(state) {
    if (state.barShell && state.barShell.isConnected) return;

    const shell = makeEl("div", STYLES.shell);
    shell.setAttribute(CODE_BAR_ATTR, "1");

    const fadeMask = makeEl("div", STYLES.fadeMask);
    const bar = makeEl("div", STYLES.bar);

    const leftMeta = makeEl("div", STYLES.leftMeta);
    leftMeta.title = "Open fullscreen code viewer";
    leftMeta.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openViewer(state);
    });

    const liveDot = makeEl("span", STYLES.liveDot);
    const langPill = makeEl("span", STYLES.langPill);
    const metaSep = makeEl("span", STYLES.metaSep, "·");
    const metaText = makeEl("span", STYLES.metaText);
    leftMeta.append(liveDot, langPill, metaSep, metaText);

    const rightBtns = makeEl("div", STYLES.rightBtns);

    const copyCtrl = makeCodeGhostBtn(
      ICONS.copy,
      "",
      () => {
        writeClipboard(state.codeEl.textContent || "").then(() => {
          setSvgPaths(copyCtrl.svg, ICONS.check);
          copyCtrl.btn.style.setProperty("color", (state.surface && state.surface.live) || palette().live);
          playAnim(
            copyCtrl.svg,
            [{ transform: "scale(0.65)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }],
            { duration: 220, easing: EASE_SPRING },
          );
          window.clearTimeout(state.copyResetTimer);
          state.copyResetTimer = window.setTimeout(() => {
            setSvgPaths(copyCtrl.svg, ICONS.copy);
            copyCtrl.btn.style.setProperty(
              "color",
              (state.surface && state.surface.muted) || palette().muted,
            );
          }, 1400);
        });
      },
      false,
    );
    copyCtrl.btn.title = "Copy code";
    copyCtrl.btn.setAttribute("aria-label", "Copy code");

    const expandCtrl = makeCodeGhostBtn(
      ICONS.chevDown,
      "Expand",
      () => {
        state.userExpanded = !state.userExpanded;
        animateCodeExpand(state, state.userExpanded);
      },
      false,
    );
    expandCtrl.svg.style.setProperty("transition", `transform 240ms ${EASE_OUT}`);

    const fullCtrl = makeCodeGhostBtn(ICONS.full, "Full", () => openViewer(state), true);
    fullCtrl.btn.title = "Open fullscreen code viewer";

    rightBtns.append(copyCtrl.btn, expandCtrl.btn, fullCtrl.btn);
    bar.append(leftMeta, rightBtns);
    shell.append(fadeMask, bar);

    state.barShell = shell;
    state.fadeMask = fadeMask;
    state.barEl = bar;
    state.liveDot = liveDot;
    state.langPill = langPill;
    state.metaSep = metaSep;
    state.metaText = metaText;
    state.copyCtrl = copyCtrl;
    state.expandCtrl = expandCtrl;
    state.fullCtrl = fullCtrl;

    mountCodeBar(state, shell);
    styleCodeBar(state);
    playAnim(
      shell,
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 220, easing: EASE_OUT },
    );
  }

  function syncPulseAnim(dotNode, shouldRun, existingAnim) {
    if (shouldRun && !prefersReducedMotion() && typeof dotNode.animate === "function") {
      if (existingAnim && existingAnim.playState === "running") return existingAnim;
      return dotNode.animate(
        [
          { opacity: 1, transform: "scale(1)" },
          { opacity: 0.35, transform: "scale(0.82)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: 1100, iterations: Infinity, easing: "ease-in-out" },
      );
    }
    if (existingAnim) existingAnim.cancel();
    return null;
  }

  function updateCodeBar(state) {
    if (!state.barShell) return;
    const lineWord = state.lineCount === 1 ? "line" : "lines";
    state.langPill.textContent = state.lang;
    state.metaText.textContent = (state.isStreaming ? "Live · " : "") + state.lineCount + " " + lineWord;
    state.liveDot.style.setProperty("display", state.isStreaming ? "inline-block" : "none");
    state.pulseAnim = syncPulseAnim(state.liveDot, state.isStreaming, state.pulseAnim);
    state.expandCtrl.label.textContent = state.userExpanded ? "Collapse" : "Expand";
    state.expandCtrl.svg.style.setProperty(
      "transform",
      state.userExpanded ? "rotate(180deg)" : "rotate(0deg)",
    );
    applyFadeMaskState(state);
  }

  function cleanupCodeState(state) {
    releaseClampInstant(state);
    window.clearTimeout(state.copyResetTimer);
    if (state.pulseAnim) {
      state.pulseAnim.cancel();
      state.pulseAnim = null;
    }
    if (state.onScroll && state.scrollEl) {
      state.scrollEl.removeEventListener("scroll", state.onScroll);
      state.onScroll = null;
    }
    if (state.barShell && state.barShell.parentNode) state.barShell.remove();
    state.barShell = null;
    codeStates.delete(state);
    codeStateMap.delete(state.preEl);
  }

  function processCodeState(state, nowMs) {
    if (!state.preEl.isConnected || !state.codeEl.isConnected) {
      cleanupCodeState(state);
      return false;
    }
    const rawText = state.codeEl.textContent || "";
    if (!state.initialized) {
      state.initialized = true;
      state.lastText = rawText;
      state.lastLen = rawText.length;
      state.lineCount = countLines(rawText);
    } else if (rawText.length !== state.lastLen || rawText !== state.lastText) {
      state.lastText = rawText;
      state.lastLen = rawText.length;
      state.lastChangeMs = nowMs;
      state.isStreaming = true;
      state.lineCount = countLines(rawText);
    } else if (state.isStreaming && nowMs - state.lastChangeMs >= STREAM_IDLE_MS) {
      state.isStreaming = false;
    }

    if (state.lang === "code") {
      const detected = detectLang(state.preEl, state.codeEl, state.cardRoot);
      if (detected !== "code") state.lang = detected;
    }

    const active =
      userState.enabled && userState.compactCode && isSupportedRoute() && state.lineCount >= CODE_MIN_LINES;
    if (active) {
      ensureCodeBar(state);
      state.barShell.style.setProperty("display", "block");
      if (!state.isAnimating) {
        if (!state.userExpanded) {
          applyClampInstant(state);
          if (state.isStreaming && state.autoScroll) {
            state.scrollEl.scrollTop = state.scrollEl.scrollHeight;
          }
        } else {
          releaseClampInstant(state);
          state.scrollEl.style.setProperty("border-bottom-left-radius", "0px", "important");
          state.scrollEl.style.setProperty("border-bottom-right-radius", "0px", "important");
        }
      }
      updateCodeBar(state);
    } else {
      releaseClampInstant(state);
      if (state.pulseAnim) {
        state.pulseAnim.cancel();
        state.pulseAnim = null;
      }
      if (state.barShell) state.barShell.style.setProperty("display", "none");
    }

    if (viewerState === state) renderViewer(false);
    return state.isStreaming;
  }

  function runStreamPoll() {
    streamTimer = 0;
    const nowMs = performance.now();
    let keepGoing = Boolean(viewerState);
    codeStates.forEach((state) => {
      if (processCodeState(state, nowMs)) keepGoing = true;
    });
    if (keepGoing) streamTimer = window.setTimeout(runStreamPoll, STREAM_POLL_MS);
  }

  function kickStreamPoll() {
    if (!streamTimer) streamTimer = window.setTimeout(runStreamPoll, STREAM_POLL_MS);
  }

  function scanCodeBlocks() {
    const nowMs = performance.now();
    let anyLive = false;
    codeStates.forEach((state) => {
      if (!state.preEl.isConnected || !state.codeEl.isConnected) cleanupCodeState(state);
    });
    const pres = document.querySelectorAll("pre");
    for (let i = 0; i < pres.length; i += 1) {
      const preEl = pres[i];
      if (
        !(preEl instanceof HTMLElement) ||
        preEl.closest("#" + HOST_ID) ||
        preEl.isContentEditable ||
        preEl.closest("[contenteditable='true']") ||
        preEl.closest(THINKING_EXCLUDE)
      )
        continue;
      if (preEl.parentElement && preEl.parentElement.closest("pre")) continue;
      const rect = preEl.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;

      let state = codeStateMap.get(preEl);
      if (!state) {
        const struct = resolveCodeStructure(preEl);
        state = {
          preEl: struct.preEl,
          codeEl: struct.codeEl,
          scrollEl: struct.scrollEl,
          cardRoot: struct.cardRoot,
          lang: detectLang(struct.preEl, struct.codeEl, struct.cardRoot),
          savedStyles: null,
          isClamped: false,
          isAnimating: false,
          animTimer: 0,
          copyResetTimer: 0,
          barMount: "",
          barShell: null,
          fadeMask: null,
          barEl: null,
          liveDot: null,
          pulseAnim: null,
          langPill: null,
          metaSep: null,
          metaText: null,
          copyCtrl: null,
          expandCtrl: null,
          fullCtrl: null,
          initialized: false,
          lastText: "",
          lastLen: 0,
          lastChangeMs: 0,
          lineCount: 0,
          isStreaming: false,
          userExpanded: false,
          autoScroll: true,
          onScroll: null,
          surface: null,
        };
        state.onScroll = () => {
          const dist = state.scrollEl.scrollHeight - state.scrollEl.scrollTop - state.scrollEl.clientHeight;
          state.autoScroll = dist <= 28;
          applyFadeMaskState(state);
        };
        state.scrollEl.addEventListener("scroll", state.onScroll, { passive: true });
        codeStateMap.set(preEl, state);
        codeStates.add(state);
      }
      if (processCodeState(state, nowMs)) anyLive = true;
    }
    if (anyLive || viewerState) kickStreamPoll();
  }

  function applyCompactModeAll() {
    const nowMs = performance.now();
    codeStates.forEach((state) => {
      processCodeState(state, nowMs);
      if (state.barShell) styleCodeBar(state);
    });
    updateDockButtonStates();
  }

  // -------------------- Fullscreen Code Viewer --------------------

  function buildCodeFilename(lang) {
    const ext = LANG_EXT[lang] || ".txt";
    const base = lang === "code" ? "snippet" : lang.replace(/[^a-z0-9_-]/gi, "");
    return base + "-" + randomToken(6) + ext;
  }

  function makeViewerBtn(paths, labelText, onClick) {
    const btn = makeEl("button", STYLES.btnAlt);
    btn.type = "button";
    const svg = makeIcon(paths, 14, 1.85);
    const label = makeEl("span", null, labelText);
    btn.append(svg, label);
    addPressEffect(btn, 0.94);
    btn.addEventListener("click", onClick);
    return { btn, svg, label };
  }

  function applyViewerTheme() {
    if (!viewerEl) return;
    const pal = palette();
    setCss(viewerEl, `background-color:${pal.viewerBg};color:${pal.text}`);
    setCss(viewerHeader, `background-color:${pal.viewerHeader};border-bottom:1px solid ${pal.divider}`);
    setCss(viewerLangBadge, `background-color:${pal.accentSoft};color:${pal.accentText}`);
    setCss(viewerLivePill, `background-color:${pal.liveSoft};color:${pal.live}`);
    setCss(viewerLiveDot, `background-color:${pal.live}`);
    setCss(viewerMeta, `color:${pal.muted}`);

    const setToggle = (ctrl, active) => {
      setCss(
        ctrl.btn,
        `background-color:${active ? pal.accentSoft : pal.btnBg};color:${active ? pal.accentText : pal.text};border:1px solid ${active ? pal.accent : pal.divider}`,
      );
    };
    setToggle(viewerWrapBtn, userState.viewerWrap);
    setToggle(viewerLinesBtn, userState.viewerLineNums);

    [viewerCopyBtn, viewerSaveBtn, viewerTxtBtn, viewerCloseBtn].forEach((ctrl) => {
      setCss(ctrl.btn, `background-color:${pal.btnBg};color:${pal.text};border:1px solid ${pal.divider}`);
    });
  }

  function renderViewer(forceRebuild) {
    if (!viewerEl || !viewerBody || !viewerState) return;
    const connected = viewerState.codeEl.isConnected;
    const raw = connected ? viewerState.codeEl.textContent || "" : viewerRenderedText;
    const isLive = connected && viewerState.isStreaming;

    viewerLivePill.style.setProperty("display", isLive ? "inline-flex" : "none");
    viewerPulseAnim = syncPulseAnim(viewerLiveDot, isLive, viewerPulseAnim);

    if (!forceRebuild && raw === viewerRenderedText) return;
    const distBottom = viewerBody.scrollHeight - viewerBody.scrollTop - viewerBody.clientHeight;
    const stickBottom = forceRebuild || (viewerAutoFollow && distBottom <= 56);

    const keepTop = viewerBody.scrollTop;
    const keepLeft = viewerBody.scrollLeft;
    viewerRenderedText = raw;
    const linesCount = countLines(raw);
    const pal = palette();
    viewerLangBadge.textContent = viewerState.lang;
    viewerMeta.textContent =
      linesCount +
      (linesCount === 1 ? " line" : " lines") +
      " · " +
      (isLive ? raw.length + " chars" : formatBytes(new Blob([raw]).size));

    while (viewerBody.firstChild) viewerBody.removeChild(viewerBody.firstChild);

    const fontStack = "ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Liberation Mono',monospace";
    const fontSize = isMobile() ? "12.5px" : "13px";
    const showGutter = userState.viewerLineNums && (!userState.viewerWrap || linesCount <= GUTTER_WRAP_LIMIT);

    if (!showGutter) {
      const pre = makeEl(
        "pre",
        `margin:0;padding:14px 16px;font-family:${fontStack};font-size:${fontSize};line-height:1.55;tab-size:2;color:${pal.text};white-space:${userState.viewerWrap ? "pre-wrap" : "pre"};overflow-wrap:${userState.viewerWrap ? "anywhere" : "normal"};word-break:${userState.viewerWrap ? "break-word" : "normal"}`,
      );
      const code = document.createElement("code");
      code.textContent = raw;
      pre.appendChild(code);
      viewerBody.appendChild(pre);
    } else if (!userState.viewerWrap) {
      const row = makeEl("div", STYLES.row);
      const digits = Math.max(2, String(linesCount).length);
      const nums = [];
      for (let num = 1; num <= linesCount; num += 1) nums.push(String(num));
      const gutter = makeEl(
        "pre",
        `margin:0;padding:14px 10px 14px 12px;min-width:${digits}ch;text-align:right;font-family:${fontStack};font-size:${fontSize};line-height:1.55;background-color:${pal.gutterBg};color:${pal.gutterText};border-right:1px solid ${pal.divider};user-select:none;position:sticky;left:0;z-index:1;box-sizing:content-box`,
        nums.join("\n"),
      );
      const pre = makeEl(
        "pre",
        `margin:0;padding:14px 18px 14px 14px;flex:1;font-family:${fontStack};font-size:${fontSize};line-height:1.55;white-space:pre;tab-size:2;color:${pal.text}`,
      );
      const code = document.createElement("code");
      code.textContent = raw;
      pre.appendChild(code);
      row.append(gutter, pre);
      viewerBody.appendChild(row);
    } else {
      const lines = (raw.endsWith("\n") ? raw.slice(0, -1) : raw).split("\n");
      const digits = Math.max(2, String(lines.length).length);
      const grid = makeEl(
        "div",
        `display:grid;grid-template-columns:calc(${digits}ch + 20px) minmax(0,1fr);font-family:${fontStack};font-size:${fontSize};line-height:1.55;padding:10px 0`,
      );
      const frag = document.createDocumentFragment();
      for (let i = 0; i < lines.length; i += 1) {
        frag.appendChild(
          makeEl(
            "div",
            `padding:0 10px 0 6px;text-align:right;color:${pal.gutterText};background-color:${pal.gutterBg};border-right:1px solid ${pal.divider};user-select:none;font-variant-numeric:tabular-nums`,
            String(i + 1),
          ),
        );
        frag.appendChild(
          makeEl(
            "div",
            `padding:0 14px 0 12px;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;min-height:1.55em;tab-size:2;color:${pal.text}`,
            lines[i],
          ),
        );
      }
      grid.appendChild(frag);
      viewerBody.appendChild(grid);
    }
    viewerBody.scrollTop = stickBottom && viewerAutoFollow ? viewerBody.scrollHeight : keepTop;
    viewerBody.scrollLeft = keepLeft;
  }

  function openViewer(state) {
    ensureUi();
    window.clearTimeout(viewerHideTimer);
    hidePreview(true);
    closeSubPanels(true);

    viewerState = state;
    viewerRenderedText = "";
    viewerAutoFollow = state.isStreaming;
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    if (window.CSS && typeof window.CSS.supports === "function" && window.CSS.supports("height", "100dvh")) {
      viewerEl.style.setProperty("height", "100dvh");
    }
    setCss(viewerEl, "display:flex;opacity:1");
    applyViewerTheme();
    viewerBody.scrollTop = 0;
    viewerBody.scrollLeft = 0;
    renderViewer(true);
    kickStreamPoll();

    playAnim(
      viewerEl,
      [
        { opacity: 0, transform: "scale(0.965) translateY(14px)" },
        { opacity: 1, transform: "scale(1) translateY(0)" },
      ],
      { duration: 240, easing: EASE_OUT },
    );
    try {
      window.history.pushState({ qolViewer: true }, "", window.location.href);
      viewerPushedHistory = true;
    } catch (err) {
      viewerPushedHistory = false;
    }
    window.setTimeout(() => {
      if (viewerCloseBtn) viewerCloseBtn.btn.focus();
    }, 25);
  }

  function closeViewer(fromPopState) {
    if (!viewerState && (!viewerEl || viewerEl.style.display === "none")) return;
    viewerState = null;
    viewerRenderedText = "";
    if (viewerPulseAnim) {
      viewerPulseAnim.cancel();
      viewerPulseAnim = null;
    }
    document.body.style.overflow = savedBodyOverflow;

    if (!fromPopState && viewerPushedHistory && window.history.state && window.history.state.qolViewer) {
      viewerPushedHistory = false;
      ignorePopState = true;
      try {
        window.history.back();
      } catch (err) {
        ignorePopState = false;
      }
    } else {
      viewerPushedHistory = false;
    }

    animateOut(
      viewerEl,
      [
        { opacity: 1, transform: "scale(1) translateY(0)" },
        { opacity: 0, transform: "scale(0.97) translateY(12px)" },
      ],
      { duration: 170, easing: EASE_OUT },
      () => {
        if (!viewerState) setCss(viewerEl, "display:none;opacity:0");
      },
    );
  }

  // -------------------- Paste to .TXT --------------------

  function getTxtFilename() {
    const custom = txtNameInput ? txtNameInput.value.trim() : "";
    if (custom) {
      const safe = custom
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
        .replace(/\s+/g, " ")
        .replace(/[. ]+$/g, "")
        .slice(0, 100);
      if (safe) return /\.txt$/i.test(safe) ? safe : safe + ".txt";
    }
    if (!generatedTxtFilename) generatedTxtFilename = "snippet-" + randomToken(8) + ".txt";
    return generatedTxtFilename;
  }

  function findBestFileInput() {
    const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
    if (!inputs.length) return null;
    const preferred = inputs.filter((inp) => {
      const accept = (inp.getAttribute("accept") || "").toLowerCase();
      return !accept || accept.includes("txt") || accept.includes("text") || accept.includes("*/*");
    });
    return preferred.length ? preferred[preferred.length - 1] : null;
  }

  function findDropTarget() {
    for (const sel of [
      "rich-textarea",
      'div[contenteditable="true"]',
      "textarea[placeholder]",
      "textarea",
      "form",
      "main",
    ]) {
      const match = document.querySelector(sel);
      if (match) return match;
    }
    return document.body;
  }

  function attachFileToAI(file) {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const fileInput = findBestFileInput();
    if (fileInput) {
      try {
        fileInput.files = transfer.files;
        fileInput.dispatchEvent(new Event("input", { bubbles: true }));
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
        return "Attached: " + file.name;
      } catch (err) {
        /* fallback */
      }
    }
    const target = findDropTarget();
    const fire = (event) => !target.dispatchEvent(event); // true when the site handled it
    const drag = (type) =>
      fire(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }));
    drag("dragenter");
    drag("dragover");
    let handled = drag("drop");
    if (!handled) {
      try {
        handled = fire(
          new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }),
        );
      } catch (err) {
        /* ignore */
      }
    }
    return handled ? "Sent to chat: " + file.name : "Couldn't attach. Download the file and add it by hand.";
  }

  function refreshDraftFile() {
    if (!txtArea || !txtDragChip || !txtDot) return;
    const raw = txtArea.value;
    const hasContent = Boolean(raw.trim());
    if (!hasContent) {
      preparedFile = null;
      generatedTxtFilename = "";
      txtDragChip.style.setProperty("display", "none");
      txtDot.style.setProperty("display", "none");
      handleDot.style.setProperty("display", "none");
      handlePulseAnim = syncPulseAnim(handleDot, false, handlePulseAnim);
      return;
    }
    const wasHidden = txtDragChip.style.display === "none";
    const fileName = getTxtFilename();
    preparedFile = new File([raw], fileName, { type: "text/plain", lastModified: Date.now() });
    txtDragLabel.textContent = "Drag to chat: " + fileName;
    txtDragChip.style.setProperty("display", "flex");
    txtDot.style.setProperty("display", "block");
    handleDot.style.setProperty("display", "block");
    handlePulseAnim = syncPulseAnim(handleDot, true, handlePulseAnim);
    if (wasHidden) {
      playAnim(
        txtDragChip,
        [
          { opacity: 0, transform: "translateY(-6px) scale(0.97)" },
          { opacity: 1, transform: "translateY(0) scale(1)" },
        ],
        { duration: 180, easing: EASE_SPRING },
      );
    }
  }

  // -------------------- Jump Rail Wheel & Prompt Preview --------------------

  function styleTick(i) {
    const node = tickNodes[i];
    const entry = promptEntries[i];
    if (!node || !entry) return;
    const pal = palette();
    const isActive = i === activeIndex;
    const dist = hoveredIndex >= 0 ? Math.abs(i - hoveredIndex) : 99;
    const baseWidth = Math.round(9 + clampVal(entry.charLength / 140, 0, 1) * 7);
    let width = baseWidth;
    let height = 2.5;
    let color = pal.tickIdle;
    let opacity = 0.88;
    let glow = "none";

    if (isActive) {
      width = Math.max(width, 19);
      height = 3.2;
      color = pal.accent;
      glow = pal.accentGlow;
      opacity = 1;
    }
    if (dist === 0) {
      width = 25;
      height = 3.8;
      color = isActive ? pal.accent : pal.tickHover;
      opacity = 1;
    } else if (dist === 1) {
      width = Math.max(width, 18);
      height = 3;
      color = isActive ? pal.accent : pal.tickNear;
      opacity = 0.96;
    } else if (dist === 2) {
      width = Math.max(width, 14);
      opacity = 0.92;
    }
    setCss(
      node.bar,
      `width:${width}px;height:${height}px;background-color:${color};box-shadow:${glow};opacity:${opacity}`,
    );
  }

  function styleAllTicks() {
    for (let i = 0; i < tickNodes.length; i += 1) styleTick(i);
  }

  function updateCounter() {
    if (!counterPill) return;
    counterPill.textContent = promptEntries.length
      ? (activeIndex >= 0 ? activeIndex + 1 : 1) + "/" + promptEntries.length
      : "0";
  }

  function ensureActiveTickVisible() {
    if (
      !ticksBox ||
      activeIndex < 0 ||
      !tickNodes[activeIndex] ||
      ticksBox.scrollHeight <= ticksBox.clientHeight + 2
    )
      return;
    const row = tickNodes[activeIndex].row;
    if (row.offsetTop < ticksBox.scrollTop + 10) ticksBox.scrollTop = Math.max(0, row.offsetTop - 10);
    else if (row.offsetTop + row.offsetHeight > ticksBox.scrollTop + ticksBox.clientHeight - 10)
      ticksBox.scrollTop = row.offsetTop + row.offsetHeight - ticksBox.clientHeight + 10;
  }

  function updateActivePrompt() {
    activeRaf = 0;
    if (!promptEntries.length) {
      activeIndex = -1;
      updateCounter();
      return;
    }
    const container = findScrollContainer(promptEntries[0].element);
    const bounds = getScrollBounds(container);
    const focalY = bounds.top + bounds.height * 0.28;
    let bestIdx = 0;
    let bestDist = Infinity;
    let lastPassed = -1;

    for (let i = 0; i < promptEntries.length; i += 1) {
      const node = promptEntries[i].element;
      if (!node.isConnected) continue;
      const top = node.getBoundingClientRect().top;
      if (top <= focalY) lastPassed = i;
      const dist = Math.abs(top - focalY);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const nextIdx = lastPassed >= 0 ? lastPassed : bestIdx;
    if (nextIdx !== activeIndex) {
      const oldIdx = activeIndex;
      activeIndex = nextIdx;
      if (oldIdx >= 0) styleTick(oldIdx);
      styleTick(activeIndex);
      updateCounter();
      ensureActiveTickVisible();
      if (listOpen) renderListRows(listInput.value);
    } else {
      updateCounter();
    }
  }

  function scheduleActiveUpdate() {
    if (!activeRaf) activeRaf = window.requestAnimationFrame(updateActivePrompt);
  }

  function rebuildTicks() {
    while (ticksBox.firstChild) ticksBox.removeChild(ticksBox.firstChild);
    tickNodes = [];
    const align = userState.side === "left" ? "flex-start" : "flex-end";
    const pad = userState.side === "left" ? "0 0 0 5px" : "0 5px 0 0";
    for (let i = 0; i < promptEntries.length; i += 1) {
      const row = makeEl(
        "div",
        `display:flex;align-items:center;justify-content:${align};width:100%;height:${TICK_ROW_HEIGHT}px;padding:${pad};box-sizing:border-box;cursor:pointer;flex-shrink:0;-webkit-tap-highlight-color:transparent`,
      );
      row.setAttribute("role", "button");
      row.setAttribute("aria-label", "Jump to prompt " + (i + 1));
      const bar = makeEl("div", STYLES.barAlt);
      row.appendChild(bar);
      ticksBox.appendChild(row);
      tickNodes.push({ row, bar });
    }
    styleAllTicks();
  }

  function animateTicksEntrance() {
    if (prefersReducedMotion()) return;
    const limit = Math.min(tickNodes.length, 24);
    for (let i = 0; i < limit; i += 1) {
      playAnim(
        tickNodes[i].bar,
        [
          { opacity: 0, transform: `translateX(${sideDir() * 6}px) scaleX(0.4)` },
          { opacity: 1, transform: "translateX(0) scaleX(1)" },
        ],
        { duration: 220, delay: i * 14, easing: EASE_OUT },
      );
    }
  }

  function showPreview(targetIdx) {
    if (!previewCard || !railOpen || targetIdx < 0 || targetIdx >= promptEntries.length) {
      hidePreview(false);
      return;
    }
    const prevHover = hoveredIndex;
    hoveredIndex = targetIdx;
    for (
      let i = Math.max(0, Math.min(prevHover < 0 ? targetIdx : prevHover, targetIdx) - 2);
      i <= Math.min(tickNodes.length - 1, Math.max(prevHover, targetIdx) + 2);
      i += 1
    ) {
      styleTick(i);
    }
    const entry = promptEntries[targetIdx];
    const tick = tickNodes[targetIdx];
    if (!entry || !tick) return;

    previewBadge.textContent = "#" + (targetIdx + 1);
    previewStatus.textContent = targetIdx === activeIndex ? "Current" : "";
    previewStatus.style.setProperty("display", targetIdx === activeIndex ? "inline" : "none");
    previewMeta.textContent = entry.isEmpty
      ? "Media"
      : entry.wordCount + (entry.wordCount === 1 ? " word" : " words");
    previewText.textContent = entry.preview;

    const firstShow = !previewVisible;
    previewVisible = true;
    previewCard.style.setProperty("display", "block");

    const rowRect = tick.row.getBoundingClientRect();
    const railRect = railPanel.getBoundingClientRect();
    const cardRect = previewCard.getBoundingClientRect();
    const cardW = Math.max(192, cardRect.width || 256);
    const cardH = Math.max(52, cardRect.height || 72);
    const leftPx = clampVal(
      userState.side === "left" ? railRect.right + 10 : railRect.left - cardW - 10,
      8,
      Math.max(8, window.innerWidth - cardW - 8),
    );
    const topPx = clampVal(
      rowRect.top + rowRect.height / 2 - cardH / 2,
      10,
      Math.max(10, window.innerHeight - cardH - 10),
    );

    if (firstShow) {
      previewCard.style.setProperty("transition", "opacity 130ms ease");
      previewCard.style.setProperty(
        "transform",
        `translate3d(${leftPx.toFixed(1)}px, ${topPx.toFixed(1)}px, 0) scale(0.96)`,
      );
      void previewCard.offsetHeight;
      previewCard.style.setProperty("transition", `transform 110ms ${EASE_OUT}, opacity 130ms ease`);
    }
    previewCard.style.setProperty(
      "transform",
      `translate3d(${leftPx.toFixed(1)}px, ${topPx.toFixed(1)}px, 0) scale(1)`,
    );
    previewCard.style.setProperty("opacity", "1");
  }

  function hidePreview(instant) {
    const oldHover = hoveredIndex;
    hoveredIndex = -1;
    if (oldHover >= 0) {
      for (let i = Math.max(0, oldHover - 2); i <= Math.min(tickNodes.length - 1, oldHover + 2); i += 1)
        styleTick(i);
    }
    previewVisible = false;
    if (!previewCard) return;
    previewCard.style.setProperty("opacity", "0");
    if (instant) previewCard.style.setProperty("display", "none");
    else
      window.setTimeout(() => {
        if (!previewVisible && previewCard) previewCard.style.setProperty("display", "none");
      }, 135);
  }

  function stepFlash(nowMs) {
    if (!flashTarget || !flashTarget.isConnected || !flashEl) {
      flashRaf = 0;
      if (flashEl) setCss(flashEl, "display:none;opacity:0");
      return;
    }
    const elapsed = nowMs - flashStartMs;
    if (elapsed >= FLASH_DURATION_MS) {
      flashRaf = 0;
      flashTarget = null;
      setCss(flashEl, "display:none;opacity:0");
      return;
    }
    const rect = flashTarget.getBoundingClientRect();
    const progress = elapsed / FLASH_DURATION_MS;
    const padX = 14 - 8 * clampVal(progress / 0.22, 0, 1);
    const padY = 10 - 6 * clampVal(progress / 0.22, 0, 1);
    const alpha = progress < 0.14 ? progress / 0.14 : Math.pow(1 - (progress - 0.14) / 0.86, 1.85);
    setCss(
      flashEl,
      `display:block;left:${Math.max(2, rect.left - padX)}px;top:${Math.max(2, rect.top - padY)}px;width:${Math.max(24, Math.min(window.innerWidth - 6, rect.width + padX * 2))}px;height:${Math.max(20, rect.height + padY * 2)}px;opacity:${clampVal(alpha, 0, 1).toFixed(3)}`,
    );
    flashRaf = window.requestAnimationFrame(stepFlash);
  }

  function jumpToPrompt(targetIdx) {
    if (targetIdx < 0 || targetIdx >= promptEntries.length) return;
    const entry = promptEntries[targetIdx];
    if (!entry || !entry.element.isConnected) {
      refreshAll(true);
      return;
    }
    const container = findScrollContainer(entry.element);
    const bounds = getScrollBounds(container);
    const elRect = entry.element.getBoundingClientRect();
    const offset = Math.min(92, Math.max(58, bounds.height * 0.11));
    if (bounds.isRoot) {
      window.scrollTo({ top: Math.max(0, window.scrollY + elRect.top - offset), behavior: "smooth" });
    } else {
      const targetTop = container.scrollTop + (elRect.top - bounds.top) - offset;
      container.scrollTo({
        top: clampVal(targetTop, 0, Math.max(0, container.scrollHeight - container.clientHeight)),
        behavior: "smooth",
      });
    }
    const prevIdx = activeIndex;
    activeIndex = targetIdx;
    if (prevIdx >= 0) styleTick(prevIdx);
    styleTick(activeIndex);
    updateCounter();
    ensureActiveTickVisible();
    if (tickNodes[targetIdx]) {
      playAnim(
        tickNodes[targetIdx].bar,
        [{ transform: "scaleX(1)" }, { transform: "scaleX(1.22)" }, { transform: "scaleX(1)" }],
        { duration: 220, easing: EASE_SPRING },
      );
    }
    flashTarget = entry.element;
    flashStartMs = performance.now();
    if (!flashRaf) flashRaf = window.requestAnimationFrame(stepFlash);
  }

  function resolveTickAt(clientY) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < tickNodes.length; i += 1) {
      const rect = tickNodes[i].row.getBoundingClientRect();
      const dist = Math.abs(clientY - (rect.top + rect.height / 2));
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return tickNodes.length ? best : -1;
  }

  // -------------------- Attached Panel Positioning & Motion --------------------

  function positionRailWing() {
    if (!railPanel || !dockEl) return;
    const dockRect = dockEl.getBoundingClientRect();
    const railW = 42;
    const leftPx = userState.side === "left" ? dockRect.right + 8 : dockRect.left - railW - 8;
    setCss(
      railPanel,
      `width:${railW}px;left:${clampVal(leftPx, 6, window.innerWidth - railW - 6)}px;top:50%`,
    );
  }

  function positionPopover(panel, anchorEl, prefW, prefH) {
    if (!panel || !anchorEl) return;
    const anchorRect = anchorEl.getBoundingClientRect();
    const gap = 9;
    const width = Math.min(prefW, Math.max(210, window.innerWidth - (isMobile() ? 98 : 66)));
    const rawLeft = userState.side === "left" ? anchorRect.right + gap : anchorRect.left - width - gap;
    const leftPx = clampVal(rawLeft, 8, Math.max(8, window.innerWidth - width - 8));
    const maxH = Math.min(prefH, Math.max(210, window.innerHeight - 36));
    const topPx = clampVal(
      window.innerHeight / 2 - maxH / 2,
      14,
      Math.max(14, window.innerHeight - maxH - 14),
    );
    setCss(panel, `width:${width}px;max-height:${maxH}px;left:${leftPx}px;top:${topPx}px`);
  }

  function slidePanelIn(panel, centeredY) {
    const startX = sideDir() * 14;
    const yPart = centeredY ? "translateY(-50%) " : "";
    playAnim(
      panel,
      [
        { opacity: 0, transform: `${yPart}translateX(${startX}px) scale(0.93)` },
        { opacity: 1, transform: `${yPart}translateX(0) scale(1)` },
      ],
      { duration: 240, easing: EASE_SPRING },
    );
  }

  function slidePanelOut(panel, centeredY, doneTimerSetter, stillOpenCheck) {
    const endX = sideDir() * 12;
    const yPart = centeredY ? "translateY(-50%) " : "";
    animateOut(
      panel,
      [
        { opacity: 1, transform: `${yPart}translateX(0) scale(1)` },
        { opacity: 0, transform: `${yPart}translateX(${endX}px) scale(0.94)` },
      ],
      { duration: 165, easing: EASE_OUT },
      () => {
        if (!stillOpenCheck()) setCss(panel, "display:none");
      },
    );
  }

  function renderListRows(query) {
    if (!listBody) return;
    const pal = palette();
    const filter = (query || "").trim().toLowerCase();
    while (listBody.firstChild) listBody.removeChild(listBody.firstChild);
    filteredRows = [];
    const matches = promptEntries.filter((entry) => !filter || entry.searchText.includes(filter));
    if (listFocusIdx >= matches.length) listFocusIdx = Math.max(0, matches.length - 1);

    if (!matches.length) {
      listBody.appendChild(
        makeEl(
          "div",
          `padding:20px 10px;text-align:center;font-size:12px;color:${pal.muted}`,
          "No matching prompts.",
        ),
      );
      return;
    }

    matches.forEach((entry, rowIdx) => {
      const isCur = entry.index === activeIndex;
      const isFoc = rowIdx === listFocusIdx;
      const btn = makeEl(
        "button",
        `display:flex;align-items:flex-start;gap:8px;width:100%;padding:8px 9px;text-align:left;border:none;border-radius:8px;cursor:pointer;font-family:inherit;box-sizing:border-box;background-color:${isFoc ? pal.rowHover : isCur ? pal.rowActive : "transparent"};color:${pal.text};-webkit-tap-highlight-color:transparent;transition:background-color 120ms ease`,
      );
      btn.type = "button";
      btn.appendChild(
        makeEl(
          "span",
          `flex-shrink:0;min-width:24px;padding-top:1px;font-size:11px;font-weight:650;font-variant-numeric:tabular-nums;color:${isCur ? pal.accent : pal.muted}`,
          "#" + (entry.index + 1),
        ),
      );
      btn.appendChild(
        makeEl(
          "span",
          "flex:1;font-size:12.5px;line-height:1.38;word-break:break-word;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden",
          entry.preview,
        ),
      );
      btn.addEventListener("mouseenter", () => {
        listFocusIdx = rowIdx;
        btn.style.setProperty("background-color", pal.rowHover);
      });
      btn.addEventListener("mouseleave", () => {
        btn.style.setProperty(
          "background-color",
          entry.index === activeIndex ? pal.rowActive : "transparent",
        );
      });
      btn.addEventListener("click", () => {
        setListOpen(false, false);
        jumpToPrompt(entry.index);
      });
      listBody.appendChild(btn);
      filteredRows.push({ btn, promptIdx: entry.index });
      if (!filter && rowIdx < 10) {
        playAnim(
          btn,
          [
            { opacity: 0, transform: `translateX(${sideDir() * 8}px)` },
            { opacity: 1, transform: "translateX(0)" },
          ],
          { duration: 180, delay: rowIdx * 16, easing: EASE_OUT },
        );
      }
    });
  }

  function setListOpen(nextOpen, instant) {
    window.clearTimeout(listHideTimer);
    if (nextOpen) {
      if (!promptEntries.length) {
        showToast("No prompts in this chat yet");
        return;
      }
      hidePreview(true);
      listOpen = true;
      listFocusIdx = activeIndex >= 0 ? activeIndex : 0;
      listTitle.textContent = `Your Prompts (${promptEntries.length})`;
      listInput.value = "";
      setCss(listPopover, "display:flex");
      positionPopover(listPopover, railOpen ? railPanel : dockEl, 300, 420);
      renderListRows("");
      if (!instant) slidePanelIn(listPopover, false);
      window.setTimeout(() => {
        if (listOpen && listInput) listInput.focus();
      }, 25);
    } else if (listOpen || listPopover.style.display !== "none") {
      listOpen = false;
      if (instant) setCss(listPopover, "display:none");
      else
        slidePanelOut(
          listPopover,
          false,
          (id) => {
            listHideTimer = id;
          },
          () => listOpen,
        );
    }
    updateDockButtonStates();
  }

  function setTxtOpen(nextOpen, instant) {
    window.clearTimeout(txtHideTimer);
    if (nextOpen) {
      if (railOpen) setRailOpen(false, true);
      hidePreview(true);
      txtOpen = true;
      setCss(txtPanel, "display:flex");
      positionPopover(txtPanel, dockEl, 322, 390);
      if (!instant) slidePanelIn(txtPanel, false);
      window.setTimeout(() => {
        if (txtOpen && txtArea) txtArea.focus();
      }, 25);
    } else if (txtOpen || txtPanel.style.display !== "none") {
      txtOpen = false;
      if (instant) setCss(txtPanel, "display:none");
      else
        slidePanelOut(
          txtPanel,
          false,
          (id) => {
            txtHideTimer = id;
          },
          () => txtOpen,
        );
    }
    updateDockButtonStates();
    updateDockOpacity();
  }

  function setRailOpen(nextOpen, instant) {
    window.clearTimeout(railHideTimer);
    if (nextOpen) {
      if (!promptEntries.length) {
        showToast("No prompts in this chat yet");
        return;
      }
      if (txtOpen) setTxtOpen(false, true);
      railOpen = true;
      setCss(railPanel, "display:flex");
      positionRailWing();
      updateCounter();
      ensureActiveTickVisible();
      if (!instant) {
        slidePanelIn(railPanel, true);
        animateTicksEntrance();
      }
      playAnim(
        railBtn.svg,
        [{ transform: "scale(0.86)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }],
        { duration: 220, easing: EASE_SPRING },
      );
    } else {
      hidePreview(true);
      if (listOpen) setListOpen(false, instant);
      if (railOpen || railPanel.style.display !== "none") {
        railOpen = false;
        if (instant) setCss(railPanel, "display:none");
        else
          slidePanelOut(
            railPanel,
            true,
            (id) => {
              railHideTimer = id;
            },
            () => railOpen,
          );
      }
    }
    updateDockButtonStates();
    updateDockOpacity();
  }

  function closeSubPanels(instant) {
    closeTools();
    setListOpen(false, instant);
    setTxtOpen(false, instant);
    setRailOpen(false, instant);
  }

  function setDockCollapsed(collapsed, animate) {
    window.clearTimeout(dockHideTimer);
    userState.collapsed = collapsed;
    saveSetting("collapsed", collapsed);

    if (!userState.enabled || !isSupportedRoute()) {
      setCss(dockEl, "display:none");
      setCss(handleBtn, "display:none");
      closeSubPanels(true);
      return;
    }

    if (collapsed) {
      closeSubPanels(!animate);
      if (animate && dockEl.style.display !== "none") {
        animateOut(
          dockEl,
          [
            { opacity: 1, transform: "translateY(-50%) translateX(0) scale(1)" },
            { opacity: 0, transform: `translateY(-50%) translateX(${sideDir() * 18}px) scale(0.9)` },
          ],
          { duration: 170, easing: EASE_OUT },
          () => {
            if (!userState.collapsed) return;
            setCss(dockEl, "display:none");
            setCss(handleBtn, "display:flex");
            playAnim(
              handleBtn,
              [
                { opacity: 0, transform: `translateY(-50%) translateX(${sideDir() * 10}px)` },
                { opacity: 1, transform: "translateY(-50%) translateX(0)" },
              ],
              { duration: 200, easing: EASE_SPRING },
            );
          },
        );
      } else {
        setCss(dockEl, "display:none");
        setCss(handleBtn, "display:flex");
      }
    } else {
      // Opening the main dock menu keeps Jump Rail hidden until user explicitly clicks "Open Jump Rail".
      setCss(handleBtn, "display:none");
      setCss(dockEl, "display:flex");
      updateDockOpacity();
      if (animate) {
        playAnim(
          dockEl,
          [
            { opacity: 0, transform: `translateY(-50%) translateX(${sideDir() * 18}px) scale(0.92)` },
            { opacity: 1, transform: "translateY(-50%) translateX(0) scale(1)" },
          ],
          { duration: 240, easing: EASE_SPRING },
        );
        [railBtn.btn, txtBtn.btn, codeBtn.btn, collapseBtn.btn].forEach((button, i) => {
          playAnim(
            button,
            [
              { opacity: 0, transform: "scale(0.75)" },
              { opacity: 1, transform: "scale(1)" },
            ],
            { duration: 200, delay: 40 + i * 28, easing: EASE_SPRING },
          );
        });
      }
    }
  }

  function updateDockOpacity() {
    if (!dockEl) return;
    const solid = isDockHovered || railOpen || txtOpen || listOpen || isScrubbing;
    dockEl.style.setProperty("opacity", solid ? "1" : isMobile() ? "0.90" : "0.82");
  }

  function updateDockButtonStates() {
    if (!railBtn || !txtBtn || !codeBtn || !searchToggleBtn) return;
    const pal = palette();
    const apply = (ctrl, active) =>
      setCss(
        ctrl.btn,
        `background-color:${active ? pal.accentSoft : "transparent"};color:${active ? pal.accentText : pal.muted}`,
      );
    apply(railBtn, railOpen);
    apply(txtBtn, txtOpen);
    apply(codeBtn, userState.compactCode);
    apply(searchToggleBtn, listOpen);

    railBtn.btn.title = railOpen ? "Hide Jump Rail (Alt+J)" : "Open Jump Rail (Alt+J)";
    railBtn.btn.setAttribute("aria-label", railBtn.btn.title);
    railBtn.btn.setAttribute("aria-pressed", String(railOpen));
    codeBtn.btn.title = userState.compactCode ? "Compact code blocks: ON" : "Compact code blocks: OFF";
    codeBtn.btn.setAttribute("aria-pressed", String(userState.compactCode));
    railBtn.btn.style.setProperty("opacity", promptEntries.length || railOpen ? "1" : "0.45");
  }

  function makeDockBtn(paths, titleText, onClick, iconSize) {
    const btn = makeEl("button", STYLES.btnAltAlt);
    btn.type = "button";
    btn.title = titleText;
    btn.setAttribute("aria-label", titleText);
    const svg = makeIcon(paths, iconSize || 15, 1.85);
    btn.appendChild(svg);
    addPressEffect(btn, 0.88);
    btn.addEventListener("mouseenter", () => {
      const pal = palette();
      setCss(btn, `background-color:${pal.btnHover};color:${pal.text}`);
    });
    btn.addEventListener("mouseleave", () => {
      updateDockButtonStates();
      if (btn !== railBtn.btn && btn !== txtBtn.btn && btn !== codeBtn.btn && btn !== searchToggleBtn.btn) {
        setCss(btn, `background-color:transparent;color:${palette().muted}`);
      }
    });
    btn.addEventListener("click", onClick);
    return { btn, svg };
  }

  function applyThemeAndSide() {
    if (!dockEl) return;
    const pal = palette();
    const isLeft = userState.side === "left";
    const edgeGap = isMobile() ? 6 : 12;

    if (isLeft) {
      setCss(dockEl, `left:${edgeGap}px;right:auto`);
      setCss(handleBtn, "left:0;right:auto;border-radius:0 12px 12px 0;border-left:none");
    } else {
      setCss(dockEl, `right:${edgeGap}px;left:auto`);
      setCss(handleBtn, "right:0;left:auto;border-radius:12px 0 0 12px;border-right:none");
    }
    setSvgPaths(handleIcon, isLeft ? ICONS.chevRight : ICONS.chevLeft);
    setSvgPaths(collapseBtn.svg, isLeft ? ICONS.chevLeft : ICONS.chevRight);

    const panelBase = `background-color:${pal.surface};border:1px solid ${pal.border};box-shadow:${pal.shadow};color:${pal.text}`;
    setCss(dockEl, `${panelBase};color:${pal.muted}`);
    setCss(
      handleBtn,
      `background-color:${pal.surface};border:1px solid ${pal.border};box-shadow:${pal.shadow};color:${pal.text}`,
    );
    setCss(handleDot, `background-color:${pal.accent}`);
    setCss(txtDot, `background-color:${pal.accent}`);
    setCss(railPanel, `${panelBase};color:${pal.muted}`);
    setCss(counterPill, `color:${pal.muted}`);
    setCss(
      previewCard,
      `background-color:${pal.surfaceSolid};border:1px solid ${pal.border};box-shadow:${pal.shadow};color:${pal.text}`,
    );
    setCss(previewBadge, `background-color:${pal.accentSoft};color:${pal.accentText}`);
    setCss(previewStatus, `color:${pal.accent}`);
    setCss(previewMeta, `color:${pal.muted}`);
    setCss(
      listPopover,
      `background-color:${pal.surfaceSolid};border:1px solid ${pal.border};box-shadow:${pal.shadow};color:${pal.text}`,
    );
    setCss(listTitle, `color:${pal.text}`);
    setCss(listInput, `background-color:${pal.inputBg};border:1px solid ${pal.divider};color:${pal.text}`);
    setCss(
      txtPanel,
      `background-color:${pal.surfaceSolid};border:1px solid ${pal.border};box-shadow:${pal.shadow};color:${pal.text}`,
    );
    setCss(txtArea, `background-color:${pal.inputBg};border:1px solid ${pal.divider};color:${pal.text}`);
    setCss(txtNameInput, `background-color:${pal.inputBg};border:1px solid ${pal.divider};color:${pal.text}`);
    setCss(
      txtAttachBtn,
      `background-color:${pal.primaryBg};color:${pal.primaryText};border:1px solid ${pal.primaryBg}`,
    );
    setCss(txtDownloadBtn, `background-color:${pal.btnBg};color:${pal.text};border:1px solid ${pal.divider}`);
    setCss(txtClearBtn, `background-color:${pal.btnBg};color:${pal.text};border:1px solid ${pal.divider}`);
    setCss(txtDragChip, `background-color:${pal.btnBg};border:1px dashed ${pal.border};color:${pal.text}`);
    setCss(txtStatus, `color:${pal.muted}`);
    setCss(
      toastEl,
      `background-color:${pal.surfaceSolid};border:1px solid ${pal.border};box-shadow:${pal.shadow};color:${pal.text}`,
    );
    setCss(flashEl, `border:2px solid ${pal.flashBorder};background-color:${pal.flashBg}`);

    updateDockButtonStates();
    updateDockOpacity();
    styleAllTicks();
    if (railOpen) positionRailWing();
    if (listOpen) {
      positionPopover(listPopover, railOpen ? railPanel : dockEl, 300, 420);
      renderListRows(listInput.value);
    }
    if (txtOpen) positionPopover(txtPanel, dockEl, 322, 390);
    codeStates.forEach((state) => {
      if (state.barShell) styleCodeBar(state);
    });
    if (viewerState) {
      applyViewerTheme();
      renderViewer(true);
    }
  }

  function ensureUi() {
    if (hostEl) {
      if (!hostEl.isConnected) document.documentElement.appendChild(hostEl);
      return;
    }
    hostEl = makeEl("div", STYLES.hostEl);
    hostEl.id = HOST_ID;
    shadowRoot = hostEl.attachShadow({ mode: "open" });

    // Edge Handle (default collapsed state)
    handleBtn = makeEl("button", STYLES.handleBtn);
    handleBtn.type = "button";
    handleBtn.title = "Open AI Chat QoL Suite";
    handleBtn.setAttribute("aria-label", "Open AI Chat QoL Suite");
    handleIcon = makeIcon(ICONS.chevLeft, 14, 2);
    handleDot = makeEl("span", STYLES.handleDot);
    handleBtn.append(handleIcon, handleDot);
    handleBtn.addEventListener("mouseenter", () => {
      isHandleHovered = true;
      handleBtn.style.setProperty("opacity", "1");
      handleBtn.style.setProperty("transform", `translateY(-50%) translateX(${sideDir() * -3}px)`);
    });
    handleBtn.addEventListener("mouseleave", () => {
      isHandleHovered = false;
      handleBtn.style.setProperty("opacity", "0.86");
      handleBtn.style.setProperty("transform", "translateY(-50%) translateX(0)");
    });
    handleBtn.addEventListener("click", () => setDockCollapsed(false, true));

    // Main Dock Menu (clean minimal action bar; Jump Rail stays hidden until toggled)
    dockEl = makeEl("nav", STYLES.dockEl);
    dockEl.setAttribute("aria-label", "AI Chat QoL dock");
    dockEl.addEventListener("mouseenter", () => {
      isDockHovered = true;
      updateDockOpacity();
    });
    dockEl.addEventListener("mouseleave", () => {
      isDockHovered = false;
      updateDockOpacity();
    });

    railBtn = makeDockBtn(ICONS.rail, "Open Jump Rail (Alt+J)", () => setRailOpen(!railOpen, false), 15);
    txtBtn = makeDockBtn(ICONS.txt, "Paste to .TXT (Alt+U)", () => setTxtOpen(!txtOpen, false), 15);
    txtDot = makeEl("span", STYLES.txtDot);
    txtBtn.btn.appendChild(txtDot);
    codeBtn = makeDockBtn(
      ICONS.code,
      "Compact code blocks: ON",
      () => {
        toggleCompactCode();
        playAnim(
          codeBtn.svg,
          [{ transform: "rotate(-10deg) scale(0.86)" }, { transform: "rotate(0deg) scale(1)" }],
          { duration: 220, easing: EASE_SPRING },
        );
        showToast(userState.compactCode ? "Compact code blocks enabled" : "Compact code blocks expanded");
      },
      15,
    );
    collapseBtn = makeDockBtn(ICONS.chevRight, "Collapse dock", () => setDockCollapsed(true, true), 14);
    dockEl.append(railBtn.btn, txtBtn.btn, codeBtn.btn, makeToolsButton(), collapseBtn.btn);

    // Toggleable Jump Rail Wheel Wing (appears beside the dock)
    railPanel = makeEl("aside", STYLES.railPanel);
    railPanel.setAttribute("aria-label", "Prompt Jump Rail");

    counterPill = makeEl("div", STYLES.counterPill, "0");
    prevPromptBtn = makeDockBtn(
      ICONS.chevUp,
      "Previous prompt (Alt+[)",
      () => {
        if (promptEntries.length) jumpToPrompt(activeIndex <= 0 ? 0 : activeIndex - 1);
      },
      13,
    );
    prevPromptBtn.btn.style.setProperty("width", "26px");
    prevPromptBtn.btn.style.setProperty("height", "22px");

    ticksBox = makeEl("div", STYLES.ticksBox);
    ticksBox.addEventListener("pointerdown", (e) => {
      if ((e.button !== 0 && e.pointerType === "mouse") || !promptEntries.length) return;
      isScrubbing = true;
      scrubPointerId = e.pointerId;
      try {
        ticksBox.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
      const hit = resolveTickAt(e.clientY);
      if (hit >= 0) showPreview(hit);
    });
    ticksBox.addEventListener("pointermove", (e) => {
      if (!promptEntries.length) return;
      if (isScrubbing || e.pointerType === "mouse") {
        const hit = resolveTickAt(e.clientY);
        if (hit >= 0) showPreview(hit);
      }
    });
    ticksBox.addEventListener("pointerup", (e) => {
      if (!isScrubbing || (scrubPointerId !== null && e.pointerId !== scrubPointerId)) return;
      const hit = resolveTickAt(e.clientY);
      isScrubbing = false;
      scrubPointerId = null;
      try {
        ticksBox.releasePointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
      if (e.pointerType !== "mouse") hidePreview(false);
      if (hit >= 0) jumpToPrompt(hit);
    });
    ticksBox.addEventListener("pointercancel", () => {
      isScrubbing = false;
      scrubPointerId = null;
      hidePreview(true);
    });
    ticksBox.addEventListener("pointerleave", (e) => {
      if (!isScrubbing && e.pointerType === "mouse") hidePreview(false);
    });

    nextPromptBtn = makeDockBtn(
      ICONS.chevDown,
      "Next prompt (Alt+])",
      () => {
        if (promptEntries.length)
          jumpToPrompt(activeIndex < 0 ? 0 : Math.min(promptEntries.length - 1, activeIndex + 1));
      },
      13,
    );
    nextPromptBtn.btn.style.setProperty("width", "26px");
    nextPromptBtn.btn.style.setProperty("height", "22px");

    searchToggleBtn = makeDockBtn(ICONS.search, "Search prompts", () => setListOpen(!listOpen, false), 13);
    searchToggleBtn.btn.style.setProperty("width", "26px");
    searchToggleBtn.btn.style.setProperty("height", "24px");

    railPanel.append(counterPill, prevPromptBtn.btn, ticksBox, nextPromptBtn.btn, searchToggleBtn.btn);

    // Floating Prompt Letter Preview Card
    previewCard = makeEl("div", STYLES.previewCard);
    const previewHead = makeEl("div", STYLES.previewHead);
    previewBadge = makeEl("span", STYLES.previewBadge);
    previewStatus = makeEl("span", STYLES.previewStatus);
    previewMeta = makeEl("span", STYLES.previewMeta);
    previewHead.append(previewBadge, previewStatus, previewMeta);
    previewText = makeEl("div", STYLES.previewText);
    previewCard.append(previewHead, previewText);

    // Searchable Prompt Popover (opened from inside Jump Rail)
    listPopover = makeEl("section", STYLES.listPopover);
    listPopover.setAttribute("role", "dialog");
    listPopover.setAttribute("aria-label", "Filter prompts");
    const listHead = makeEl("div", STYLES.listHead);
    listTitle = makeEl("span", STYLES.listTitle, "Your Prompts");
    const listClose = makeDockBtn(ICONS.close, "Close filter", () => setListOpen(false, false), 14);
    listHead.append(listTitle, listClose.btn);

    listInput = makeEl("input", STYLES.listInput);
    listInput.type = "search";
    listInput.placeholder = "Filter your prompts...";
    listInput.addEventListener("input", () => {
      listFocusIdx = 0;
      renderListRows(listInput.value);
    });
    listInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setListOpen(false, false);
      } else if (e.key === "ArrowDown" && filteredRows.length) {
        e.preventDefault();
        listFocusIdx = Math.min(filteredRows.length - 1, listFocusIdx + 1);
        renderListRows(listInput.value);
        filteredRows[listFocusIdx].btn.scrollIntoView({ block: "nearest" });
      } else if (e.key === "ArrowUp" && filteredRows.length) {
        e.preventDefault();
        listFocusIdx = Math.max(0, listFocusIdx - 1);
        renderListRows(listInput.value);
        filteredRows[listFocusIdx].btn.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" && filteredRows[listFocusIdx]) {
        e.preventDefault();
        const pick = filteredRows[listFocusIdx].promptIdx;
        setListOpen(false, false);
        jumpToPrompt(pick);
      }
    });
    listBody = makeEl("div", STYLES.listBody);
    listPopover.append(listHead, listInput, listBody);

    // Paste-to-TXT Panel
    txtPanel = makeEl("section", STYLES.txtPanel);
    txtPanel.setAttribute("role", "dialog");
    txtPanel.setAttribute("aria-label", "Paste to TXT uploader");
    const txtHead = makeEl("div", STYLES.txtHead);
    txtHead.append(
      makeEl("span", "font-size:13px;font-weight:650", "Paste to .TXT"),
      makeDockBtn(ICONS.close, "Close panel", () => setTxtOpen(false, false), 14).btn,
    );

    txtNameInput = makeEl("input", STYLES.txtName);
    txtNameInput.type = "text";
    txtNameInput.maxLength = 100;
    txtNameInput.autocomplete = "off";
    txtNameInput.spellcheck = false;
    txtNameInput.placeholder = "Optional filename (example: my-code.txt)";
    txtNameInput.addEventListener("input", () => {
      generatedTxtFilename = "";
      refreshDraftFile();
    });

    txtArea = makeEl("textarea", STYLES.txtArea);
    txtArea.placeholder = "Paste long code or text here...";
    txtArea.spellcheck = false;
    txtArea.addEventListener("input", refreshDraftFile);

    const txtRow = makeEl("div", STYLES.txtRow);
    txtAttachBtn = makeEl("button", STYLES.txtAttachBtn);
    txtAttachBtn.type = "button";
    txtAttachBtn.append(makeIcon(ICONS.txt, 14, 1.9), makeEl("span", null, "Attach .txt"));
    txtAttachBtn.addEventListener("click", () => {
      const raw = txtArea.value;
      if (!raw.trim()) {
        txtStatus.textContent = "Paste some text first.";
        return;
      }
      const fresh = new File([raw], getTxtFilename(), {
        type: "text/plain",
        lastModified: Date.now(),
      });
      preparedFile = fresh;
      txtDragLabel.textContent = "Drag to chat: " + fresh.name;
      txtDragChip.style.setProperty("display", "flex");
      txtDot.style.setProperty("display", "block");
      handleDot.style.setProperty("display", "block");
      const msg = attachFileToAI(fresh);
      txtStatus.textContent = msg;
      showToast(msg);
    });

    txtDownloadBtn = makeEl("button", STYLES.txtDownloadBtn);
    txtDownloadBtn.type = "button";
    txtDownloadBtn.title = "Download .txt";
    txtDownloadBtn.appendChild(makeIcon(ICONS.save, 14, 1.9));
    txtDownloadBtn.addEventListener("click", () => {
      if (!txtArea.value.trim()) {
        txtStatus.textContent = "Paste some text first.";
        return;
      }
      const name = getTxtFilename();
      triggerDownload(txtArea.value, name, "text/plain;charset=utf-8");
      txtStatus.textContent = "Downloaded: " + name;
      showToast("Saved " + name);
    });

    txtClearBtn = makeEl("button", STYLES.txtClearBtn);
    txtClearBtn.type = "button";
    txtClearBtn.title = "Clear text";
    txtClearBtn.appendChild(makeIcon(ICONS.trash, 14, 1.9));
    txtClearBtn.addEventListener("click", () => {
      txtArea.value = "";
      refreshDraftFile();
      txtStatus.textContent = "Cleared.";
      txtArea.focus();
    });
    txtRow.append(txtAttachBtn, txtDownloadBtn, txtClearBtn);

    txtDragChip = makeEl("div", STYLES.txtDragChip);
    txtDragChip.draggable = true;
    txtDragLabel = makeEl("span", STYLES.txtDragLabel);
    txtDragChip.append(makeIcon(ICONS.grip, 14, 2), txtDragLabel);
    txtDragChip.addEventListener("dragstart", (e) => {
      if (!preparedFile) refreshDraftFile();
      if (!preparedFile || !e.dataTransfer) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.items.add(preparedFile);
      e.dataTransfer.effectAllowed = "copy";
      txtStatus.textContent = "Dragging " + preparedFile.name;
    });

    txtStatus = makeEl("div", STYLES.txtStatus, "Leave the filename empty to use a random snippet name.");
    txtPanel.append(txtHead, txtNameInput, txtArea, txtRow, txtDragChip, txtStatus);

    // Top-center subtle feedback toast (stays clear of bottom chat input bars)
    toastEl = makeEl("div", STYLES.toastEl);

    // Jump Highlight Overlay
    flashEl = makeEl("div", STYLES.flashEl);

    // Fullscreen Code Viewer
    viewerEl = makeEl("div", STYLES.viewerEl);
    viewerEl.setAttribute("role", "dialog");
    viewerEl.setAttribute("aria-label", "Fullscreen code viewer");
    viewerHeader = makeEl("div", STYLES.viewerHeader);
    const vLeft = makeEl("div", STYLES.vLeft);
    viewerLangBadge = makeEl("span", STYLES.viewerLangBadge, "code");
    viewerLivePill = makeEl("span", STYLES.viewerLivePill);
    viewerLiveDot = makeEl("span", STYLES.viewerLiveDot);
    viewerLivePill.append(viewerLiveDot, makeEl("span", null, "Live"));
    viewerMeta = makeEl("span", STYLES.viewerMeta);
    vLeft.append(viewerLangBadge, viewerLivePill, viewerMeta);

    const vActions = makeEl("div", STYLES.vActions);
    viewerWrapBtn = makeViewerBtn(ICONS.wrap, "Wrap", () => {
      userState.viewerWrap = !userState.viewerWrap;
      saveSetting("viewerWrap", userState.viewerWrap);
      applyViewerTheme();
      renderViewer(true);
    });
    viewerLinesBtn = makeViewerBtn(ICONS.lines, "Lines", () => {
      userState.viewerLineNums = !userState.viewerLineNums;
      saveSetting("viewerLineNums", userState.viewerLineNums);
      applyViewerTheme();
      renderViewer(true);
    });
    viewerCopyBtn = makeViewerBtn(ICONS.copy, "Copy", () => {
      writeClipboard(viewerRenderedText).then(() => {
        viewerCopyBtn.label.textContent = "Copied";
        setSvgPaths(viewerCopyBtn.svg, ICONS.check);
        playAnim(
          viewerCopyBtn.svg,
          [{ transform: "scale(0.65)" }, { transform: "scale(1.1)" }, { transform: "scale(1)" }],
          { duration: 200, easing: EASE_SPRING },
        );
        window.setTimeout(() => {
          viewerCopyBtn.label.textContent = "Copy";
          setSvgPaths(viewerCopyBtn.svg, ICONS.copy);
        }, 1400);
      });
    });
    viewerSaveBtn = makeViewerBtn(ICONS.save, "Save", () =>
      triggerDownload(
        viewerRenderedText,
        buildCodeFilename(viewerState ? viewerState.lang : "code"),
        "text/plain;charset=utf-8",
      ),
    );
    viewerTxtBtn = makeViewerBtn(ICONS.file, "To TXT", () => {
      const codeSnap = viewerRenderedText;
      closeViewer(false);
      txtArea.value = codeSnap;
      refreshDraftFile();
      txtStatus.textContent = "Loaded code into Paste to .TXT.";
      if (userState.collapsed) setDockCollapsed(false, true);
      window.setTimeout(() => setTxtOpen(true, false), 60);
    });
    viewerCloseBtn = makeViewerBtn(ICONS.close, "Close", () => closeViewer(false));
    vActions.append(
      viewerWrapBtn.btn,
      viewerLinesBtn.btn,
      viewerCopyBtn.btn,
      viewerSaveBtn.btn,
      viewerTxtBtn.btn,
      viewerCloseBtn.btn,
    );
    viewerHeader.append(vLeft, vActions);

    viewerBody = makeEl("div", STYLES.viewerBody);
    viewerBody.addEventListener(
      "scroll",
      () => {
        viewerAutoFollow = viewerBody.scrollHeight - viewerBody.scrollTop - viewerBody.clientHeight <= 40;
      },
      { passive: true },
    );
    viewerEl.append(viewerHeader, viewerBody);

    shadowRoot.append(
      flashEl,
      dockEl,
      handleBtn,
      railPanel,
      previewCard,
      listPopover,
      txtPanel,
      toastEl,
      viewerEl,
    );
    document.documentElement.appendChild(hostEl);
  }

  // -------------------- Orchestration --------------------

  function refreshAll(forceRebuild) {
    ensureUi();
    const detected = detectThemeName();
    const themeChanged = detected !== currentTheme;
    currentTheme = detected;

    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      forceRebuild = true;
      hoveredIndex = -1;
      activeIndex = -1;
      hidePreview(true);
      if (listOpen) setListOpen(false, true);
    }

    if (isSupportedRoute() && userState.enabled) {
      promptEntries = findPromptEntries();
      const sig = [
        promptEntries.length,
        userState.side,
        ...promptEntries.map((entry) => entry.preview.slice(0, 42)),
      ].join("|");
      if (promptEntries.length) bindScrollTarget(promptEntries[0].element);
      if (forceRebuild || sig !== lastPromptSig) {
        lastPromptSig = sig;
        rebuildTicks();
        if (activeIndex >= promptEntries.length) activeIndex = promptEntries.length - 1;
        if (listOpen) {
          listTitle.textContent = `Your Prompts (${promptEntries.length})`;
          renderListRows(listInput.value);
        }
        if (!promptEntries.length && railOpen) setRailOpen(false, true);
      }
      scanCodeBlocks();
    } else {
      promptEntries = [];
      lastPromptSig = "";
      applyCompactModeAll();
    }

    if (themeChanged || forceRebuild) applyThemeAndSide();
    else {
      styleAllTicks();
      updateDockButtonStates();
    }

    if (!userState.enabled || !isSupportedRoute()) {
      setCss(dockEl, "display:none");
      setCss(handleBtn, "display:none");
      closeSubPanels(true);
    } else if (userState.collapsed) {
      if (!dockEl.exitAnimation) {
        setCss(dockEl, "display:none");
        setCss(handleBtn, "display:flex");
      }
    } else {
      setCss(handleBtn, "display:none");
      setCss(dockEl, "display:flex");
    }
    scheduleActiveUpdate();
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = window.setTimeout(() => {
      scanTimer = 0;
      refreshAll(false);
    }, SCAN_DEBOUNCE_MS);
  }

  // Opens the dock first if needed, otherwise toggles the panel.
  function toggleFromDock(setOpen, isOpen) {
    if (!userState.collapsed) {
      setOpen(!isOpen, false);
      return;
    }
    setDockCollapsed(false, true);
    window.setTimeout(() => setOpen(true, false), 50);
  }

  function toggleCompactCode() {
    userState.compactCode = !userState.compactCode;
    saveSetting("compactCode", userState.compactCode);
    applyCompactModeAll();
  }

  function handleKeydown(e) {
    if (e.key === "Escape") {
      if (viewerState) {
        e.preventDefault();
        closeViewer(false);
        return;
      }
      if (listOpen) {
        e.preventDefault();
        setListOpen(false, false);
        return;
      }
      if (txtOpen) {
        e.preventDefault();
        setTxtOpen(false, false);
        return;
      }
      if (railOpen) {
        e.preventDefault();
        setRailOpen(false, false);
      }
      return;
    }
    if (!userState.enabled || !isSupportedRoute() || viewerState) return;
    if (e.getModifierState && e.getModifierState("AltGraph")) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const code = e.code;
      const key = code === "KeyJ" ? "j" : code === "KeyU" ? "u" : e.key.toLowerCase();
      if (key === "j") {
        e.preventDefault();
        toggleFromDock(setRailOpen, railOpen);
      } else if (key === "u") {
        e.preventDefault();
        toggleFromDock(setTxtOpen, txtOpen);
      } else if ((e.key === "[" || code === "BracketLeft") && promptEntries.length) {
        e.preventDefault();
        jumpToPrompt(activeIndex <= 0 ? 0 : activeIndex - 1);
      } else if ((e.key === "]" || code === "BracketRight") && promptEntries.length) {
        e.preventDefault();
        jumpToPrompt(activeIndex < 0 ? 0 : Math.min(promptEntries.length - 1, activeIndex + 1));
      }
    }
  }

  function handleOutsideClick(e) {
    if ((!railOpen && !listOpen && !txtOpen) || viewerState || !hostEl) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (
      path.includes(dockEl) ||
      path.includes(railPanel) ||
      path.includes(listPopover) ||
      path.includes(txtPanel) ||
      path.includes(handleBtn)
    )
      return;
    if (listOpen) setListOpen(false, false);
    if (txtOpen) setTxtOpen(false, false);
  }

  function hookHistory() {
    ["pushState", "replaceState"].forEach((methodName) => {
      const orig = window.history[methodName];
      if (typeof orig === "function") {
        window.history[methodName] = function wrappedHistory() {
          const out = orig.apply(this, arguments);
          scheduleScan();
          return out;
        };
      }
    });
    window.addEventListener("popstate", () => {
      if (ignorePopState) {
        ignorePopState = false;
        return;
      }
      if (viewerState) {
        closeViewer(true);
        return;
      }
      scheduleScan();
    });
  }

  function registerMenus() {
    if (typeof GM_registerMenuCommand !== "function") return;
    GM_registerMenuCommand("Toggle dock left / right", () => {
      userState.side = userState.side === "right" ? "left" : "right";
      saveSetting("side", userState.side);
      refreshAll(true);
    });
    GM_registerMenuCommand("Expand / collapse dock", () => setDockCollapsed(!userState.collapsed, true));
    GM_registerMenuCommand("Open / hide Jump Rail (Alt+J)", () => {
      toggleFromDock(setRailOpen, railOpen);
    });
    GM_registerMenuCommand("Open Paste to .TXT (Alt+U)", () => {
      toggleFromDock(setTxtOpen, txtOpen);
    });
    GM_registerMenuCommand("Toggle compact code blocks", () => {
      toggleCompactCode();
    });
    GM_registerMenuCommand("Toggle AI Chat QoL Suite", () => {
      userState.enabled = !userState.enabled;
      saveSetting("enabled", userState.enabled);
      refreshAll(true);
    });
    GM_registerMenuCommand("Rescan page now", () => refreshAll(true));
  }

  function isOwnMutation(mutation) {
    const target = mutation.target;
    if (target && hostEl && hostEl.contains(target)) return true;
    if (target instanceof Element && target.closest("[" + CODE_BAR_ATTR + "]")) return true;
    if (mutation.addedNodes.length && !mutation.removedNodes.length) {
      return Array.from(mutation.addedNodes).every(
        (node) => node instanceof Element && node.hasAttribute(CODE_BAR_ATTR),
      );
    }
    return false;
  }

  function init() {
    ensureUi();
    registerMenus();
    hookHistory();
    document.addEventListener("keydown", handleKeydown, true);
    document.addEventListener("click", handleOutsideClick, true);
    window.addEventListener(
      "resize",
      () => {
        if (resizeRaf) return;
        resizeRaf = window.requestAnimationFrame(() => {
          resizeRaf = 0;
          hidePreview(true);
          applyThemeAndSide();
          applyCompactModeAll();
          scheduleActiveUpdate();
        });
      },
      { passive: true },
    );
    if (window.matchMedia) {
      const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
      if (darkMedia && typeof darkMedia.addEventListener === "function") {
        darkMedia.addEventListener("change", () => {
          currentTheme = detectThemeName();
          applyThemeAndSide();
        });
      }
    }
    if (document.body) {
      observer = new MutationObserver((mutations) => {
        let needsScan = false;
        let hitsCode = false;
        for (let i = 0; i < mutations.length; i += 1) {
          const mut = mutations[i];
          if (isOwnMutation(mut)) continue;
          needsScan = true;
          if (
            mut.target instanceof Element &&
            (mut.target.tagName === "PRE" || mut.target.tagName === "CODE" || mut.target.closest("pre"))
          )
            hitsCode = true;
        }
        if (hitsCode) kickStreamPoll();
        if (needsScan) scheduleScan();
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    refreshAll(true);
    if (userState.enabled && isSupportedRoute() && userState.collapsed && !prefersReducedMotion()) {
      playAnim(
        handleBtn,
        [
          { opacity: 0, transform: `translateY(-50%) translateX(${sideDir() * 14}px)` },
          { opacity: 0.86, transform: "translateY(-50%) translateX(0)" },
        ],
        { duration: 280, easing: EASE_SPRING },
      );
    }
    window.setTimeout(() => refreshAll(false), 1200);
  }

  // -------------------- Tools: Prompts, Drafts, Export, Reply Alert --------------------

  const TOOL_ICON = ["M4 19.5A2.5 2.5 0 0 1 6.5 17H20", "M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"];
  const COMPOSER_SEL =
    "#prompt-textarea,div.ProseMirror[contenteditable='true'],rich-textarea [contenteditable='true'],[contenteditable='true'][role='textbox'],textarea:not([readonly]),div[contenteditable='true']";
  const STOP_LABEL_RE = /^(stop|stop (generating|streaming|response|responding|answering)|停止.*)$/i;
  const MAX_DRAFTS = 30;

  const ALERT_IDLE_PRESETS = [1800, 2800, 4200];
  const MAX_PENDING_REPLY_MS = 10 * 60 * 1000;

  const tools = {
    prompts: loadSetting("prompts", []),
    drafts: Boolean(loadSetting("draftSaver", true)),
    alert: Boolean(loadSetting("replyAlert", true)),
    alertSound: Boolean(loadSetting("replyAlertSound", true)),
    alertTitle: Boolean(loadSetting("replyAlertTitle", true)),
    alertHiddenOnly: Boolean(loadSetting("replyAlertHiddenOnly", true)),
    alertIdleMs: Number(loadSetting("replyAlertIdleMs", 2800)),
  };
  if (!ALERT_IDLE_PRESETS.includes(tools.alertIdleMs)) tools.alertIdleMs = 2800;

  let toolsPanel = null;
  let slashMenu = null;
  let draftChip = null;
  let slashMatches = [];
  let slashIndex = 0;
  let draftTimer = 0;
  let liveDraftKey = "";
  let lastSendAt = 0;
  let lastSendSignalAt = 0;
  let checkedDraftKey = "";
  let savedTitle = null;
  let alertAudio = null;
  let replyRun = null;

  function findComposer() {
    let best = null;
    let bestTop = -1;
    document.querySelectorAll(COMPOSER_SEL).forEach((node) => {
      if (node.closest("#" + HOST_ID)) return;
      const rect = node.getBoundingClientRect();
      if (rect.width > 80 && rect.height > 0 && rect.top >= bestTop) {
        best = node;
        bestTop = rect.top;
      }
    });
    return best;
  }

  function composerFrom(target) {
    const node = target instanceof Element ? target.closest(COMPOSER_SEL) : null;
    return node && node === findComposer() ? node : null;
  }

  function readComposer(node) {
    const raw = node.tagName === "TEXTAREA" ? node.value : node.innerText;
    return (raw || "").replace(/\u200b/g, "").replace(/\n$/, "");
  }

  function writeComposer(node, text, replaceAll) {
    node.focus();
    if (node.tagName === "TEXTAREA") {
      const start = replaceAll ? 0 : node.selectionStart;
      const end = replaceAll ? node.value.length : node.selectionEnd;
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(node, node.value.slice(0, start) + text + node.value.slice(end));
      node.selectionStart = node.selectionEnd = start + text.length;
      node.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    const selection = window.getSelection();
    if (replaceAll || !node.contains(selection.anchorNode)) {
      const range = document.createRange();
      range.selectNodeContents(node);
      if (!replaceAll) range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    document.execCommand("insertText", false, text);
  }

  function toolButton(label, onClick) {
    const pal = palette();
    const btn = makeEl(
      "button",
      `border:1px solid ${pal.border};background:${pal.btnBg};color:${pal.text};border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit;text-align:left`,
      label,
    );
    btn.type = "button";
    btn.addEventListener("click", onClick);
    return btn;
  }

  function floatingBox(extra) {
    const pal = palette();
    const box = makeEl(
      "div",
      `position:fixed;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;padding:10px;border-radius:14px;overflow:auto;z-index:2147483646;background:${pal.surfaceSolid};color:${pal.text};border:1px solid ${pal.border};box-shadow:${pal.shadow};font:12px/1.4 system-ui,sans-serif;${extra}`,
    );
    box.addEventListener("keydown", (e) => e.stopPropagation());
    shadowRoot.appendChild(box);
    return box;
  }

  function closeTools() {
    if (toolsPanel) toolsPanel.remove();
    toolsPanel = null;
  }

  function savePrompts() {
    saveSetting("prompts", tools.prompts);
  }

  function openTools() {
    closeTools();
    closeSubPanels(true);
    const pal = palette();
    const side = userState.side === "left" ? "left" : "right";
    toolsPanel = floatingBox(
      `top:50%;transform:translateY(-50%);${side}:62px;width:min(300px,calc(100vw - 76px));max-height:80vh`,
    );
    const field = `width:100%;box-sizing:border-box;border:1px solid ${pal.border};background:${pal.inputBg};color:${pal.text};border-radius:8px;padding:6px 8px;font:inherit`;

    toolsPanel.append(makeEl("strong", null, "Prompt library"));
    if (!tools.prompts.length) {
      toolsPanel.append(makeEl("span", `color:${pal.muted}`, "Save a prompt, then type / in the chat box."));
    }
    tools.prompts.forEach((item, index) => {
      const row = makeEl("div", "display:flex;gap:4px");
      const use = toolButton(item.name, () => {
        const composer = findComposer();
        if (!composer) return showToast("Chat box not found");
        writeComposer(composer, item.text, false);
        closeTools();
      });
      use.style.flex = "1";
      use.title = item.text.slice(0, 300);
      const edit = toolButton("Edit", () => {
        nameInput.value = item.name;
        textInput.value = item.text;
        textInput.focus();
      });
      const remove = toolButton("✕", () => {
        tools.prompts.splice(index, 1);
        savePrompts();
        openTools();
      });
      remove.setAttribute("aria-label", "Delete " + item.name);
      row.append(use, edit, remove);
      toolsPanel.append(row);
    });

    const nameInput = makeEl("input", field);
    nameInput.placeholder = "Name (used after /)";
    const textInput = makeEl("textarea", field + ";resize:vertical;min-height:64px");
    textInput.placeholder = "Prompt text";
    const save = toolButton("Save prompt", () => {
      const name = nameInput.value.trim();
      const text = textInput.value.trim();
      if (!name || !text) return showToast("Add a name and some text");
      const existing = tools.prompts.find((item) => item.name === name);
      if (existing) existing.text = text;
      else tools.prompts.push({ name, text });
      savePrompts();
      openTools();
    });
    toolsPanel.append(nameInput, textInput, save);

    const toggle = (label, key, settingKey) => {
      const btn = toolButton(`${label}: ${tools[key] ? "On" : "Off"}`, () => {
        tools[key] = !tools[key];
        saveSetting(settingKey, tools[key]);
        if (key === "drafts" && !tools[key]) saveSetting("drafts", {});
        if (key === "alert" && !tools[key]) clearAlertTitle();
        openTools();
      });
      return btn;
    };
    toolsPanel.append(
      makeEl("strong", "margin-top:6px", "Chat"),
      toolButton("Export chat as Markdown", exportChat),
      toggle("Draft saver", "drafts", "draftSaver"),
      toggle("Reply-done alert", "alert", "replyAlert"),
      makeEl("strong", "margin-top:8px", "Alert settings"),
    );

    const prefToggle = (label, key, storageKey, onChange) => {
      const btn = toolButton(`${label}: ${tools[key] ? "On" : "Off"}`, () => {
        tools[key] = !tools[key];
        saveSetting(storageKey, tools[key]);
        if (typeof onChange === "function") onChange();
        openTools();
      });
      return btn;
    };
    toolsPanel.append(
      prefToggle("Completion sound", "alertSound", "replyAlertSound"),
      prefToggle("Tab title indicator", "alertTitle", "replyAlertTitle", () => {
        if (!tools.alertTitle) clearAlertTitle();
      }),
      prefToggle("Only alert in background", "alertHiddenOnly", "replyAlertHiddenOnly"),
      toolButton(`Wait for stable reply: ${(tools.alertIdleMs / 1000).toFixed(1)}s`, () => {
        const current = ALERT_IDLE_PRESETS.indexOf(tools.alertIdleMs);
        tools.alertIdleMs = ALERT_IDLE_PRESETS[(current + 1) % ALERT_IDLE_PRESETS.length];
        saveSetting("replyAlertIdleMs", tools.alertIdleMs);
        openTools();
      }),
      makeEl("strong", "margin-top:8px", "Interface settings"),
      toolButton(`Dock side: ${userState.side === "left" ? "Left" : "Right"}`, () => {
        userState.side = userState.side === "left" ? "right" : "left";
        saveSetting("side", userState.side);
        refreshAll(true);
        openTools();
      }),
      toolButton(`Start with dock collapsed: ${userState.collapsed ? "On" : "Off"}`, () => {
        userState.collapsed = !userState.collapsed;
        saveSetting("collapsed", userState.collapsed);
        refreshAll(true);
        openTools();
      }),
      toolButton(`Compact code blocks: ${userState.compactCode ? "On" : "Off"}`, () => {
        toggleCompactCode();
        openTools();
      }),
      toolButton(`Code preview wrapping: ${userState.viewerWrap ? "On" : "Off"}`, () => {
        userState.viewerWrap = !userState.viewerWrap;
        saveSetting("viewerWrap", userState.viewerWrap);
        if (viewerState) renderViewer(true);
        openTools();
      }),
      toolButton(`Code preview line numbers: ${userState.viewerLineNums ? "On" : "Off"}`, () => {
        userState.viewerLineNums = !userState.viewerLineNums;
        saveSetting("viewerLineNums", userState.viewerLineNums);
        if (viewerState) renderViewer(true);
        openTools();
      }),
    );
  }

  function makeToolsButton() {
    const ctrl = makeDockBtn(TOOL_ICON, "Prompts and tools (Alt+P)", () => (toolsPanel ? closeTools() : openTools()), 15);
    return ctrl.btn;
  }

  // Slash menu

  function closeSlash() {
    if (slashMenu) slashMenu.remove();
    slashMenu = null;
    slashMatches = [];
  }

  function pickSlash(index) {
    const composer = findComposer();
    const item = slashMatches[index];
    closeSlash();
    if (composer && item) writeComposer(composer, item.text, true);
  }

  function updateSlash(composer) {
    const match = /^\/([^\n\/]{0,40})$/.exec(readComposer(composer));
    const query = match ? match[1].toLowerCase() : null;
    const found = query === null ? [] : tools.prompts.filter((p) => p.name.toLowerCase().includes(query)).slice(0, 6);
    closeSlash();
    if (!found.length) return;
    slashMatches = found;
    slashIndex = 0;
    const rect = composer.getBoundingClientRect();
    slashMenu = floatingBox(
      `left:${Math.max(8, rect.left)}px;bottom:${window.innerHeight - rect.top + 8}px;width:min(320px,calc(100vw - 16px));max-height:260px`,
    );
    found.forEach((item, index) => {
      const btn = toolButton("/" + item.name, () => pickSlash(index));
      // Keeps the caret in the chat box while clicking
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      slashMenu.append(btn);
    });
    paintSlash();
  }

  function paintSlash() {
    const pal = palette();
    Array.from(slashMenu.children).forEach((btn, index) => {
      btn.style.background = index === slashIndex ? pal.accentSoft : pal.btnBg;
    });
  }

  function handleToolKeys(e) {
    if (!userState.enabled || !isSupportedRoute()) return;
    if (slashMenu) {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (step || e.key === "Enter" || e.key === "Tab" || e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (step) {
          slashIndex = (slashIndex + step + slashMatches.length) % slashMatches.length;
          paintSlash();
        } else if (e.key === "Escape") closeSlash();
        else pickSlash(slashIndex);
        return;
      }
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyP") {
      e.preventDefault();
      if (toolsPanel) closeTools();
      else openTools();
      return;
    }
    if (e.key === "Escape") closeTools();
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && composerFrom(e.target)) recordSendIntent();
  }

  // Draft saver

  function draftKey() {
    return window.location.hostname + window.location.pathname;
  }

  function storeDraft(key, text) {
    const all = loadSetting("drafts", {});
    if (text.trim()) all[key] = { text, at: Date.now() };
    else delete all[key];
    Object.keys(all)
      .sort((a, b) => all[b].at - all[a].at)
      .slice(MAX_DRAFTS)
      .forEach((old) => delete all[old]);
    saveSetting("drafts", all);
  }

  function hideDraftChip() {
    if (draftChip) draftChip.remove();
    draftChip = null;
  }

  function handleToolInput(e) {
    if (!userState.enabled || !isSupportedRoute()) return;
    const composer = composerFrom(e.target);
    if (!composer) return;
    updateSlash(composer);
    if (!tools.drafts) return;
    hideDraftChip();
    const key = draftKey();
    window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(() => {
      const text = readComposer(composer);
      if (!composer.isConnected || draftKey() !== key) return;
      liveDraftKey = text.trim() ? key : "";
      storeDraft(key, text);
    }, 400);
  }

  function checkDraft() {
    if (!tools.drafts) return;
    const composer = findComposer();
    if (!composer) return;
    const key = draftKey();
    const empty = !readComposer(composer).trim();

    // Sent or deleted text should not come back
    if (liveDraftKey && empty && (liveDraftKey === key || Date.now() - lastSendAt < 5000)) {
      storeDraft(liveDraftKey, "");
      liveDraftKey = "";
    }

    if (key === checkedDraftKey) return;
    checkedDraftKey = key;
    hideDraftChip();
    const draft = loadSetting("drafts", {})[key];
    if (!draft || !empty) return;
    draftChip = floatingBox("left:50%;top:14px;transform:translateX(-50%);flex-direction:row;align-items:center");
    draftChip.append(
      makeEl("span", null, "Unsent draft found"),
      toolButton("Restore", () => {
        const target = findComposer();
        if (target) writeComposer(target, draft.text, true);
        hideDraftChip();
      }),
      toolButton("Discard", () => {
        storeDraft(key, "");
        hideDraftChip();
      }),
    );
  }

  // Chat export

  function toMarkdown(node) {
    if (node.nodeType === Node.TEXT_NODE) return (node.nodeValue || "").replace(/\s+/g, " ");
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = node.tagName;
    if (["BUTTON", "SVG", "STYLE", "SCRIPT", "NOSCRIPT"].includes(tag.toUpperCase())) return "";
    if (node.hasAttribute(CODE_BAR_ATTR) || isHiddenNode(node)) return "";
    if (tag === "PRE") {
      const code = node.querySelector("code, .cm-content") || node;
      const lang = (/language-([\w+#-]+)/.exec(code.className || "") || [])[1] || "";
      const read = (n) => (n.nodeName === "BR" ? "\n" : n.nodeType === 3 ? n.nodeValue : Array.from(n.childNodes, read).join(""));
      const body = read(code).replace(/\n$/, "");
      const fence = body.includes("```") ? "````" : "```";
      return `\n\n${fence}${lang}\n${body}\n${fence}\n\n`;
    }
    if (tag === "TABLE") {
      const rows = Array.from(node.querySelectorAll("tr"), (tr) =>
        Array.from(tr.children, (cell) => toMarkdown(cell).trim().replace(/\n+/g, " ").replace(/\|/g, "\\|")),
      );
      if (!rows.length) return "";
      rows.splice(1, 0, rows[0].map(() => "---"));
      return "\n\n" + rows.map((r) => `| ${r.join(" | ")} |`).join("\n") + "\n\n";
    }
    const inner = Array.from(node.childNodes, toMarkdown).join("");
    if (/^H[1-6]$/.test(tag)) return `\n\n${"#".repeat(Number(tag[1]))} ${inner.trim()}\n\n`;
    if (tag === "BR") return "\n";
    if (tag === "HR") return "\n\n---\n\n";
    if (tag === "CODE") return "`" + node.textContent + "`";
    if ((tag === "STRONG" || tag === "B") && inner.trim()) return `**${inner.trim()}**`;
    if ((tag === "EM" || tag === "I") && inner.trim()) return `*${inner.trim()}*`;
    if (tag === "A" && /^https?:/.test(node.href)) return `[${inner.trim()}](${node.href})`;
    if (tag === "LI") {
      const list = node.parentElement;
      const mark = list && list.tagName === "OL" ? `${Array.from(list.children).indexOf(node) + 1}. ` : "- ";
      return "\n" + mark + inner.trim().replace(/\n+/g, "\n").replace(/\n/g, "\n   ");
    }
    if (tag === "BLOCKQUOTE") return "\n\n" + inner.trim().replace(/^/gm, "> ") + "\n\n";
    if (["P", "DIV", "UL", "OL", "SECTION", "ARTICLE"].includes(tag)) return `\n\n${inner}\n\n`;
    return inner;
  }

  // Tidies spacing everywhere except inside fenced code
  function tidyMarkdown(text) {
    return text
      .split(/(^(?:````|```)[^\n]*\n[\s\S]*?\n(?:````|```)$)/m)
      .map((part, i) => (i % 2 ? part : part.replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+(?![ \t]*(?:[-\d]))/g, "\n").replace(/\n{3,}/g, "\n\n")))
      .join("")
      .trim();
  }

  function exportChat() {
    const users = findPromptEntries().map((entry) => entry.element);
    let replies = [];
    try {
      replies = Array.from(document.querySelectorAll(activeAdapter.aiExclude)).filter(
        (node) => !users.some((u) => u.contains(node) || node.contains(u)) && !node.closest(".ds-think-content"),
      );
    } catch (err) {
      replies = [];
    }
    replies = replies.filter((node) => !replies.some((other) => other !== node && other.contains(node)));
    const turns = [...users.map((el) => ({ el, who: "You" })), ...replies.map((el) => ({ el, who: "Assistant" }))].sort(
      (a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1),
    );
    if (!turns.length) return showToast("No messages found on this page");

    let previous = "";
    const parts = [`# ${document.title || "Chat"}`];
    turns.forEach(({ el, who }) => {
      const body = tidyMarkdown(toMarkdown(el));
      if (!body) return;
      if (who !== previous) parts.push(`## ${who}`);
      previous = who;
      parts.push(body);
    });
    const slug = (document.title || "chat").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
    triggerDownload(parts.join("\n\n") + "\n", (slug || "chat") + ".md", "text/markdown;charset=utf-8");
    showToast(replies.length ? "Chat exported" : "Exported your prompts only: no replies found");
  }

  // Reply-done alert
  //
  // A stop button alone is not proof that generation happened. We arm a run
  // only after a send action, then require assistant text to actually change.
  // Completion is accepted only after the stop control disappears and the
  // assistant output remains unchanged for the configured idle window.

  function getAssistantSnapshot() {
    if (!activeAdapter.aiExclude) return "";
    let nodes = [];
    try {
      nodes = Array.from(document.querySelectorAll(activeAdapter.aiExclude)).filter(
        (node) =>
          node instanceof HTMLElement &&
          node.isConnected &&
          !node.closest("#" + HOST_ID) &&
          !node.matches(THINKING_EXCLUDE) &&
          !node.closest(THINKING_EXCLUDE),
      );
    } catch (err) {
      return "";
    }
    const outermost = nodes.filter(
      (node, index) => !nodes.some((other, otherIndex) => otherIndex !== index && other.contains(node)),
    );
    return outermost
      .slice(-4)
      .map((node) => {
        const clone = node.cloneNode(true);
        clone.querySelectorAll(
          `${THINKING_EXCLUDE},button,[role="button"],svg,[aria-hidden="true"],.sr-only,.visually-hidden`,
        ).forEach((item) => item.remove());
        return (clone.textContent || "").replace(/\s+/g, " ").trim().slice(-5000);
      })
      .join("\u241e");
  }

  function isGenerating() {
    const candidates = document.querySelectorAll(
      "button,[role='button'],[data-testid='stop-button'],[aria-label*='Stop'],[title*='Stop']",
    );
    return Array.from(candidates).some((btn) => {
      if (!(btn instanceof HTMLElement) || btn.closest("#" + HOST_ID)) return false;
      const labels = [
        btn.getAttribute("aria-label") || "",
        btn.getAttribute("title") || "",
        btn.textContent || "",
      ];
      const testId = btn.getAttribute("data-testid") || "";
      const isStop =
        labels.some((label) => STOP_LABEL_RE.test(label.trim())) ||
        testId === "stop-button" ||
        /stop.*button/i.test(testId);
      if (!isStop || !btn.getClientRects().length) return false;
      const style = window.getComputedStyle(btn);
      return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || 1) > 0.05;
    });
  }

  function recordSendIntent() {
    const now = Date.now();
    lastSendAt = now;
    // Pointerdown, click, keydown and form-submit may all describe the same
    // single send. De-duplicate those events to avoid resetting the baseline.
    if (now - lastSendSignalAt < 850) return;
    lastSendSignalAt = now;
    clearAlertTitle();
    const baseline = getAssistantSnapshot();
    replyRun = {
      startedAt: now,
      baseline,
      lastSnapshot: baseline,
      lastActivityAt: 0,
      outputChanged: false,
      sawStop: false,
      shouldNotify: tools.alert,
    };
  }

  function beep() {
    if (!alertAudio) return;
    try {
      if (alertAudio.state === "suspended") alertAudio.resume();
      [660, 880].forEach((hz, i) => {
        const osc = alertAudio.createOscillator();
        const gain = alertAudio.createGain();
        const start = alertAudio.currentTime + i * 0.15;
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0.08, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
        osc.connect(gain).connect(alertAudio.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    } catch (err) {
      /* Audio is optional; generation detection must keep working without it. */
    }
  }

  function clearAlertTitle() {
    if (savedTitle === null) return;
    if (document.title.startsWith("✓ Reply ready · ")) {
      document.title = savedTitle;
    }
    savedTitle = null;
  }

  function notifyReplyReady() {
    if (!replyRun || !replyRun.shouldNotify || !tools.alert) return;
    const background = document.hidden || !document.hasFocus();
    if (tools.alertHiddenOnly && !background) return;

    if (tools.alertTitle) {
      clearAlertTitle();
      savedTitle = document.title;
      document.title = "✓ Reply ready · " + savedTitle;
    }
    if (tools.alertSound) beep();
  }

  function checkReply() {
    if (!replyRun) return;
    const now = Date.now();

    // Give up quietly if this send never produces an assistant response.
    if (now - replyRun.startedAt > MAX_PENDING_REPLY_MS) {
      replyRun = null;
      return;
    }

    const snapshot = getAssistantSnapshot();
    if (snapshot !== replyRun.lastSnapshot) {
      replyRun.lastSnapshot = snapshot;
      replyRun.outputChanged = snapshot !== replyRun.baseline;
      if (replyRun.outputChanged) replyRun.lastActivityAt = now;
    }

    const stopVisible = isGenerating();
    if (stopVisible) {
      replyRun.sawStop = true;
      return;
    }

    // No changed assistant output means no completed reply. This is what
    // prevents stale or decorative Stop buttons from causing "done" alerts.
    if (!replyRun.outputChanged || !replyRun.lastActivityAt) return;

    const idleFor = now - replyRun.lastActivityAt;
    if (idleFor < tools.alertIdleMs) return;

    notifyReplyReady();
    replyRun = null;
  }

  function initTools() {
    window.addEventListener("keydown", handleToolKeys, true);
    document.addEventListener("input", handleToolInput, true);
    document.addEventListener("click", (e) => {
      const btn = e.target instanceof Element ? e.target.closest("button,[role='button']") : null;
      if (!btn || btn.closest("#" + HOST_ID)) return;
      if (/send|submit/i.test(
        (btn.getAttribute("aria-label") || "") + " " +
        (btn.getAttribute("data-testid") || "") + " " +
        (btn.getAttribute("title") || "")
      )) recordSendIntent();
    }, true);
    document.addEventListener("submit", (e) => {
      const form = e.target;
      const composer = findComposer();
      if (form instanceof HTMLFormElement && composer && form.contains(composer)) recordSendIntent();
    }, true);
    window.addEventListener("focus", clearAlertTitle);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) clearAlertTitle();
    });
    document.addEventListener(
      "pointerdown",
      (e) => {
        // Browsers only allow sound after a click on the page
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!alertAudio && Ctor) alertAudio = new Ctor();
        else if (alertAudio && alertAudio.state === "suspended") alertAudio.resume();
        const path = e.composedPath();
        if (toolsPanel && !path.includes(toolsPanel) && !path.includes(dockEl)) closeTools();
        const btn = e.target instanceof Element ? e.target.closest("button,[role='button']") : null;
        if (btn && /send|submit/i.test(
          (btn.getAttribute("aria-label") || "") + " " +
          (btn.getAttribute("data-testid") || "") + " " +
          (btn.getAttribute("title") || "")
        )) recordSendIntent();
      },
      true,
    );
    window.setInterval(() => {
      if (!userState.enabled || !isSupportedRoute()) {
        replyRun = null;
        closeTools();
        closeSlash();
        hideDraftChip();
        return;
      }
      checkDraft();
      checkReply();
    }, 1000);
  }

  init();
  initTools();
})();
