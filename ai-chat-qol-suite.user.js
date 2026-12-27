// ==UserScript==
// @name         AI Chat QoL Suite
// @namespace    https://github.com/lushyDEE/userscripts
// @version      2.7.2
// @author       lushy
// @description  Prompt jump rail with wheel jump, full chat exporter, custom overlay scrollbar, prompt library (/), draft saver, reply-done alerts, auto-collapse dock, compact code blocks, fullscreen viewer, and themed paste-to-.txt uploader for AI chat sites.
// @license      MIT
// @noframes
// @match        https://chatgpt.com/*
// @match        https://www.chatgpt.com/*
// @match        https://chat.openai.com/*
// @match        https://claude.ai/*
// @match        https://gemini.google.com/*
// @match        https://aistudio.google.com/*
// @match        https://chat.deepseek.com/*
// @match        https://grok.com/*
// @match        https://x.com/i/grok*
// @match        https://www.perplexity.ai/*
// @match        https://perplexity.ai/*
// @match        https://venice.ai/*
// @match        https://copilot.microsoft.com/*
// @match        https://chat.mistral.ai/*
// @match        https://chat.qwen.ai/*
// @match        https://www.kimi.com/*
// @match        https://kimi.com/*
// @match        https://kimi.moonshot.cn/*
// @match        https://poe.com/*
// @match        https://www.poe.com/*
// @match        https://huggingface.co/chat/*
// @match        https://lmarena.ai/*
// @match        https://www.lmarena.ai/*
// @match        https://chat.lmsys.org/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  if (window.top !== window.self) return;

  const HOST_ID = "ai-qol-host";
  const PAGE_STYLE_ID = "ai-qol-page-style";
  if (document.getElementById(HOST_ID)) return;

  const SVG_NS = "http://www.w3.org/2000/svg";
  const STORAGE_PREFIX = "ai_qol_";
  const CODE_BAR_ATTR = "data-qol-bar";
  const CODE_CLAMP_ATTR = "data-qol-clamped";
  const HIDE_SB_CLASS = "ai-qol-no-sb";

  const EASE_OUT = "cubic-bezier(0.18, 1, 0.32, 1)";
  const EASE_SPRING = "cubic-bezier(0.24, 1.24, 0.38, 1)";
  const MAX_PREVIEW_CHARS = 160;
  const MAX_SEARCH_CHARS = 1200;
  const SCAN_DEBOUNCE_MS = 320;
  const FLASH_DURATION_MS = 1000;
  const TICK_ROW_HEIGHT = 13;
  const STREAM_IDLE_MS = 1350;
  const STREAM_POLL_MS = 180;
  const GUTTER_WRAP_LIMIT = 1200;
  const DRAFT_DEBOUNCE_MS = 350;
  const MAX_SAVED_DRAFTS = 35;
  const REPLY_POLL_MS = 320;
  const REPLY_STOP_IDLE_MS = 1100;
  const REPLY_IDLE_MS = 1800;
  const REPLY_ARM_TIMEOUT_MS = 18000;
  const WHEEL_STEP_THRESHOLD = 28;
  const WHEEL_COOLDOWN_MS = 95;
  const TITLE_PREFIX = "✓ Done · ";

  const ACCENTS = {
    blue:    { dark: "#60a5fa", light: "#2563eb", softD: "rgba(96,165,250,0.18)", softL: "rgba(37,99,235,0.12)" },
    emerald: { dark: "#34d399", light: "#059669", softD: "rgba(52,211,153,0.18)", softL: "rgba(5,150,105,0.12)" },
    violet:  { dark: "#a78bfa", light: "#7c3aed", softD: "rgba(167,139,250,0.18)", softL: "rgba(124,58,237,0.12)" },
    amber:   { dark: "#fbbf24", light: "#d97706", softD: "rgba(251,191,36,0.18)", softL: "rgba(217,119,6,0.13)" },
    rose:    { dark: "#fb7185", light: "#e11d48", softD: "rgba(251,113,133,0.18)", softL: "rgba(225,29,72,0.12)" },
    slate:   { dark: "#cbd5e1", light: "#334155", softD: "rgba(203,213,225,0.16)", softL: "rgba(51,65,85,0.12)" },
  };

  const LANG_EXT = {
    js: ".js", javascript: ".js", mjs: ".mjs", cjs: ".cjs", jsx: ".jsx",
    ts: ".ts", typescript: ".ts", tsx: ".tsx", py: ".py", python: ".py",
    html: ".html", htm: ".html", css: ".css", scss: ".scss", json: ".json",
    jsonc: ".json", md: ".md", markdown: ".md", sh: ".sh", bash: ".sh",
    zsh: ".sh", shell: ".sh", ps1: ".ps1", powershell: ".ps1", bat: ".bat",
    cmd: ".bat", lua: ".lua", luau: ".luau", gd: ".gd", gdscript: ".gd",
    kt: ".kt", kotlin: ".kt", java: ".java", c: ".c", h: ".h", cpp: ".cpp",
    cc: ".cpp", csharp: ".cs", cs: ".cs", go: ".go", golang: ".go",
    rs: ".rs", rust: ".rs", php: ".php", rb: ".rb", ruby: ".rb", sql: ".sql",
    xml: ".xml", svg: ".svg", yaml: ".yml", yml: ".yml", toml: ".toml",
    ini: ".ini", txt: ".txt", text: ".txt", plaintext: ".txt",
  };

  const IGNORE_LANG = new Set([
    "copy", "copied", "edit", "run", "download", "wrap", "expand", "collapse",
    "fullscreen", "full", "code", "codeblock", "use", "apply", "preview", "save", "share",
  ]);

  const THINKING_EXCLUDE = [
    ".ds-think-content",
    "[class*='think-content']",
    "[class*='thinking-content']",
    "[data-testid*='thinking']",
    "[data-testid*='thought']",
    ".model-thoughts",
    "model-thoughts",
    ".qwen-chat-thinking-status-card",
  ].join(",");

  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "SVG", "PATH", "CIRCLE", "RECT",
    "LINE", "POLYLINE", "POLYGON", "CANVAS", "VIDEO", "AUDIO", "IFRAME",
    "SELECT", "TEXTAREA", "INPUT",
  ]);

  const BLOCK_TAGS = new Set([
    "P", "DIV", "LI", "BR", "PRE", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "H6", "TR",
  ]);

  const ACTION_TESTID_RE = /copy|edit|action|retry|share|thumb|feedback|collapse|expand|toolbar|footer|header|avatar|icon/i;
  const ACTION_ARIA_RE = /^(copy|edit|retry|regenerate|more|share|show|hide|expand|collapse|download|delete|thumbs|good|bad|voice|speak|read|listen|save|fork|branch|pin|unpin|bookmark|report|flag|fullscreen|wrap)/i;
  const NON_GEN_STOP_RE = /voice|mic|microphone|dictat|record|read aloud|speak|listen|share|screen|video|call|camera/i;
  const STOP_LABEL_RE = /\bstop\b|stop generating|stop response|stop streaming|stop answering|stop model|停止生成|停止回答|hentikan/i;

  const SEND_BTN_SEL = [
    "button[data-testid='send-button']",
    "button[data-testid='fruitjuice-send-button']",
    "button[data-testid*='send' i]",
    "button[aria-label*='send' i]",
    "button[aria-label*='submit' i]",
    "button[type='submit']",
    "ms-run-button button:not(.stoppable)",
  ].join(",");

  const GENERIC_STOP_SEL = [
    "button[data-testid='stop-button']",
    "button[data-testid='fruitjuice-stop-button']",
    "button[data-testid*='stop' i]",
    "button[aria-label*='stop generating' i]",
    "button[aria-label*='stop response' i]",
    "button[aria-label*='stop streaming' i]",
    "button[aria-label*='stop answering' i]",
    "button[aria-label*='stop model' i]",
    "button[aria-label='Stop' i]",
    "button[aria-label*='停止生成']",
    "button[aria-label*='停止回答']",
    "button[aria-label*='hentikan' i]",
    "button[title*='stop generating' i]",
    "button[title*='stop response' i]",
    "button[title='Stop' i]",
    ".stop-button",
    "button.stop-generating",
    "ms-run-button button.stoppable",
  ].join(",");

  const STREAMING_SEL = [
    ".result-streaming",
    "[data-streaming='true']",
    "[data-is-streaming='true']",
    "[data-message-author-role='assistant'][aria-busy='true']",
    "model-response [aria-busy='true']",
    ".ds-loading",
    ".typing-indicator",
    ".streaming-animation",
  ].join(",");

  const ICONS = {
    rail: ["M4 6h10", "M4 12h16", "M4 18h7", "M19 4v16"],
    txt: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"],
    code: ["M16 18l6-6-6-6", "M8 6l-6 6 6 6"],
    library: ["M4 19.5A2.5 2.5 0 0 1 6.5 17H20", "M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"],
    export: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"],
    settings: [
      "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
    ],
    plus: ["M12 5v14", "M5 12h14"],
    edit: ["M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7", "M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"],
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
    refresh: ["M23 4v6h-6", "M1 20v-6h6", "M3.51 9a9 9 0 0 1 14.85-3.36L23 10", "M20.49 15a9 9 0 0 1-14.85 3.36L1 14"],
  };

  const DEFAULT_PROMPTS = [
    {
      id: "starter-summarize",
      title: "Summarize briefly",
      content: "Summarize the following clearly in 5 concise bullet points:\n\n",
    },
    {
      id: "starter-fixcode",
      title: "Fix & explain code",
      content: "Find the bugs in this code, fix them, and briefly explain what was wrong:\n\n",
    },
    {
      id: "starter-explain",
      title: "Explain simply",
      content: "Explain this in simple words with one everyday example:\n\n",
    },
    {
      id: "starter-proofread",
      title: "Fix grammar & spelling",
      content: "Fix the grammar and spelling. Keep my meaning and tone, and return only the corrected text:\n\n",
    },
    {
      id: "starter-rewrite",
      title: "Make it clearer",
      content: "Rewrite this to be clearer and shorter without losing any important points:\n\n",
    },
    {
      id: "starter-reply",
      title: "Write a reply",
      content: "Write a short, friendly reply to this message:\n\n",
    },
    {
      id: "starter-translate",
      title: "Translate to English",
      content: "Translate this into natural English:\n\n",
    },
    {
      id: "starter-debug",
      title: "Debug an error",
      content: "I get this error. Explain the likely cause and how to fix it.\n\nError:\n\nCode:\n",
    },
    {
      id: "starter-review",
      title: "Review my code",
      content: "Review this code for bugs, security problems and readability. List the most important issues first:\n\n",
    },
    {
      id: "starter-brainstorm",
      title: "Brainstorm ideas",
      content: "Give me 10 varied ideas for the following, then pick the best 3 and say why:\n\n",
    },
    {
      id: "starter-plan",
      title: "Make a step-by-step plan",
      content: "Make a practical step-by-step plan for this goal. Keep each step small and clear:\n\n",
    },
    {
      id: "starter-compare",
      title: "Compare options",
      content: "Compare these options in a table with pros and cons, then recommend one:\n\n",
    },
    {
      id: "starter-study",
      title: "Quiz me",
      content: "Quiz me on this topic one question at a time, and correct me after each answer:\n\n",
    },
    {
      id: "starter-check",
      title: "Challenge my idea",
      content: "Be honest: what are the weak points in this idea, and how could I improve it?\n\n",
    },
  ];

  const SITE_ADAPTERS = [
    {
      name: "chatgpt",
      match: (h) => h === "chatgpt.com" || h === "www.chatgpt.com" || h === "chat.openai.com",
      promptSel: "[data-message-author-role='user'],li[data-message-role='user'],article[data-turn='user']",
      textSel: ".whitespace-pre-wrap,[data-multiline='true']",
      aiSel: "[data-message-author-role='assistant'],li[data-message-role='assistant'],article[data-turn='assistant']",
      aiExclude: "[data-message-author-role='assistant'],li[data-message-role='assistant'],article[data-turn='assistant']",
      turnSel: "article[data-testid^='conversation-turn-'],[data-message-author-role],li[data-message-role]",
      stopSel: "button[data-testid='stop-button'],button[aria-label*='stop streaming' i],button[aria-label*='stop generating' i],button[aria-label*='stop response' i]",
    },
    {
      name: "claude",
      match: (h) => h === "claude.ai",
      promptSel: "[data-testid='user-message'],.font-user-message",
      textSel: ".whitespace-pre-wrap,p",
      aiSel: "[data-testid='assistant-message'],.font-claude-response,.font-claude-message",
      aiExclude: "[data-testid='assistant-message'],.font-claude-response,.font-claude-message",
      stopSel: "button[aria-label*='stop response' i],button[aria-label*='stop generating' i]",
    },
    {
      name: "gemini",
      match: (h) => h === "gemini.google.com",
      promptSel: "user-query,user-query-content",
      textSel: ".query-text,[data-test-id='query-text'],.query-text-line",
      aiSel: "model-response,response-container .model-response-text",
      aiExclude: "model-response,response-container,.model-response-text",
      stopSel: "button[aria-label*='Stop response' i],button.stop",
    },
    {
      name: "aistudio",
      match: (h) => h === "aistudio.google.com",
      promptSel: "ms-chat-turn .chat-turn-container.user,ms-chat-turn:has([data-turn-role='User'])",
      textSel: ".user-prompt-container,.turn-content",
      aiSel: "ms-chat-turn .chat-turn-container.model,ms-chat-turn:has([data-turn-role='Model'])",
      aiExclude: ".chat-turn-container.model,[data-turn-role='Model']",
      stopSel: "ms-run-button button.stoppable,button[aria-label*='Stop' i]",
    },
    {
      name: "deepseek",
      match: (h) => h === "chat.deepseek.com",
      promptSel: ".ds-message",
      textSel: ".ds-collapsible-text",
      aiSel: ".ds-assistant-message-main-content,.ds-markdown",
      aiExclude: ".ds-assistant-message-main-content,.ds-markdown,.ds-think-content",
      filter: (n) =>
        !n.querySelector(".ds-assistant-message-main-content,.ds-markdown,.ds-think-content") &&
        !n.closest(".ds-assistant-message-main-content,.ds-think-content"),
      stopSel: "",
    },
    {
      name: "grok",
      match: (h) => h === "grok.com",
      promptSel: "[data-user-message-bubble],[class*='items-end'] .message-bubble",
      textSel: ".whitespace-pre-wrap,p",
      aiSel: "[data-markdown-text-style='assistant-message'],.response-content-markdown",
      aiExclude: "[data-markdown-text-style='assistant-message'],.response-content-markdown",
      stopSel: "button[aria-label*='stop model response' i],button[aria-label*='stop' i]",
    },
    {
      name: "x-grok",
      match: (h) => h === "x.com" || h === "www.x.com",
      routeCheck: () => window.location.pathname.startsWith("/i/grok"),
      promptSel: ".message-bubble",
      textSel: "",
      aiSel: ".response-content-markdown",
      aiExclude: ".response-content-markdown",
      filter: (n) =>
        !n.querySelector(".response-content-markdown") &&
        !n.closest("[class*='items-start']") &&
        Boolean(n.closest("[class*='items-end']")),
      stopSel: "button[aria-label*='stop model response' i],button[aria-label*='stop' i]",
    },
    {
      name: "perplexity",
      match: (h) => h === "www.perplexity.ai" || h === "perplexity.ai",
      promptSel: "div.group\\/title,[data-testid='query-text'],h1.group\\/query",
      textSel: "",
      aiSel: ".prose,[data-testid='answer-content']",
      aiExclude: ".prose,[data-testid='answer-content']",
      stopSel: "button[aria-label*='stop' i]",
    },
    {
      name: "venice",
      match: (h) => h === "venice.ai",
      promptSel: "[data-testid='user-message'],[data-role='user']",
      textSel: "",
      aiSel: "[data-testid='text-chat-message'],.assistant,[data-role='assistant']",
      aiExclude: "[data-testid='text-chat-message'],.assistant,[data-role='assistant']",
      stopSel: "button[aria-label*='stop' i]",
    },
    {
      name: "copilot",
      match: (h) => h === "copilot.microsoft.com",
      promptSel: "div[data-testid='send_message'],[data-content='user-message']",
      textSel: "",
      aiSel: "[data-testid='ai-message'],[data-content='ai-message']",
      aiExclude: "[data-testid='ai-message'],[data-content='ai-message']",
      stopSel: "button[aria-label*='stop' i]",
    },
    {
      name: "mistral",
      match: (h) => h === "chat.mistral.ai",
      promptSel: "[data-message-author-role='user']",
      textSel: "",
      aiSel: "[data-message-author-role='assistant']",
      aiExclude: "[data-message-author-role='assistant']",
      stopSel: "button[aria-label*='stop' i]",
    },
    {
      name: "qwen",
      match: (h) => h === "chat.qwen.ai",
      promptSel: ".qwen-chat-message-user,.user-message-content",
      textSel: ".user-message-content",
      aiSel: ".qwen-chat-message-assistant,.response-message-content",
      aiExclude: ".qwen-chat-message-assistant,.response-message-content,.qwen-chat-thinking-status-card-title-text",
      stopSel: ".stop-button,button[aria-label*='stop' i]",
    },
    {
      name: "kimi",
      match: (h) => h === "www.kimi.com" || h === "kimi.com" || h === "kimi.moonshot.cn",
      promptSel: ".segment-user,[data-role='user'],[class*='user-content']",
      textSel: "",
      aiSel: ".segment-assistant,[data-role='assistant']",
      aiExclude: ".segment-assistant,[data-role='assistant'],[class*='markdown']",
      stopSel: "button[aria-label*='stop' i]",
    },
    {
      name: "poe",
      match: (h) => h === "poe.com" || h === "www.poe.com",
      promptSel: "[class*='ChatMessage_rightSideMessageWrapper'],[class*='rightSideMessage']",
      textSel: "",
      aiSel: "[class*='Markdown_markdownContainer'],[class*='leftSideMessage']",
      aiExclude: "[class*='Markdown_markdownContainer'],[class*='leftSideMessage']",
      stopSel: "button[aria-label*='stop' i]",
    },
    {
      name: "huggingchat",
      match: (h) => h === "huggingface.co",
      routeCheck: () => window.location.pathname.startsWith("/chat"),
      promptSel: "[data-role='user'],[data-message-role='user'],[class*='self-end'] [class*='rounded']",
      textSel: "",
      aiSel: "[data-role='assistant'],[data-message-role='assistant']",
      aiExclude: "[data-role='assistant'],[data-message-role='assistant']",
      stopSel: "button[aria-label*='stop' i]",
    },
    {
      name: "lmarena",
      match: (h) => h === "lmarena.ai" || h === "www.lmarena.ai" || h === "chat.lmsys.org",
      promptSel: "[data-role='user'],.message.user,.message-wrap .user",
      textSel: "",
      aiSel: "[data-role='assistant'],.message.assistant,.message-wrap .bot",
      aiExclude: "[data-role='assistant'],.message.assistant,.message-wrap .bot",
      stopSel: "button[aria-label*='stop' i]",
    },
  ];

  const adapter = SITE_ADAPTERS.find((a) => a.match(window.location.hostname.toLowerCase()));
  if (!adapter) return;

  const isSupportedRoute = () => (typeof adapter.routeCheck === "function" ? adapter.routeCheck() : true);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const isMobile = () => window.innerWidth <= 680;

  // -------------------- Storage & Settings --------------------

  const DEFAULTS = {
    enabled: true,
    side: "right",
    collapsed: false,
    dockAutoCollapse: false,
    dockAutoCollapseDelay: 4,  // seconds: 2 | 4 | 6 | 10 | 15
    dockTopPct: 50,            // 20 - 80
    dockScale: "normal",       // compact | normal | large
    dockOpacity: "balanced",   // subtle | balanced | solid
    panelBlur: "soft",         // off | soft | strong
    themeMode: "auto",         // auto | dark | light
    accentColor: "blue",       // blue | emerald | violet | amber | rose | slate
    animations: true,
    customScrollbar: true,
    sbAutoHide: false,
    sbExpandedWidth: 8,        // 6 | 8 | 10
    compactCode: true,
    compactHeight: 220,        // 180 | 220 | 280 | 360
    minCodeLines: 10,          // 4 | 8 | 10 | 16 | 24
    viewerWrap: false,
    viewerLineNums: true,
    railWheelJump: true,
    railWheelInvert: false,
    railFlash: true,
    railSmooth: true,
    slashTrigger: true,
    draftSaver: true,
    replyAlertSound: true,
    replyAlertAlways: false,
    replyAlertTone: "soft",    // soft | bell | ping | chime
    replyAlertVolume: 0.11,    // 0.03 - 0.25
    replyAlertTitle: true,
    exportIncludeMeta: true,
    exportIncludeThoughts: false,
    exportUseChatGptApi: true,
    txtDefaultName: "",
  };

  function getStore(key, fallback) {
    try {
      if (typeof GM_getValue === "function") return GM_getValue(STORAGE_PREFIX + key, fallback);
    } catch (_) {}
    try {
      const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function setStore(key, val) {
    try {
      if (typeof GM_setValue === "function") {
        GM_setValue(STORAGE_PREFIX + key, val);
        return;
      }
    } catch (_) {}
    try {
      window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(val));
    } catch (_) {}
  }

  const cfg = {};
  Object.keys(DEFAULTS).forEach((k) => {
    const raw = getStore(k, DEFAULTS[k]);
    cfg[k] = typeof DEFAULTS[k] === "boolean"
      ? (typeof raw === "boolean" ? raw : DEFAULTS[k])
      : typeof DEFAULTS[k] === "number"
        ? (Number.isFinite(Number(raw)) ? Number(raw) : DEFAULTS[k])
        : (raw === null || raw === undefined ? DEFAULTS[k] : raw);
  });

  if (cfg.side !== "left" && cfg.side !== "right") cfg.side = "right";
  if (!ACCENTS[cfg.accentColor]) cfg.accentColor = "blue";
  cfg.dockTopPct = clamp(cfg.dockTopPct, 20, 80);

  function saveCfg(key, val) {
    cfg[key] = val;
    setStore(key, val);
  }

  function loadPrompts() {
    const saved = getStore("prompts", null);
    return Array.isArray(saved) ? saved : DEFAULT_PROMPTS.map((p) => Object.assign({}, p));
  }

  let savedPrompts = loadPrompts();
  const sysReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const noMotion = () => !cfg.animations || sysReducedMotion();
  const compactHeightPx = () => (isMobile() ? Math.min(cfg.compactHeight, 200) : cfg.compactHeight);

  // -------------------- Theme Detection --------------------

  function parseRgba(str) {
    if (!str) return null;
    const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/i);
    if (!m) return null;
    const aRaw = m[4];
    const alpha = aRaw === undefined ? 1 : (aRaw.endsWith("%") ? parseFloat(aRaw) / 100 : parseFloat(aRaw));
    return { r: parseFloat(m[1]), g: parseFloat(m[2]), b: parseFloat(m[3]), a: alpha };
  }

  const lum = (rgb) => 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;
  const rgba = (rgb, a) => `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)},${Math.round(rgb.b)}, ${a})`; const mix = (c1, c2, t) => ({ r: c1.r + (c2.r - c1.r) * t, g: c1.g + (c2.g - c1.g) * t, b: c1.b + (c2.b - c1.b) * t, a: 1, });  function classifyBg(str) { if (!str || str === "transparent") return null; const rgb = parseRgba(str); if (rgb) return rgb.a > 0.25 ? (lum(rgb) < 130 ? "dark" : "light") : null; const ok = str.match(/okl(?:ch|ab)\(\s*([\d.]+)(%?)[^/)]*(?:\/\s*([\d.]+%?))?\s*\)/i); if (ok) { const aRaw = ok[3]; const alpha = aRaw === undefined ? 1 : (aRaw.endsWith("%") ? parseFloat(aRaw) / 100 : parseFloat(aRaw)); if (alpha <= 0.25) return null; const l = ok[2] === "%" ? parseFloat(ok[1]) / 100 : parseFloat(ok[1]); return l < 0.55 ? "dark" : "light"; } const sr = str.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/i); if (sr) { const aRaw = sr[4]; const alpha = aRaw === undefined ? 1 : (aRaw.endsWith("%") ? parseFloat(aRaw) / 100 : parseFloat(aRaw)); if (alpha <= 0.25) return null; return 0.2126 * parseFloat(sr[1]) + 0.7152 * parseFloat(sr[2]) + 0.0722 * parseFloat(sr[3]) < 0.5 ? "dark" : "light"; } return null; }  let currentTheme = "dark";  function detectTheme() { if (cfg.themeMode === "dark" || cfg.themeMode === "light") return cfg.themeMode; const html = document.documentElement; if (html) { if (html.classList.contains("dark")) return "dark"; if (html.classList.contains("light")) return "light"; const attr = ( html.getAttribute("data-theme") || html.getAttribute("data-color-mode") || (document.body && document.body.getAttribute("data-theme")) || "" ).toLowerCase(); if (attr.includes("dark")) return "dark"; if (attr.includes("light")) return "light"; const cs = (window.getComputedStyle(html).colorScheme || "").toLowerCase(); if (cs === "dark" || cs === "only dark") return "dark"; if (cs === "light" || cs === "only light") return "light"; } const probes = [document.body, document.documentElement, document.querySelector("main")]; for (let i = 0; i < probes.length; i += 1) { if (!probes[i]) continue; const mode = classifyBg(window.getComputedStyle(probes[i]).backgroundColor); if (mode) return mode; } return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; }  function getPalette() { const isDark = currentTheme === "dark"; const ac = ACCENTS[cfg.accentColor] || ACCENTS.blue; const accent = isDark ? ac.dark : ac.light; const accentSoft = isDark ? ac.softD : ac.softL; if (isDark) { return { isDark: true, surface: "rgba(18, 20, 27, 0.88)", surfaceSolid: "rgba(15, 17, 23, 0.97)", border: "rgba(255, 255, 255, 0.12)", divider: "rgba(255, 255, 255, 0.09)", shadow: "0 12px 32px rgba(0, 0, 0, 0.44)", text: "#f1f5f9", muted: "#94a3b8", accent, accentSoft, accentText: accent, accentGlow: `0 0 9px ${accentSoft.replace(/0\.\d+\)$/, "0.65)")}`, tickIdle: "rgba(226, 232, 240, 0.28)", tickNear: "rgba(241, 245, 249, 0.62)", tickHover: "#f8fafc", btnBg: "rgba(255, 255, 255, 0.07)", btnHover: "rgba(255, 255, 255, 0.13)", primaryBg: "#f1f5f9", primaryText: "#0b0f17", inputBg: "rgba(8, 10, 15, 0.9)", rowActive: accentSoft, rowHover: "rgba(255, 255, 255, 0.08)", live: "#34d399", liveSoft: "rgba(52, 211, 153, 0.16)", danger: "#f87171", dangerSoft: "rgba(248, 113, 113, 0.16)", viewerBg: "#0d1017", viewerHeader: "#131722", gutterBg: "#10141e", gutterText: "#64748b", sbIdle: "rgba(203, 213, 225, 0.34)", sbActive: accent, sbHover: "rgba(241, 245, 249, 0.78)", }; } return { isDark: false, surface: "rgba(255, 255, 255, 0.91)", surfaceSolid: "rgba(255, 255, 255, 0.98)", border: "rgba(15, 23, 42, 0.12)", divider: "rgba(15, 23, 42, 0.09)", shadow: "0 12px 30px rgba(15, 23, 42, 0.14)", text: "#0f172a", muted: "#64748b", accent, accentSoft, accentText: accent, accentGlow: `0 0 8px ${accentSoft.replace(/0\.\d+\)$/, "0.48)")}`, tickIdle: "rgba(15, 23, 42, 0.24)", tickNear: "rgba(15, 23, 42, 0.56)", tickHover: "#0f172a", btnBg: "rgba(15, 23, 42, 0.055)", btnHover: "rgba(15, 23, 42, 0.11)", primaryBg: "#0f172a", primaryText: "#f8fafc", inputBg: "rgba(241, 245, 249, 0.95)", rowActive: accentSoft, rowHover: "rgba(15, 23, 42, 0.055)", live: "#059669", liveSoft: "rgba(5, 150, 105, 0.12)", danger: "#dc2626", dangerSoft: "rgba(220, 38, 38, 0.12)", viewerBg: "#f8fafc", viewerHeader: "#f1f5f9", gutterBg: "#edf2f7", gutterText: "#64748b", sbIdle: "rgba(15, 23, 42, 0.28)", sbActive: accent, sbHover: "rgba(15, 23, 42, 0.68)", }; }

  // -------------------- DOM & Animation Helpers --------------------

  function el(tag, cls, text) { const node = document.createElement(tag); if (cls) node.className = cls; if (typeof text === "string") node.textContent = text; return node; }  function setCss(node, rules) { if (!node || !rules) return node; const list = rules.split(";"); for (let i = 0; i < list.length; i += 1) { const part = list[i].trim(); if (!part) continue; const idx = part.indexOf(":"); if (idx < 0) continue; const prop = part.slice(0, idx).trim(); let val = part.slice(idx + 1).trim(); let prio = ""; if (val.endsWith("!important")) { val = val.slice(0, -10).trim(); prio = "important"; } node.style.setProperty(prop, val, prio); } return node; }  function setSvgPaths(svg, paths) { while (svg.firstChild) svg.removeChild(svg.firstChild); for (let i = 0; i < paths.length; i += 1) { const p = document.createElementNS(SVG_NS, "path"); p.setAttribute("d", paths[i]); svg.appendChild(p); } }  function icon(paths, size, stroke) { const svg = document.createElementNS(SVG_NS, "svg"); svg.setAttribute("width", String(size || 14)); svg.setAttribute("height", String(size || 14)); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", String(stroke || 1.85)); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true"); svg.style.cssText = "display:block;flex-shrink:0;pointer-events:none"; setSvgPaths(svg, paths); return svg; }  function animate(node, frames, opts) { if (!node || noMotion() || typeof node.animate !== "function") return null; try { return node.animate(frames, opts.delay ? Object.assign({ fill: "backwards" }, opts) : opts); } catch (_) { return null; } }  function animateOut(node, frames, opts, done) { if (node._exitAnim) { node._exitAnim.cancel(); node._exitAnim = null; } const anim = animate(node, frames, Object.assign({ fill: "forwards" }, opts)); if (!anim) { done(); return; } node._exitAnim = anim; anim.onfinish = () => { node._exitAnim = null; done(); anim.cancel(); }; }  function addPress(btn, scale) { const up = () => btn.style.removeProperty("transform"); btn.addEventListener("pointerdown", () => btn.style.setProperty("transform", `scale(${scale})`));
    ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => btn.addEventListener(ev, up));
  }

  function randomToken(n) {
    const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
    let s = "";
    for (let i = 0; i < n; i += 1) s += abc.charAt(Math.floor(Math.random() * abc.length));
    return s;
  }

  function sanitizeFilename(raw, ext) {
    let s = String(raw || "")
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^\.+|[.\-\s]+$/g, "")
      .slice(0, 80);
    if (!s) return "";
    if (ext && !s.toLowerCase().endsWith(ext.toLowerCase())) s += ext;
    return s;
  }

  function formatBytes(n) {
    return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(2) + " MB";
  }

  function triggerDownload(content, filename, mime) {
    const url = URL.createObjectURL(new Blob([content], { type: mime || "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function copyText(text) {
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (_) {}
      ta.remove();
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    fallback();
    return Promise.resolve();
  }

  // -------------------- Runtime State --------------------

  let hostEl, shadowRoot, shadowStyleEl, pageStyleEl;
  let dockEl, handleBtn, handleIcon, handleDot, handlePulseAnim;
  let railBtn, libraryBtn, txtBtn, txtDot, exportBtn, codeBtn, settingsBtn, collapseBtn;
  let railPanel, counterPill, prevBtn, ticksBox, nextBtn, searchBtn;
  let previewCard, previewBadge, previewStatus, previewMeta, previewText;
  let listPopover, listTitle, listInput, listBody;
  let libraryPanel, libSearchInput, libFormBox, libTitleInput, libContentInput, libSaveBtn, libCancelBtn, libListBody;
  let txtPanel, txtNameInput, txtMetaBadge, txtArea, txtAttachBtn, txtDownloadBtn, txtCopyBtn, txtClearBtn, txtRandBtn, txtDragChip, txtDragLabel, txtStatus;
  let exportPanel, exportCountEl, exportProgressEl, exportScanBtn, exportCancelBtn;
  let settingsPanel, settingsBody;
  let slashMenu, toastEl, flashEl;
  let viewerEl, viewerHeader, viewerLangBadge, viewerLivePill, viewerLiveDot, viewerMeta;
  let viewerWrapBtn, viewerLinesBtn, viewerCopyBtn, viewerSaveBtn, viewerTxtBtn, viewerCloseBtn, viewerBody;

  let railOpen = false, listOpen = false, libraryOpen = false, txtOpen = false, exportOpen = false, settingsOpen = false, slashOpen = false;
  let dockHovered = false, dockIdleTimer = 0, previewVisible = false, previewAutoHideTimer = 0;
  let lastUrl = window.location.href;
  let scanTimer = 0, streamTimer = 0, activeRaf = 0, flashRaf = 0, resizeRaf = 0, toastTimer = 0;
  let observer = null, rootObserver = null, scrollTargetRef = null;

  let prompts = [];
  let lastPromptSig = "";
  let activeIndex = -1;
  let hoveredIndex = -1;
  let tickNodes = [];
  let filteredRows = [];
  let listFocusIdx = 0;
  let isScrubbing = false;
  let scrubPointerId = null;
  let wheelDeltaAcc = 0;
  let lastWheelJumpMs = 0;
  let flashTarget = null;
  let flashStartMs = 0;

  const codeStateMap = new WeakMap();
  const codeStates = new Set();
  let viewerState = null, viewerRenderedText = "", viewerAutoFollow = true, viewerPulseAnim = null;
  let viewerPushedHistory = false, ignorePopState = false, savedBodyOverflow = "";

  let preparedFile = null;
  let draftSaveTimer = 0, lastRestoredUrl = "";
  let slashMatches = [], slashRows = [], slashQuery = "", slashFocusIdx = 0, slashRangeStart = -1, slashRangeEnd = -1, slashComposerRef = null;
  let editingPromptId = null;

  // Export state
  let exportCache = null;
  let exportAbort = false;
  let exportScanning = false;

  // Audio & reply detection state
  let audioCtx = null;
  let replyPhase = "idle"; // idle | armed | generating
  let replyArmedAt = 0, replyLastChangeAt = 0, replyLastRealChangeAt = 0;
  let replySawStop = false, replySawGrowth = false;
  let replyBaseSig = "", replyLastSig = "", replyDoneSig = "";
  let replyTimer = 0, replySuppressUntil = Date.now() + 2600;
  let origTitle = document.title, titleAlertActive = false;

  // Overlay scrollbars
  const overlayScrollbars = [];
  let pageScrollbar = null;
  let codeScrollbar = null;
  let hoveredCodeTarget = null;

  const settingsSyncFns = [];

  const sideDir = () => (cfg.side === "left" ? -1 : 1);
  const hasOpenPanel = () => railOpen || listOpen || libraryOpen || txtOpen || exportOpen || settingsOpen || isScrubbing;

  // -------------------- Auto-Collapse Idle Timer --------------------

  function clearDockIdleTimer() {
    if (dockIdleTimer) {
      window.clearTimeout(dockIdleTimer);
      dockIdleTimer = 0;
    }
  }

  function scheduleDockAutoCollapse() {
    clearDockIdleTimer();
    if (!cfg.enabled || !cfg.dockAutoCollapse || cfg.collapsed || !isSupportedRoute()) return;
    if (dockHovered || hasOpenPanel()) return;
    const ms = clamp(cfg.dockAutoCollapseDelay || 4, 2, 30) * 1000;
    dockIdleTimer = window.setTimeout(() => {
      dockIdleTimer = 0;
      if (cfg.dockAutoCollapse && !cfg.collapsed && !dockHovered && !hasOpenPanel()) {
        setDockCollapsed(true, true);
      }
    }, ms);
  }

  // -------------------- Shadow DOM CSS --------------------

  function buildShadowCss() {
    return `
      :host {
        position: fixed !important;
        inset: 0 !important;
        width: auto !important;
        height: auto !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        background: transparent !important;
        pointer-events: none !important;
        z-index: 2147483647 !important;
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
        transform: none !important;
        filter: none !important;
        overflow: visible !important;
        direction: ltr !important;
        font-size: 16px !important;
        line-height: normal !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        -webkit-tap-highlight-color: transparent;
      }
      *, *::before, *::after { box-sizing: border-box; }
      .qol-no-sb { scrollbar-width: none !important; -ms-overflow-style: none !important; }
      .qol-no-sb::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }

      .qol-handle {
        position: fixed; top: var(--qol-dock-top, 50%); transform: translateY(-50%);
        display: none; align-items: center; justify-content: center;
        width: 24px; height: 54px; padding: 0; cursor: pointer;
        pointer-events: auto; opacity: 0.92; z-index: 3;
        background: var(--qol-surface); border: 1px solid var(--qol-border);
        box-shadow: var(--qol-shadow); color: var(--qol-text);
        backdrop-filter: var(--qol-blur, blur(14px)); -webkit-backdrop-filter: var(--qol-blur, blur(14px));
        transition: transform 180ms ${EASE_OUT}, opacity 160ms ease;
      }
      .qol-handle[data-side="right"] { right: 0; border-right: none; border-radius: 12px 0 0 12px; }
      .qol-handle[data-side="left"]  { left: 0;  border-left: none;  border-radius: 0 12px 12px 0; }
      .qol-handle:hover { opacity: 1; }
      .qol-handle[data-side="right"]:hover { transform: translateY(-50%) translateX(-3px); }
      .qol-handle[data-side="left"]:hover  { transform: translateY(-50%) translateX(3px); }
      .qol-dot {
        position: absolute; top: 6px; left: 50%; transform: translateX(-50%);
        width: 5px; height: 5px; border-radius: 50%; display: none;
        background: var(--qol-accent); pointer-events: none;
      }

      .qol-dock {
        position: fixed; top: var(--qol-dock-top, 50%); transform: translateY(-50%);
        display: none; flex-direction: column; align-items: center;
        gap: var(--qol-dock-gap, 4px);
        padding: var(--qol-dock-pad, 6px 4px);
        border-radius: 14px; z-index: 3;
        pointer-events: auto; user-select: none;
        background: var(--qol-surface); border: 1px solid var(--qol-border);
        box-shadow: var(--qol-shadow); color: var(--qol-muted);
        backdrop-filter: var(--qol-blur, blur(16px)); -webkit-backdrop-filter: var(--qol-blur, blur(16px));
        transition: opacity 180ms ease;
      }
      .qol-dock[data-side="right"] { right: 16px; left: auto; }
      .qol-dock[data-side="left"]  { left: 16px; right: auto; }
      @media (max-width: 680px) {
        .qol-dock[data-side="right"] { right: 12px; }
        .qol-dock[data-side="left"]  { left: 12px; }
      }

      .qol-icon-btn {
        position: relative; display: flex; align-items: center; justify-content: center;
        width: var(--qol-btn-size, 28px); height: var(--qol-btn-size, 28px);
        padding: 0; border: none; border-radius: 8px;
        background: transparent; color: var(--qol-muted); cursor: pointer;
        transition: background-color 140ms ease, color 140ms ease, transform 110ms ease;
      }
      .qol-icon-btn:hover { background: var(--qol-btn-hover); color: var(--qol-text); }
      .qol-icon-btn.is-active { background: var(--qol-accent-soft); color: var(--qol-accent-text); }
      .qol-txt-dot {
        position: absolute; top: 4px; right: 4px; width: 5px; height: 5px;
        border-radius: 50%; background: var(--qol-accent); display: none; pointer-events: none;
      }

      .qol-rail {
        position: fixed; top: var(--qol-dock-top, 50%); transform: translateY(-50%);
        display: none; flex-direction: column; align-items: center; gap: 3px;
        padding: 7px 3px; border-radius: 14px; z-index: 4; width: 42px;
        pointer-events: auto; user-select: none;
        background: var(--qol-surface); border: 1px solid var(--qol-border);
        box-shadow: var(--qol-shadow); color: var(--qol-muted);
        backdrop-filter: var(--qol-blur, blur(16px)); -webkit-backdrop-filter: var(--qol-blur, blur(16px));
      }
      .qol-counter {
        font-size: 10px; font-weight: 700; font-variant-numeric: tabular-nums;
        letter-spacing: -0.02em; line-height: 1.1; padding: 1px 2px;
        color: var(--qol-muted); text-align: center;
      }
      .qol-ticks {
        display: flex; flex-direction: column; align-items: stretch;
        max-height: 48vh; overflow-y: auto; overflow-x: hidden;
        width: 36px; padding: 3px 0; touch-action: none;
      }
      .qol-tick-row {
        display: flex; align-items: center; width: 100%; height: ${TICK_ROW_HEIGHT}px;
        cursor: pointer; flex-shrink: 0;
      }
      .qol-tick-bar {
        border-radius: 999px; pointer-events: none;
        transition: width 140ms ${EASE_SPRING}, height 120ms ease, background-color 120ms ease, box-shadow 140ms ease, opacity 120ms ease;
      }

      .qol-preview {
        position: fixed; top: 0; left: 0; display: none; opacity: 0; z-index: 5;
        min-width: 196px; max-width: min(276px, calc(100vw - 108px));
        padding: 9px 11px; border-radius: 12px; pointer-events: none;
        background: var(--qol-surface-solid); border: 1px solid var(--qol-border);
        box-shadow: var(--qol-shadow); color: var(--qol-text);
        backdrop-filter: var(--qol-blur, blur(16px)); -webkit-backdrop-filter: var(--qol-blur, blur(16px));
        will-change: transform, opacity;
      }
      .qol-preview-head { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; font-size: 10.5px; line-height: 1; }
      .qol-badge {
        padding: 2px 6px; border-radius: 999px; font-weight: 700; font-size: 10.5px;
        font-variant-numeric: tabular-nums; background: var(--qol-accent-soft); color: var(--qol-accent-text);
        white-space: nowrap; flex-shrink: 0;
      }
      .qol-preview-status { font-weight: 650; color: var(--qol-accent); display: none; }
      .qol-preview-meta { margin-left: auto; color: var(--qol-muted); font-variant-numeric: tabular-nums; }
      .qol-preview-text {
        font-size: 12.5px; line-height: 1.42; word-break: break-word;
        display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
      }

      .qol-panel {
        position: fixed; display: none; flex-direction: column; gap: 9px;
        padding: 12px; border-radius: 14px; z-index: 6; pointer-events: auto;
        background: var(--qol-surface-solid); border: 1px solid var(--qol-border);
        box-shadow: var(--qol-shadow); color: var(--qol-text);
        backdrop-filter: var(--qol-blur, blur(18px)); -webkit-backdrop-filter: var(--qol-blur, blur(18px));
        overflow: hidden;
      }
      .qol-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
      .qol-panel-title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
      .qol-head-icon {
        display: flex; align-items: center; justify-content: center;
        width: 26px; height: 26px; border-radius: 8px; flex-shrink: 0;
        background: var(--qol-accent-soft); color: var(--qol-accent-text);
      }
      .qol-panel-title { font-size: 13px; font-weight: 650; letter-spacing: -0.01em; color: var(--qol-text); }
      .qol-scroll-area { position: relative; display: flex; flex-direction: column; gap: 6px;
        overflow-y: auto; flex: 1; min-height: 0; padding-right: 4px;
      }
      .qol-input, .qol-textarea, .qol-select {
        width: 100%; border-radius: 8px; font-size: 12px; font-family: inherit;
        outline: none; background: var(--qol-input-bg); border: 1px solid var(--qol-divider);
        color: var(--qol-text); transition: border-color 120ms ease, box-shadow 120ms ease;
      }
      .qol-input:focus, .qol-textarea:focus, .qol-select:focus {
        border-color: var(--qol-accent);
        box-shadow: 0 0 0 2px var(--qol-accent-soft);
      }
      .qol-input { height: 32px; padding: 0 9px; }
      .qol-textarea {
        height: 140px; resize: vertical; padding: 9px; line-height: 1.45;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      .qol-select { height: 28px; width: auto; min-width: 96px; padding: 0 7px; font-size: 11.5px; cursor: pointer; }

      .qol-btn {
        height: 33px; padding: 0 11px; border-radius: 8px; font-size: 12px; font-weight: 600;
        font-family: inherit; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px; white-space: nowrap; flex-shrink: 0;
        background: var(--qol-btn-bg); color: var(--qol-text); border: 1px solid var(--qol-divider);
        transition: background-color 120ms ease, transform 100ms ease, border-color 120ms ease, filter 120ms ease;
      }
      .qol-btn:hover { background: var(--qol-btn-hover); }
      .qol-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .qol-btn-primary {
        background: var(--qol-primary-bg); color: var(--qol-primary-text);
        border-color: var(--qol-primary-bg);
      }
      .qol-btn-primary:hover { filter: brightness(0.95); background: var(--qol-primary-bg); }
      .qol-btn-accent {
        background: var(--qol-accent-soft); color: var(--qol-accent-text);
        border-color: var(--qol-accent);
      }
      .qol-btn-accent:hover { background: var(--qol-accent-soft); filter: brightness(1.06); }
      .qol-btn-danger { background: var(--qol-danger-soft); color: var(--qol-danger); border-color: transparent; }
      .qol-btn-square { width: 34px; padding: 0; }
      .qol-btn-left { justify-content: flex-start; width: 100%; }
      .qol-mini-btn {
        height: 24px; padding: 0 7px; border-radius: 6px; border: none;
        font-size: 11px; font-weight: 600; font-family: inherit; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex-shrink: 0;
        background: var(--qol-btn-hover); color: var(--qol-text);
      }
      .qol-mini-btn.accent { background: var(--qol-accent-soft); color: var(--qol-accent-text); }
      .qol-mini-btn.danger { background: var(--qol-danger-soft); color: var(--qol-danger); }

      /* Themed Paste to .TXT popup */
      .qol-txt-field {
        display: flex; align-items: center; height: 34px; border-radius: 9px;
        background: var(--qol-input-bg); border: 1px solid var(--qol-divider);
        overflow: hidden; transition: border-color 120ms ease, box-shadow 120ms ease;
      }
      .qol-txt-field:focus-within {
        border-color: var(--qol-accent);
        box-shadow: 0 0 0 2px var(--qol-accent-soft);
      }
      .qol-txt-name-inp {
        flex: 1; min-width: 0; height: 100%; border: none; outline: none;
        background: transparent; color: var(--qol-text); padding: 0 8px 0 10px;
        font-size: 12px; font-family: inherit;
      }
      .qol-txt-ext {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px; font-weight: 700; padding: 3px 7px; border-radius: 6px;
        background: var(--qol-accent-soft); color: var(--qol-accent-text);
        user-select: none; flex-shrink: 0;
      }
      .qol-txt-rand {
        display: flex; align-items: center; justify-content: center;
        width: 30px; height: 100%; border: none; border-left: 1px solid var(--qol-divider);
        background: transparent; color: var(--qol-muted); cursor: pointer; flex-shrink: 0;
        transition: background-color 120ms ease, color 120ms ease;
      }
      .qol-txt-rand:hover { background: var(--qol-btn-hover); color: var(--qol-text); }
      .qol-txt-editor-wrap {
        position: relative; display: flex; flex-direction: column;
        border-radius: 10px; background: var(--qol-input-bg);
        border: 1px solid var(--qol-divider); overflow: hidden;
        transition: border-color 120ms ease, box-shadow 120ms ease;
      }
      .qol-txt-editor-wrap:focus-within {
        border-color: var(--qol-accent);
        box-shadow: 0 0 0 2px var(--qol-accent-soft);
      }
      .qol-txt-area {
        width: 100%; height: 156px; resize: vertical; border: none; outline: none;
        background: transparent; color: var(--qol-text); padding: 10px 11px;
        font-size: 12px; line-height: 1.5;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      .qol-txt-drag {
        display: none; align-items: center; gap: 8px; border-radius: 9px;
        padding: 8px 10px; font-size: 11.8px; cursor: grab; user-select: none;
        background: var(--qol-accent-soft); border: 1px dashed var(--qol-accent);
        color: var(--qol-accent-text); transition: filter 120ms ease;
      }
      .qol-txt-drag:hover { filter: brightness(1.06); }
      .qol-txt-drag:active { cursor: grabbing; }
      .qol-txt-status {
        font-size: 11px; color: var(--qol-muted); line-height: 1.35;
        padding: 1px 2px 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }

      .qol-row { display: flex; align-items: center; gap: 6px; }
      .qol-muted { font-size: 11.5px; color: var(--qol-muted); line-height: 1.35; }
      .qol-card {
        display: flex; flex-direction: column; gap: 6px; padding: 8px 9px; border-radius: 9px;
        background: var(--qol-btn-bg); border: 1px solid var(--qol-divider);
      }
      .qol-list-row {
        display: flex; align-items: flex-start; gap: 8px; width: 100%;
        padding: 8px 9px; text-align: left; border: none; border-radius: 8px;
        cursor: pointer; font-family: inherit; background: transparent; color: var(--qol-text);
        transition: background-color 110ms ease;
      }
      .qol-list-row:hover, .qol-list-row.is-focus { background: var(--qol-row-hover); }
      .qol-list-row.is-current { background: var(--qol-row-active); }

      .qol-sec-label {
        font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
        color: var(--qol-muted); margin-top: 8px; padding: 0 2px 3px;
        border-bottom: 1px solid var(--qol-divider);
      }
      .qol-sec-label:first-child { margin-top: 0; }
      .qol-set-row {
        display: flex; align-items: center; justify-content: space-between;
        gap: 10px; padding: 5px 2px; font-size: 12.2px;
      }
      .qol-set-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
      .qol-set-name { font-weight: 600; color: var(--qol-text); }
      .qol-set-sub { font-size: 10.8px; line-height: 1.28; color: var(--qol-muted); }
      .qol-toggle {
        height: 24px; min-width: 44px; padding: 0 9px; border-radius: 999px;
        border: 1px solid var(--qol-divider); background: var(--qol-btn-bg); color: var(--qol-muted);
        font-family: inherit; font-size: 10.5px; font-weight: 700; cursor: pointer; flex-shrink: 0;
        transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
      }
      .qol-toggle.is-on {
        background: var(--qol-accent-soft); color: var(--qol-accent-text); border-color: var(--qol-accent);
      }
      .qol-swatches { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
      .qol-swatch {
        width: 18px; height: 18px; border-radius: 50%; border: 2px solid transparent;
        cursor: pointer; padding: 0; transition: transform 120ms ease, box-shadow 120ms ease;
      }
      .qol-swatch.is-on { box-shadow: 0 0 0 2px var(--qol-text); transform: scale(1.08); }
      .qol-range { width: 104px; accent-color: var(--qol-accent); cursor: pointer; }

      .qol-slash {
        position: fixed; display: none; flex-direction: column; gap: 2px;
        padding: 6px; border-radius: 12px; z-index: 2147483647; pointer-events: auto;
        background: var(--qol-surface-solid); border: 1px solid var(--qol-border);
        box-shadow: var(--qol-shadow); color: var(--qol-text);
        backdrop-filter: var(--qol-blur, blur(18px)); -webkit-backdrop-filter: var(--qol-blur, blur(18px));
        max-height: 240px; overflow-y: auto;
      }
      .qol-slash-row {
        display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
        width: 100%; padding: 7px 9px; text-align: left; border: none; border-radius: 8px;
        cursor: pointer; font-family: inherit; background: transparent; color: var(--qol-text);
      }
      .qol-slash-row.is-focus, .qol-slash-row:hover { background: var(--qol-row-active); }

      .qol-toast {
        position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
        display: none; opacity: 0; align-items: center; padding: 7px 14px;
        border-radius: 999px; font-size: 12px; font-weight: 600;
        pointer-events: none; z-index: 2147483647; white-space: nowrap;
        background: var(--qol-surface-solid); border: 1px solid var(--qol-border);
        box-shadow: var(--qol-shadow); color: var(--qol-text);
        backdrop-filter: var(--qol-blur, blur(14px)); -webkit-backdrop-filter: var(--qol-blur, blur(14px));
      }
      .qol-flash {
        position: fixed; display: none; opacity: 0; border-radius: 10px;
        pointer-events: none; z-index: 1;
        border: 2px solid var(--qol-accent); background: var(--qol-accent-soft);
      }

      .qol-viewer {
        position: fixed; inset: 0; width: 100vw; height: 100vh; height: 100dvh;
        display: none; flex-direction: column; pointer-events: auto;
        z-index: 2147483647; background: var(--qol-viewer-bg); color: var(--qol-text);
      }
      .qol-viewer-head {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
        gap: 8px; padding: 10px 12px; flex-shrink: 0;
        background: var(--qol-viewer-head); border-bottom: 1px solid var(--qol-divider);
      }
      .qol-viewer-body { flex: 1; overflow: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
      .qol-live-pill {
        display: none; align-items: center; gap: 5px; padding: 3px 8px;
        border-radius: 999px; font-size: 11px; font-weight: 650;
        background: var(--qol-live-soft); color: var(--qol-live);
      }
      .qol-live-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--qol-live); }

      /* Custom overlay scrollbar */
      .qol-sb-track {
        position: fixed; top: 0; left: 0; width: 14px; height: 100px;
        display: none; pointer-events: auto; z-index: 2; cursor: pointer;
        background: transparent; touch-action: none; user-select: none;
      }
      .qol-sb-track.is-front { z-index: 2147483647; }
      .qol-sb-thumb {
        position: absolute; top: 0; right: 2px;
        width: 3px; min-height: 28px; border-radius: 999px;
        background: var(--qol-sb-idle); opacity: 0.48;
        transition: width 160ms ${EASE_OUT}, opacity 220ms ease, background-color 140ms ease, box-shadow 140ms ease;
        will-change: transform, height, width;
      }
      .qol-sb-track.is-idle-hidden .qol-sb-thumb { opacity: 0; }
      .qol-sb-track.is-active .qol-sb-thumb,
      .qol-sb-track:hover .qol-sb-thumb {
        width: var(--qol-sb-width, 8px);
        opacity: 0.92;
        background: var(--qol-sb-hover);
      }
      .qol-sb-track.is-dragging .qol-sb-thumb,
      .qol-sb-track:hover.is-active .qol-sb-thumb {
        width: var(--qol-sb-width, 8px);
        opacity: 1;
        background: var(--qol-sb-active);
      }
    `;
  }

  function applyThemeVars() {
    if (!hostEl) return;
    const p = getPalette();
    const scaleBtn = cfg.dockScale === "compact" ? 25 : cfg.dockScale === "large" ? 32 : 28;
    const scaleGap = cfg.dockScale === "compact" ? 3 : cfg.dockScale === "large" ? 5 : 4;
    const scalePad = cfg.dockScale === "compact" ? "5px 3px" : cfg.dockScale === "large" ? "7px 5px" : "6px 4px";
    const blurVal = cfg.panelBlur === "off" ? "none" : cfg.panelBlur === "strong" ? "blur(26px)" : "blur(16px)";

    setCss(
      hostEl,
      [
        `--qol-surface:${p.surface}`,
        `--qol-surface-solid:${p.surfaceSolid}`,
        `--qol-border:${p.border}`,
        `--qol-divider:${p.divider}`,
        `--qol-shadow:${p.shadow}`,
        `--qol-text:${p.text}`,
        `--qol-muted:${p.muted}`,
        `--qol-accent:${p.accent}`,
        `--qol-accent-soft:${p.accentSoft}`,
        `--qol-accent-text:${p.accentText}`,
        `--qol-btn-bg:${p.btnBg}`,
        `--qol-btn-hover:${p.btnHover}`,
        `--qol-primary-bg:${p.primaryBg}`,
        `--qol-primary-text:${p.primaryText}`,
        `--qol-input-bg:${p.inputBg}`,
        `--qol-row-active:${p.rowActive}`,
        `--qol-row-hover:${p.rowHover}`,
        `--qol-live:${p.live}`,
        `--qol-live-soft:${p.liveSoft}`,
        `--qol-danger:${p.danger}`,
        `--qol-danger-soft:${p.dangerSoft}`,
        `--qol-viewer-bg:${p.viewerBg}`,
        `--qol-viewer-head:${p.viewerHeader}`,
        `--qol-sb-idle:${p.sbIdle}`,
        `--qol-sb-hover:${p.sbHover}`,
        `--qol-sb-active:${p.sbActive}`,
        `--qol-sb-width:${clamp(cfg.sbExpandedWidth, 5, 12)}px`,
        `--qol-dock-top:${clamp(cfg.dockTopPct, 20, 80)}%`,
        `--qol-btn-size:${scaleBtn}px`,
        `--qol-dock-gap:${scaleGap}px`,
        `--qol-dock-pad:${scalePad}`,
        `--qol-blur:${blurVal}`,
      ].join(";"),
    );
    ensurePageStyles();
  }

  function ensurePageStyles() {
    if (!pageStyleEl) {
      pageStyleEl = document.getElementById(PAGE_STYLE_ID) || document.createElement("style");
      pageStyleEl.id = PAGE_STYLE_ID;
    }
    pageStyleEl.textContent = `
      .${HIDE_SB_CLASS} { scrollbar-width: none !important; -ms-overflow-style: none !important; }
      .${HIDE_SB_CLASS}::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
    `;
    const parent = document.head || document.documentElement;
    if (parent && !pageStyleEl.isConnected) parent.appendChild(pageStyleEl);
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    setCss(toastEl, "display:flex;opacity:1");
    animate(
      toastEl,
      [
        { opacity: 0, transform: "translate(-50%, -10px) scale(0.94)" },
        { opacity: 1, transform: "translate(-50%, 0) scale(1)" },
      ],
      { duration: 200, easing: EASE_SPRING },
    );
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      animateOut(
        toastEl,
        [
          { opacity: 1, transform: "translate(-50%, 0) scale(1)" },
          { opacity: 0, transform: "translate(-50%, -8px) scale(0.96)" },
        ],
        { duration: 160, easing: EASE_OUT },
        () => setCss(toastEl, "display:none;opacity:0"),
      );
    }, 1700);
  }

  // -------------------- Custom Overlay Scrollbar Engine --------------------

  function isRootScroller(node) {
    return (
      !node ||
      node === window ||
      node === document ||
      node === document.documentElement ||
      node === document.body ||
      node === document.scrollingElement
    );
  }

  function createOverlayScrollbar(opts) {
    const track = el("div", "qol-sb-track" + (opts.front ? " is-front" : ""));
    const thumb = el("div", "qol-sb-thumb");
    track.appendChild(thumb);
    shadowRoot.appendChild(track);

    let boundEl = null;
    let listenerEl = null;
    let resizeObs = null;
    let idleTimer = 0;
    let rafId = 0;
    let dragging = false;
    let dragStartY = 0;
    let dragStartScroll = 0;
    let activeTrackH = 0;
    let activeThumbH = 0;
    let maxScroll = 0;
    let hovering = false;

    const getScrollEl = () => (isRootScroller(boundEl) ? (document.scrollingElement || document.documentElement) : boundEl);

    function toggleNativeHidden(node, hide) {
      if (!node || !cfg.enabled) return;
      if (isRootScroller(node)) {
        document.documentElement.classList.toggle(HIDE_SB_CLASS, hide);
        if (document.body) document.body.classList.toggle(HIDE_SB_CLASS, hide);
      } else if (node.classList) {
        node.classList.toggle(HIDE_SB_CLASS, hide);
      }
    }

    function markActive() {
      track.classList.add("is-active");
      track.classList.remove("is-idle-hidden");
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        if (!dragging && !hovering) {
          track.classList.remove("is-active");
          if (cfg.sbAutoHide) track.classList.add("is-idle-hidden");
        }
      }, 950);
    }

    function sync() {
      rafId = 0;
      if (!cfg.enabled || !cfg.customScrollbar || !isSupportedRoute() || !boundEl) {
        track.style.display = "none";
        return;
      }
      if (opts.visibleCheck && !opts.visibleCheck()) {
        track.style.display = "none";
        return;
      }

      const se = getScrollEl();
      const root = isRootScroller(boundEl);
      if (!root && !boundEl.isConnected) {
        detach();
        return;
      }

      const scrollHeight = se.scrollHeight;
      const clientHeight = root ? window.innerHeight : boundEl.clientHeight;
      const scrollTop = root ? (window.scrollY || se.scrollTop || 0) : boundEl.scrollTop;
      maxScroll = Math.max(0, scrollHeight - clientHeight);

      if (maxScroll <= 4 || clientHeight < 48) {
        track.style.display = "none";
        return;
      }

      const rect = root
        ? { top: 0, right: window.innerWidth, bottom: window.innerHeight, height: window.innerHeight }
        : boundEl.getBoundingClientRect();
      if (rect.height < 48 || rect.right <= 0 || rect.bottom <= 0) {
        track.style.display = "none";
        return;
      }

      const inset = opts.inset || 3;
      const trackTop = clamp(rect.top + inset, 0, window.innerHeight - 20);
      const trackH = Math.max(32, Math.min(rect.bottom, window.innerHeight) - inset - trackTop);
      const thumbH = clamp(Math.round((clientHeight / scrollHeight) * trackH), 28, Math.max(28, trackH - 4));
      const travel = Math.max(1, trackH - thumbH);
      const y = (clamp(scrollTop, 0, maxScroll) / maxScroll) * travel;

      activeTrackH = trackH;
      activeThumbH = thumbH;

      track.style.display = "block";
      track.style.top = trackTop + "px";
      track.style.left = Math.max(0, rect.right - 14) + "px";
      track.style.height = trackH + "px";

      thumb.style.height = thumbH + "px";
      thumb.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;

      if (!dragging && !hovering && !track.classList.contains("is-active")) {
        track.classList.toggle("is-idle-hidden", Boolean(cfg.sbAutoHide));
      }
    }

    function scheduleSync() {
      if (!rafId) rafId = window.requestAnimationFrame(sync);
    }

    function onScroll() {
      markActive();
      scheduleSync();
    }

    function setScrollTop(val) {
      const se = getScrollEl();
      if (isRootScroller(boundEl)) window.scrollTo({ top: val, behavior: "instant" });
      else se.scrollTop = val;
    }

    function detach() {
      if (listenerEl) listenerEl.removeEventListener("scroll", onScroll);
      if (boundEl) toggleNativeHidden(boundEl, false);
      if (resizeObs) {
        try { resizeObs.disconnect(); } catch (_) {}
        resizeObs = null;
      }
      boundEl = null;
      listenerEl = null;
      track.style.display = "none";
    }

    function attach(node) {
      if (node === boundEl) {
        toggleNativeHidden(node, Boolean(cfg.customScrollbar && cfg.enabled && isSupportedRoute()));
        scheduleSync();
        return;
      }
      detach();
      if (!node) return;
      boundEl = node;
      listenerEl = isRootScroller(node) ? window : node;
      listenerEl.addEventListener("scroll", onScroll, { passive: true });
      toggleNativeHidden(node, Boolean(cfg.customScrollbar && cfg.enabled && isSupportedRoute()));
      if (typeof ResizeObserver === "function" && !isRootScroller(node)) {
        resizeObs = new ResizeObserver(scheduleSync);
        resizeObs.observe(node);
      }
      scheduleSync();
    }

    track.addEventListener("pointerenter", () => {
      hovering = true;
      track.classList.add("is-active");
      track.classList.remove("is-idle-hidden");
      scheduleSync();
    });
    track.addEventListener("pointerleave", () => {
      hovering = false;
      if (!dragging) markActive();
    });

    track.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !boundEl || maxScroll <= 0) return;
      e.preventDefault();
      e.stopPropagation();
      const tRect = track.getBoundingClientRect();
      const localY = e.clientY - tRect.top;
      const thumbRect = thumb.getBoundingClientRect();
      const hitThumb = e.clientY >= thumbRect.top - 4 && e.clientY <= thumbRect.bottom + 4;

      dragging = true;
      track.classList.add("is-dragging", "is-active");
      track.classList.remove("is-idle-hidden");
      try { track.setPointerCapture(e.pointerId); } catch (_) {}

      const travel = Math.max(1, activeTrackH - activeThumbH);
      if (!hitThumb) {
        const frac = clamp((localY - activeThumbH / 2) / travel, 0, 1);
        setScrollTop(frac * maxScroll);
      }
      dragStartY = e.clientY;
      dragStartScroll = isRootScroller(boundEl) ? (window.scrollY || 0) : getScrollEl().scrollTop;
    });

    track.addEventListener("pointermove", (e) => {
      if (!dragging || !boundEl || maxScroll <= 0) return;
      const travel = Math.max(1, activeTrackH - activeThumbH);
      const dy = e.clientY - dragStartY;
      setScrollTop(clamp(dragStartScroll + (dy / travel) * maxScroll, 0, maxScroll));
      scheduleSync();
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      track.classList.remove("is-dragging");
      try { track.releasePointerCapture(e.pointerId); } catch (_) {}
      markActive();
    };
    track.addEventListener("pointerup", endDrag);
    track.addEventListener("pointercancel", endDrag);

    const api = {
      attach,
      detach,
      sync: scheduleSync,
      updatePref: () => {
        if (boundEl) toggleNativeHidden(boundEl, Boolean(cfg.customScrollbar && cfg.enabled && isSupportedRoute()));
        if (!cfg.sbAutoHide) track.classList.remove("is-idle-hidden");
        scheduleSync();
      },
      getBound: () => boundEl,
    };
    overlayScrollbars.push(api);
    return api;
  }

  function findMainScrollContainer(refNode) {
    let walker = refNode ? refNode.parentElement : null;
    while (walker && walker !== document.body && walker !== document.documentElement) {
      const style = window.getComputedStyle(walker);
      if (
        (style.overflowY === "auto" || style.overflowY === "scroll" || style.overflowY === "overlay") &&
        walker.scrollHeight > walker.clientHeight + 24 &&
        walker.clientHeight >= window.innerHeight * 0.35
      ) {
        return walker;
      }
      walker = walker.parentElement;
    }
    const candidates = document.querySelectorAll("main, [class*='overflow-y-auto'], infinite-scroller");
    let best = null;
    let bestArea = 0;
    for (let i = 0; i < candidates.length; i += 1) {
      const n = candidates[i];
      if (!(n instanceof HTMLElement) || n.closest("#" + HOST_ID) || n.hasAttribute(CODE_CLAMP_ATTR)) continue;
      const st = window.getComputedStyle(n);
      if (st.overflowY !== "auto" && st.overflowY !== "scroll" && st.overflowY !== "overlay") continue;
      if (n.scrollHeight <= n.clientHeight + 40) continue;
      const r = n.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea && r.width > window.innerWidth * 0.45 && r.height > window.innerHeight * 0.4) {
        bestArea = area;
        best = n;
      }
    }
    return best || document.scrollingElement || document.documentElement;
  }

  function syncAllOverlayScrollbars() {
    for (let i = 0; i < overlayScrollbars.length; i += 1) overlayScrollbars[i].updatePref();
  }

  // -------------------- Composer Helpers (Slash + Drafts + Library) --------------------

  function findComposer() {
    const selectors = [
      "rich-textarea div[contenteditable='true']",
      "textarea#prompt-textarea",
      "div#prompt-textarea[contenteditable='true']",
      "div[contenteditable='true'][role='textbox']",
      "textarea[placeholder]",
      "div[contenteditable='true']",
      "textarea",
    ];
    for (let s = 0; s < selectors.length; s += 1) {
      const list = document.querySelectorAll(selectors[s]);
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const node = list[i];
        if (!(node instanceof HTMLElement)) continue;
        if (node.closest("#" + HOST_ID) || node.closest("[role='dialog']")) continue;
        if (node.getAttribute("type") === "search" || node.getAttribute("role") === "searchbox") continue;
        const r = node.getBoundingClientRect();
        if (r.width > 80 && r.height > 18) return node;
      }
    }
    return null;
  }

  function getComposerText(node) {
    if (!node) return "";
    if (node.tagName === "TEXTAREA" || node.tagName === "INPUT") return node.value || "";
    return (node.innerText || node.textContent || "").replace(/\u200b/g, "");
  }

  function getCaretOffset(node, text) {
    if (!node) return text.length;
    if (node.tagName === "TEXTAREA" || node.tagName === "INPUT") {
      return typeof node.selectionStart === "number" ? node.selectionStart : text.length;
    }
    try {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && sel.isCollapsed && node.contains(sel.anchorNode)) {
        const r = sel.getRangeAt(0).cloneRange();
        r.selectNodeContents(node);
        r.setEnd(sel.anchorNode, sel.anchorOffset);
        return r.toString().replace(/\u200b/g, "").length;
      }
    } catch (_) {}
    return text.length;
  }

  function setComposerText(node, text, caretPos) {
    if (!node) return false;
    node.focus();
    if (node.tagName === "TEXTAREA" || node.tagName === "INPUT") {
      const proto = node.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, "value");
      if (desc && desc.set) desc.set.call(node, text);
      else node.value = text;
      const pos = typeof caretPos === "number" ? clamp(caretPos, 0, text.length) : text.length;
      try { node.setSelectionRange(pos, pos); } catch (_) {}
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(node);
      sel.removeAllRanges();
      sel.addRange(range);
      if (document.execCommand("insertText", false, text)) return true;
    } catch (_) {}
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      if (!node.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }))) {
        return true;
      }
    } catch (_) {}
    node.textContent = text;
    try {
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
    } catch (_) {
      node.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return true;
  }

  function insertIntoComposer(promptText, replaceSlash) {
    const node = slashComposerRef && slashComposerRef.isConnected ? slashComposerRef : findComposer();
    if (!node) {
      copyText(promptText);
      showToast("No input found — copied prompt");
      return;
    }
    const cur = getComposerText(node);
    let next = promptText;
    let caret = promptText.length;
    if (replaceSlash && slashRangeStart >= 0 && slashRangeStart <= cur.length) {
      const end = slashRangeEnd >= slashRangeStart ? Math.min(slashRangeEnd, cur.length) : cur.length;
      const pre = cur.slice(0, slashRangeStart);
      const post = cur.slice(end);
      next = pre + promptText + post;
      caret = pre.length + promptText.length;
    } else if (cur.trim().length > 0) {
      const sep = cur.endsWith("\n") || cur.endsWith(" ") ? "" : "\n";
      next = cur + sep + promptText;
      caret = next.length;
    }
    setComposerText(node, next, caret);
    saveDraftForKey(draftKey(), next);
    closeSlashMenu();
  }

  // -------------------- Draft Saver --------------------

  const draftKey = () => adapter.name + ":" + window.location.pathname;
  const loadDrafts = () => {
    const d = getStore("drafts", {});
    return d && typeof d === "object" ? d : {};
  };

  function saveDraftForKey(key, text) {
    if (!cfg.draftSaver) return;
    const all = loadDrafts();
    if (!text || !text.trim()) {
      if (key in all) {
        delete all[key];
        setStore("drafts", all);
      }
      return;
    }
    all[key] = { text, updatedAt: Date.now() };
    const keys = Object.keys(all);
    if (keys.length > MAX_SAVED_DRAFTS) {
      keys.sort((a, b) => (all[a].updatedAt || 0) - (all[b].updatedAt || 0));
      while (keys.length > MAX_SAVED_DRAFTS) delete all[keys.shift()];
    }
    setStore("drafts", all);
  }

  function scheduleDraftSave(node) {
    if (!cfg.draftSaver) return;
    const key = draftKey();
    window.clearTimeout(draftSaveTimer);
    draftSaveTimer = window.setTimeout(() => saveDraftForKey(key, getComposerText(node)), DRAFT_DEBOUNCE_MS);
  }

  function clearDraftAfterSend(keyAtSend, composer, prevLen) {
    if (!cfg.draftSaver) return;
    window.clearTimeout(draftSaveTimer);
    window.setTimeout(() => {
      const nowText = composer && composer.isConnected ? getComposerText(composer).trim() : "";
      if (draftKey() !== keyAtSend || !nowText || (prevLen > 4 && nowText.length < prevLen / 2)) {
        saveDraftForKey(keyAtSend, "");
      }
    }, 300);
  }

  function tryRestoreDraft() {
    if (!cfg.draftSaver || !cfg.enabled || !isSupportedRoute()) return;
    if (lastRestoredUrl === window.location.href) return;
    const entry = loadDrafts()[draftKey()];
    if (!entry || !entry.text) {
      lastRestoredUrl = window.location.href;
      return;
    }
    const comp = findComposer();
    if (!comp) return;
    lastRestoredUrl = window.location.href;
    if (!getComposerText(comp).trim()) {
      setComposerText(comp, entry.text);
      showToast("Draft restored");
    }
  }

  // -------------------- Slash Trigger Menu --------------------

  function positionSlashMenu(composer) {
    if (!slashMenu || !composer) return;
    const r = composer.getBoundingClientRect();
    const w = clamp(r.width, 230, Math.min(380, window.innerWidth - 24));
    const left = clamp(r.left, 8, Math.max(8, window.innerWidth - w - 8));
    const bottom = Math.max(12, window.innerHeight - r.top + 8);
    setCss(slashMenu, `width:${w}px;left:${left}px;bottom:${bottom}px;top:auto`);
  }

  function closeSlashMenu() {
    slashOpen = false;
    slashMatches = [];
    slashRows = [];
    slashQuery = "";
    slashFocusIdx = 0;
    slashRangeStart = -1;
    slashRangeEnd = -1;
    if (slashMenu) slashMenu.style.display = "none";
  }

  function highlightSlashRow() {
    for (let i = 0; i < slashRows.length; i += 1) {
      slashRows[i].classList.toggle("is-focus", i === slashFocusIdx);
    }
    if (slashRows[slashFocusIdx]) slashRows[slashFocusIdx].scrollIntoView({ block: "nearest" });
  }

  function renderSlashMenu(query, composer) {
    slashQuery = query || "";
    const q = slashQuery.toLowerCase();
    slashMatches = savedPrompts.filter(
      (p) => !q || p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q),
    );
    if (!slashMatches.length) {
      closeSlashMenu();
      return;
    }
    if (slashFocusIdx >= slashMatches.length) slashFocusIdx = 0;
    slashMenu.textContent = "";
    slashRows = [];

    slashMatches.forEach((p, idx) => {
      const row = el("button", "qol-slash-row" + (idx === slashFocusIdx ? " is-focus" : ""));
      row.type = "button";
      row.appendChild(el("span", "", p.title)).style.cssText = "font-size:12px;font-weight:650";
      const sub = el("span", "qol-muted", p.content.replace(/\s+/g, " ").trim());
      sub.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%";
      row.appendChild(sub);
      row.addEventListener("mouseenter", () => {
        slashFocusIdx = idx;
        highlightSlashRow();
      });
      row.addEventListener("mousedown", (e) => {
        e.preventDefault();
        insertIntoComposer(p.content, true);
      });
      slashMenu.appendChild(row);
      slashRows.push(row);
    });
    slashOpen = true;
    slashComposerRef = composer;
    slashMenu.style.display = "flex";
    positionSlashMenu(composer);
  }

  function onComposerInput(e) {
    const t = e.target;
    if (!(t instanceof HTMLElement) || t.closest("#" + HOST_ID)) return;
    const isInput = t.tagName === "TEXTAREA" || t.isContentEditable || Boolean(t.closest("[contenteditable='true']"));
    if (!isInput) return;
    const node = t.isContentEditable ? (t.closest("[contenteditable='true']") || t) : t;
    if (node.getAttribute("type") === "search" || node.getAttribute("role") === "searchbox") return;

    scheduleDraftSave(node);
    if (!cfg.slashTrigger || !cfg.enabled || !isSupportedRoute() || !savedPrompts.length) {
      if (slashOpen) closeSlashMenu();
      return;
    }

    const text = getComposerText(node);
    const caret = getCaretOffset(node, text);
    const before = text.slice(0, caret);
    const m = before.match(/(?:^|\s)\/([^\s/]{0,24})$/);
    if (m) {
      const full = m[0];
      slashRangeStart = caret - full.length + (full.startsWith("/") ? 0 : 1);
      slashRangeEnd = caret;
      slashFocusIdx = 0;
      renderSlashMenu(m[1], node);
    } else if (slashOpen) {
      closeSlashMenu();
    }
  }

  // -------------------- Audio Chime & Reply-Done State Machine --------------------

  function getAudioCtx() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx || audioCtx.state === "closed") {
      try { audioCtx = new Ctor(); } catch (_) { return null; }
    }
    return audioCtx;
  }

  function unlockAudio() {
    const ctx = getAudioCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  function playChime(isTest) {
    const ctx = getAudioCtx();
    if (!ctx) {
      if (isTest) showToast("Web Audio unavailable");
      return;
    }
    const fire = () => {
      try {
        const vol = clamp(cfg.replyAlertVolume, 0.02, 0.25);
        const now = ctx.currentTime + 0.015;
        let notes;
        if (cfg.replyAlertTone === "bell") notes = [{ f: 880, t: 0, d: 0.45, w: "triangle" }, { f: 1318.5, t: 0.02, d: 0.38, w: "sine" }];
        else if (cfg.replyAlertTone === "ping") notes = [{ f: 784, t: 0, d: 0.26, w: "sine" }];
        else if (cfg.replyAlertTone === "chime") notes = [{ f: 523.25, t: 0, d: 0.28, w: "sine" }, { f: 659.25, t: 0.1, d: 0.28, w: "sine" }, { f: 783.99, t: 0.2, d: 0.38, w: "sine" }];
        else notes = [{ f: 523.25, t: 0, d: 0.32, w: "sine" }, { f: 659.25, t: 0.11, d: 0.36, w: "sine" }];

        notes.forEach((n) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = n.w;
          osc.frequency.setValueAtTime(n.f, now + n.t);
          gain.gain.setValueAtTime(0.0001, now + n.t);
          gain.gain.exponentialRampToValueAtTime(vol, now + n.t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + n.t);
          osc.stop(now + n.t + n.d + 0.03);
        });
      } catch (_) {
        if (isTest) showToast("Could not play chime");
      }
    };
    if (ctx.state === "suspended") {
      ctx.resume().then(fire).catch(() => { if (isTest) showToast("Interact with the page first to unlock sound"); });
    } else {
      fire();
    }
  }

  function clearTitleAlert() {
    if (!titleAlertActive) return;
    titleAlertActive = false;
    if (document.title.startsWith(TITLE_PREFIX)) document.title = document.title.slice(TITLE_PREFIX.length);
    else if (origTitle) document.title = origTitle;
  }

  function isVisibleEl(node) {
    if (!(node instanceof HTMLElement) || !node.isConnected || node.closest("#" + HOST_ID)) return false;
    const r = node.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = window.getComputedStyle(node);
    return s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity || "1") > 0;
  }

  function isRealStopBtn(btn) {
    if (!(btn instanceof HTMLElement) || btn.closest("#" + HOST_ID)) return false;
    if (btn.hasAttribute("disabled") || btn.getAttribute("aria-disabled") === "true") return false;
    const sig = [
      btn.getAttribute("aria-label") || "",
      btn.getAttribute("title") || "",
      btn.getAttribute("data-testid") || "",
      (btn.textContent || "").trim().slice(0, 40),
    ].join(" ");
    if (NON_GEN_STOP_RE.test(sig)) return false;
    const matchedLabel = STOP_LABEL_RE.test(sig);
    const matchedClass = btn.classList && (btn.classList.contains("stop-button") || btn.classList.contains("stoppable"));
    return (matchedLabel || matchedClass) && isVisibleEl(btn);
  }

  function hasStopBtn() {
    const sel = [adapter.stopSel, GENERIC_STOP_SEL].filter(Boolean).join(",");
    try {
      const list = document.querySelectorAll(sel);
      for (let i = 0; i < list.length; i += 1) {
        if (isRealStopBtn(list[i])) return true;
      }
    } catch (_) {}
    return false;
  }

  function hasStreamMarker() {
    try {
      const list = document.querySelectorAll(STREAMING_SEL);
      for (let i = 0; i < list.length; i += 1) {
        if (isVisibleEl(list[i])) return true;
      }
    } catch (_) {}
    return false;
  }

  function getAiSnapshot() {
    let count = 0, len = 0, thinkLen = 0, tail = "";
    if (adapter.aiSel) {
      try {
        const list = Array.from(document.querySelectorAll(adapter.aiSel)).filter(
          (n) => n instanceof HTMLElement && n.isConnected && !n.closest("#" + HOST_ID),
        );
        const outer = list.filter((n, i) => !list.some((o, oi) => oi !== i && o.contains(n)));
        count = outer.length;
        if (count > 0) {
          const txt = outer[count - 1].textContent || "";
          len = txt.length;
          tail = txt.slice(-64);
        }
      } catch (_) {}
    }
    try {
      const th = document.querySelectorAll(THINKING_EXCLUDE);
      if (th.length > 0 && !th[th.length - 1].closest("#" + HOST_ID)) {
        thinkLen = (th[th.length - 1].textContent || "").length;
      }
    } catch (_) {}
    return { count, len, thinkLen, sig: `${count}:${len}:${thinkLen}:${tail}` };
  }

  function resetReplyTracker(suppress) {
    window.clearTimeout(replyTimer);
    replyTimer = 0;
    replyPhase = "idle";
    replyArmedAt = 0;
    replyLastChangeAt = 0;
    replyLastRealChangeAt = 0;
    replySawStop = false;
    replySawGrowth = false;
    const snap = getAiSnapshot();
    replyBaseSig = snap.sig;
    replyLastSig = snap.sig;
    replyDoneSig = snap.sig;
    if (suppress) replySuppressUntil = Date.now() + 2400;
  }

  function notifyReplyDone() {
    if (!cfg.enabled || !isSupportedRoute()) return;
    const away = document.hidden || !document.hasFocus();
    if (cfg.replyAlertSound && (away || cfg.replyAlertAlways)) playChime(false);
    if (cfg.replyAlertTitle && away && !titleAlertActive) {
      origTitle = document.title.replace(TITLE_PREFIX, "");
      document.title = TITLE_PREFIX + origTitle;
      titleAlertActive = true;
    }
  }

  function scheduleReplyCheck(delay) {
    if (replyTimer) return;
    replyTimer = window.setTimeout(checkReplyState, delay);
  }

  function armReplyTracker() {
    if (!cfg.enabled || !isSupportedRoute() || (!cfg.replyAlertSound && !cfg.replyAlertTitle)) return;
    const snap = getAiSnapshot();
    replyBaseSig = snap.sig;
    replyLastSig = snap.sig;
    replyPhase = "armed";
    replyArmedAt = Date.now();
    replySawStop = false;
    replySawGrowth = false;
    replySuppressUntil = 0;
    scheduleReplyCheck(REPLY_POLL_MS);
  }

  function checkReplyState() {
    replyTimer = 0;
    if (!cfg.enabled || !isSupportedRoute() || (!cfg.replyAlertSound && !cfg.replyAlertTitle)) {
      resetReplyTracker(false);
      return;
    }
    const now = Date.now();
    const stopOn = hasStopBtn();
    const streamOn = hasStreamMarker();
    const snap = getAiSnapshot();

    if (replyPhase === "idle") {
      if (now < replySuppressUntil) {
        replyBaseSig = replyLastSig = replyDoneSig = snap.sig;
        return;
      }
      // Only a real stop button can start tracking without a send (e.g. Regenerate).
      // Text growth alone is ignored: chat switching and lazy loading also change it.
      if (stopOn) {
        replyPhase = "generating";
        replyLastChangeAt = now;
        replyLastRealChangeAt = now;
        replySawStop = true;
        replySawGrowth = false;
        replyBaseSig = replyLastSig || snap.sig;
        replyLastSig = snap.sig;
      } else {
        replyLastSig = snap.sig;
        return;
      }
    } else if (replyPhase === "armed") {
      const changed = snap.sig !== replyBaseSig;
      if (stopOn || streamOn || changed) {
        replyPhase = "generating";
        replyLastChangeAt = now;
        replyLastRealChangeAt = now;
        replySawStop = stopOn;
        replySawGrowth = changed;
        replyLastSig = snap.sig;
      } else if (now - replyArmedAt > REPLY_ARM_TIMEOUT_MS) {
        replyPhase = "idle";
        replyLastSig = snap.sig;
        return;
      }
    } else if (replyPhase === "generating") {
      if (stopOn) {
        replySawStop = true;
        replyLastRealChangeAt = now;
      }
      if (snap.sig !== replyLastSig) {
        replyLastSig = snap.sig;
        replyLastChangeAt = now;
        replyLastRealChangeAt = now;
        replySawGrowth = true;
      }
      const activeStream = streamOn && now - replyLastRealChangeAt < 10000;
      if (activeStream) replyLastChangeAt = Math.max(replyLastChangeAt, now - 350);

      const neededIdle = replySawStop ? REPLY_STOP_IDLE_MS : REPLY_IDLE_MS;
      if (!stopOn && !activeStream && now - replyLastChangeAt >= neededIdle) {
        const doneSig = snap.sig;
        const ok = doneSig !== replyDoneSig && (replySawStop || replySawGrowth) && (snap.count > 0 || snap.thinkLen > 0);
        replyPhase = "idle";
        replyDoneSig = replyBaseSig = replyLastSig = doneSig;
        if (ok) notifyReplyDone();
        return;
      }
    }

    if (replyPhase !== "idle") scheduleReplyCheck(REPLY_POLL_MS);
  }

  function kickReplyCheck() {
    if (!cfg.replyAlertSound && !cfg.replyAlertTitle) return;
    if (!replyTimer) scheduleReplyCheck(replyPhase === "idle" ? 180 : REPLY_POLL_MS);
  }

  // -------------------- Prompt Extraction --------------------

  function isVisuallyHidden(node) {
    if (node.hasAttribute("hidden") || node.getAttribute("aria-hidden") === "true") return true;
    const cls = typeof node.className === "string" ? node.className : "";
    return cls.includes("sr-only") || cls.includes("cdk-visually-hidden") || cls.includes("visually-hidden");
  }

  function isToolbarButton(btn) {
    const cls = typeof btn.className === "string" ? btn.className : "";
    if (cls.includes("ds-toggle-button")) return true;
    if (ACTION_TESTID_RE.test(btn.getAttribute("data-testid") || "")) return true;
    const aria = (btn.getAttribute("aria-label") || "").trim();
    if (aria && ACTION_ARIA_RE.test(aria)) return true;
    const txt = (btn.textContent || "").trim();
    return Boolean(btn.querySelector("svg") && txt.length <= 18);
  }

  function collectText(root, maxChars, strictSkip) {
    const parts = [];
    let len = 0;
    function walk(n) {
      if (len >= maxChars) return;
      if (n.nodeType === Node.TEXT_NODE) {
        const v = n.nodeValue || "";
        if (v) { parts.push(v); len += v.length; }
        return;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      if (n.hasAttribute(CODE_BAR_ATTR) || SKIP_TAGS.has(n.tagName)) return;
      if (strictSkip && isVisuallyHidden(n)) return;
      if (strictSkip && adapter.aiExclude && n !== root && n.matches(adapter.aiExclude)) return;
      if (strictSkip && n.tagName === "BUTTON" && isToolbarButton(n)) return;
      const blk = BLOCK_TAGS.has(n.tagName);
      if (blk && parts.length > 0) { parts.push(" "); len += 1; }
      for (let i = 0; i < n.childNodes.length && len < maxChars; i += 1) walk(n.childNodes[i]);
      if (blk && parts.length > 0) { parts.push(" "); len += 1; }
    }
    walk(root);
    return parts.join("").replace(/\s+/g, " ").trim();
  }

  function extractPromptText(node) {
    if (adapter.textSel) {
      const matched = node.querySelectorAll(adapter.textSel);
      if (matched.length > 0) {
        const pieces = [];
        let total = 0;
        for (let i = 0; i < matched.length && total < MAX_SEARCH_CHARS; i += 1) {
          const item = matched[i];
          if (item.parentElement && item.parentElement.closest(adapter.textSel)) continue;
          const chunk = collectText(item, MAX_SEARCH_CHARS - total, true);
          if (chunk) { pieces.push(chunk); total += chunk.length + 1; }
        }
        const joined = pieces.join(" ").replace(/\s+/g, " ").trim();
        if (joined) return joined;
      }
    }
    let clean = collectText(node, MAX_SEARCH_CHARS, true);
    if (clean) return clean;
    clean = collectText(node, MAX_SEARCH_CHARS, false);
    if (clean) return clean;
    return (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim().slice(0, MAX_SEARCH_CHARS);
  }

  function hasRealMedia(node) {
    return Boolean(node.querySelector("img,video,audio,[data-testid*='attachment'],[data-testid*='file'],[class*='attachment']"));
  }

  function findPromptEntries(includeOffscreen) {
    let found = [];
    try { found = Array.from(document.querySelectorAll(adapter.promptSel)); } catch (_) { return []; }
    const candidates = found.filter((n) => {
      if (!(n instanceof HTMLElement) || !n.isConnected || n.closest("#" + HOST_ID)) return false;
      if (adapter.aiExclude && !n.matches(adapter.promptSel) && n.closest(adapter.aiExclude)) return false;
      if (typeof adapter.filter === "function" && !adapter.filter(n)) return false;
      if (includeOffscreen) return window.getComputedStyle(n).display !== "none";
      const r = n.getBoundingClientRect();
      return r.width > 0 || r.height > 0 || window.getComputedStyle(n).display !== "none";
    });

    const outer = candidates.filter((n, i) => !candidates.some((o, oi) => oi !== i && o.contains(n)));
    return outer.map((element, index) => {
      const fullText = extractPromptText(element);
      const isMedia = !fullText && hasRealMedia(element);
      const label = fullText || (isMedia ? "Attachment / media" : `Prompt #${index + 1}`);
      const preview = label.length > MAX_PREVIEW_CHARS ? label.slice(0, MAX_PREVIEW_CHARS).trimEnd() + "..." : label;
      return {
        index,
        element,
        preview,
        searchText: (fullText || preview).toLowerCase(),
        isEmpty: !fullText,
        isMedia,
        charLength: fullText.length,
        wordCount: fullText ? fullText.split(/\s+/).filter(Boolean).length : 0,
      };
    });
  }

  // -------------------- Full Conversation Export Engine --------------------

  function makeCodeFence(code) {
    const matches = code.match(/`{3,}/g);
    let maxRun = 2;
    if (matches) for (let i = 0; i < matches.length; i += 1) maxRun = Math.max(maxRun, matches[i].length);
    return "`".repeat(maxRun + 1);
  }

  function tableToMd(table) {
    const rows = Array.from(table.querySelectorAll("tr"));
    if (!rows.length) return "";
    const grid = rows.map((tr) =>
      Array.from(tr.children)
        .filter((c) => c.tagName === "TH" || c.tagName === "TD")
        .map((c) => (c.innerText || c.textContent || "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim()),
    );
    const cols = Math.max(0, ...grid.map((r) => r.length));
    if (!cols) return "";
    const pad = (r) => {
      const out = r.slice();
      while (out.length < cols) out.push("");
      return "| " + out.join(" | ") + " |";
    };
    const sep = "| " + Array(cols).fill("---").join(" | ") + " |";
    return "\n" + pad(grid[0]) + "\n" + sep + "\n" + grid.slice(1).map(pad).join("\n") + "\n\n";
  }

  function htmlToMarkdown(root) {
    const out = [];
    const listStack = [];

    function walk(n) {
      if (n.nodeType === Node.TEXT_NODE) {
        out.push(n.nodeValue || "");
        return;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      if (n.hasAttribute(CODE_BAR_ATTR) || SKIP_TAGS.has(n.tagName)) return;
      if (n.hasAttribute("hidden") || n.getAttribute("aria-hidden") === "true") return;
      if (!cfg.exportIncludeThoughts && n.matches && n.matches(THINKING_EXCLUDE)) return;
      if (n.tagName === "BUTTON" && isToolbarButton(n)) return;

      const tag = n.tagName;
      if (tag === "PRE") {
        const codeEl = n.querySelector("code") || n;
        const lang = detectLang(n, codeEl, n.closest(".md-code-block,.code-block,code-block"));
        const langTag = lang === "code" ? "" : lang;
        const body = (codeEl.textContent || "").replace(/\n$/, "");
        const fence = makeCodeFence(body);
        out.push(`\n${fence}${langTag}\n${body}\n${fence}\n\n`);
        return;
      }
      if (tag === "CODE" && !(n.parentElement && n.parentElement.closest("pre"))) {
        const txt = n.textContent || "";
        const tick = txt.includes("`") ? "``" : "`";
        out.push(`${tick}${txt}${tick}`);
        return;
      }
      if (tag === "TABLE") { out.push(tableToMd(n)); return; }
      if (tag === "IMG") {
        const alt = (n.getAttribute("alt") || "image").trim();
        const src = n.getAttribute("src") || "";
        out.push(src && !src.startsWith("data:") ? `![${alt}](${src})` : `[Image: ${alt}]`);
        return;
      }
      if (tag === "A") {
        const href = n.getAttribute("href") || "";
        const before = out.length;
        for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]);
        const label = out.slice(before).join("").trim();
        if (href && /^https?:\/\//i.test(href) && label && label !== href) {
          out.length = before;
          out.push(`[${label}](${href})`);
        }
        return;
      }
      if (tag === "STRONG" || tag === "B") {
        out.push("**"); for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]); out.push("**"); return;
      }
      if (tag === "EM" || tag === "I") {
        out.push("*"); for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]); out.push("*"); return;
      }
      if (tag === "DEL" || tag === "S") {
        out.push("~~"); for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]); out.push("~~"); return;
      }
      if (tag === "HR") { out.push("\n\n---\n\n"); return; }
      if (tag === "BR") { out.push("\n"); return; }
      if (/^H[1-6]$/.test(tag)) {
        out.push("\n" + "#".repeat(Number(tag[1])) + " ");
        for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]);
        out.push("\n\n");
        return;
      }
      if (tag === "BLOCKQUOTE") {
        const start = out.length;
        for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]);
        const chunk = out.slice(start).join("").trim();
        out.length = start;
        if (chunk) out.push("\n" + chunk.split("\n").map((l) => "> " + l).join("\n") + "\n\n");
        return;
      }
      if (tag === "UL" || tag === "OL") {
        listStack.push({ type: tag, idx: 1 });
        out.push("\n");
        for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]);
        listStack.pop();
        out.push("\n");
        return;
      }
      if (tag === "LI") {
        const top = listStack[listStack.length - 1];
        const indent = "  ".repeat(Math.max(0, listStack.length - 1));
        const marker = top && top.type === "OL" ? `${top.idx++}. ` : "- ";
        out.push(`\n${indent}${marker}`);
        for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]);
        return;
      }

      const blk = BLOCK_TAGS.has(tag);
      if (blk) out.push("\n");
      for (let i = 0; i < n.childNodes.length; i += 1) walk(n.childNodes[i]);
      if (blk) out.push("\n");
    }

    walk(root);
    return out.join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function getTurnKey(node, role, text) {
    const idHolder = node.closest("[data-message-id],[data-testid^='conversation-turn-']");
    const mid = node.getAttribute("data-message-id") || (idHolder && (idHolder.getAttribute("data-message-id") || idHolder.getAttribute("data-testid")));
    if (mid) return role + "::" + mid;
    return role + "::" + text.replace(/\s+/g, " ").slice(0, 120);
  }

  function collectDomSnapshot() {
    const users = findPromptEntries(true).map((e) => ({ role: "user", node: e.element }));
    let ais = [];
    if (adapter.aiSel) {
      try {
        const raw = Array.from(document.querySelectorAll(adapter.aiSel)).filter((n) => {
          if (!(n instanceof HTMLElement) || !n.isConnected || n.closest("#" + HOST_ID)) return false;
          if (!cfg.exportIncludeThoughts && (n.matches(THINKING_EXCLUDE) || n.closest(THINKING_EXCLUDE))) return false;
          return window.getComputedStyle(n).display !== "none";
        });
        const outer = raw.filter((n, i) => !raw.some((o, oi) => oi !== i && o.contains(n)));
        ais = outer
          .filter((n) => !users.some((u) => u.node.contains(n) || n.contains(u.node)))
          .map((node) => ({ role: "assistant", node }));
      } catch (_) {}
    }

    const all = users.concat(ais);
    all.sort((a, b) => {
      if (a.node === b.node) return 0;
      return a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });

    const out = [];
    for (let i = 0; i < all.length; i += 1) {
      const item = all[i];
      const text = htmlToMarkdown(item.node);
      if (!text) continue;
      out.push({ key: getTurnKey(item.node, item.role, text), role: item.role, text });
    }
    return out;
  }

  function mergeSlices(acc, slice) {
    if (!slice.length) return acc;
    if (!acc.length) return slice.slice();

    let anchorAcc = -1;
    let anchorSlice = -1;
    for (let si = 0; si < slice.length; si += 1) {
      const hit = acc.findIndex((a) => a.key === slice[si].key);
      if (hit >= 0) { anchorAcc = hit; anchorSlice = si; break; }
    }

    if (anchorAcc < 0) {
      const seen = new Set(acc.map((x) => x.key));
      for (let i = 0; i < slice.length; i += 1) if (!seen.has(slice[i].key)) acc.push(slice[i]);
      return acc;
    }

    let ai = anchorAcc;
    let si = anchorSlice;
    while (ai < acc.length && si < slice.length) {
      if (acc[ai].key === slice[si].key && slice[si].text.length > acc[ai].text.length) {
        acc[ai].text = slice[si].text;
      }
      ai += 1;
      si += 1;
    }
    const seen = new Set(acc.map((x) => x.key));
    for (let i = si; i < slice.length; i += 1) {
      if (!seen.has(slice[i].key)) { acc.push(slice[i]); seen.add(slice[i].key); }
    }
    if (anchorSlice > 0 && anchorAcc === 0) {
      const head = slice.slice(0, anchorSlice).filter((x) => !seen.has(x.key));
      if (head.length) acc.unshift(...head);
    }
    return acc;
  }

  async function tryFetchChatGptConversation() {
    if (adapter.name !== "chatgpt" || !cfg.exportUseChatGptApi) return null;
    const match = window.location.pathname.match(/\/c\/([0-9a-f-]{8,})/i);
    if (!match) return null;
    const convId = match[1];

    try {
      const sessRes = await fetch("/api/auth/session", { credentials: "include" });
      if (!sessRes.ok) return null;
      const sess = await sessRes.json();
      const token = sess && sess.accessToken;
      if (!token) return null;

      const convRes = await fetch(`/backend-api/conversation/${convId}`, {
        credentials: "include",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!convRes.ok) return null;
      const data = await convRes.json();
      if (!data || !data.mapping || !data.current_node) return null;

      const chain = [];
      let cursor = data.current_node;
      const visited = new Set();
      while (cursor && !visited.has(cursor)) {
        visited.add(cursor);
        const node = data.mapping[cursor];
        if (!node) break;
        if (node.message) chain.push(node.message);
        cursor = node.parent;
      }
      chain.reverse();

      const messages = [];
      for (let i = 0; i < chain.length; i += 1) {
        const msg = chain[i];
        const role = msg.author && msg.author.role;
        if (role !== "user" && role !== "assistant") continue;
        if (msg.metadata && msg.metadata.is_visually_hidden_from_conversation) continue;

        const content = msg.content || {};
        const ctype = content.content_type || "";
        if (ctype === "thoughts" && !cfg.exportIncludeThoughts) continue;

        let text = "";
        if (ctype === "text" || ctype === "multimodal_text") {
          const parts = Array.isArray(content.parts) ? content.parts : [];
          text = parts
            .map((part) => {
              if (typeof part === "string") return part;
              if (part && typeof part === "object") {
                if (part.content_type === "image_asset_pointer") return "[Image attachment]";
                if (part.text) return String(part.text);
              }
              return "";
            })
            .filter(Boolean)
            .join("\n\n")
            .trim();
        } else if (ctype === "code" && content.text) {
          const fence = makeCodeFence(content.text);
          text = `${fence}${content.language || ""}\n${content.text}\n${fence}`;
        } else if (ctype === "thoughts" && Array.isArray(content.thoughts)) {
          text = content.thoughts
            .map((t) => `> **Thought — ${t.summary || "Reasoning"}**\n> ${String(t.content || "").replace(/\n/g, "\n> ")}`)
            .join("\n\n");
        } else if (ctype === "reasoning_recap" && cfg.exportIncludeThoughts && content.content) {
          text = `> ${content.content}`;
        }

        if (!text) continue;
        messages.push({
          role,
          text,
          model: (msg.metadata && msg.metadata.model_slug) || "",
          createdAt: msg.create_time ? new Date(msg.create_time * 1000).toISOString() : "",
        });
      }

      if (!messages.length) return null;
      return { title: data.title || document.title.replace(TITLE_PREFIX, ""), messages, source: "api" };
    } catch (_) {
      return null;
    }
  }

  async function scanWholeConversationViaScroll(onProgress) {
    const scroller = findMainScrollContainer(prompts[0] && prompts[0].element);
    const root = isRootScroller(scroller);
    const se = root ? (document.scrollingElement || document.documentElement) : scroller;
    const origTop = root ? (window.scrollY || se.scrollTop || 0) : se.scrollTop;

    const jumpTo = (y) => {
      if (root) window.scrollTo({ top: y, behavior: "instant" });
      else se.scrollTop = y;
    };
    const wait = (ms) => new Promise((r) => window.setTimeout(r, ms));

    let collected = [];
    exportAbort = false;
    exportScanning = true;

    try {
      jumpTo(0);
      await wait(240);
      let y = 0;
      let loops = 0;
      while (!exportAbort && loops < 300) {
        loops += 1;
        const maxH = Math.max(0, se.scrollHeight - (root ? window.innerHeight : se.clientHeight));
        const step = Math.max(260, Math.floor((root ? window.innerHeight : se.clientHeight) * 0.72));
        collected = mergeSlices(collected, collectDomSnapshot());

        const pct = maxH <= 0 ? 100 : clamp(Math.round((y / maxH) * 100), 0, 100);
        if (onProgress) onProgress(`Scanning ${pct}% · ${collected.length} msgs`);
        if (y >= maxH) break;

        y = Math.min(maxH, y + step);
        jumpTo(y);
        await wait(210);
      }
      if (!exportAbort) collected = mergeSlices(collected, collectDomSnapshot());
    } finally {
      jumpTo(origTop);
      exportScanning = false;
    }

    return exportAbort ? null : { title: document.title.replace(TITLE_PREFIX, ""), messages: collected, source: "scroll" };
  }

  async function resolveFullConversation(forceScroll) {
    if (!forceScroll) {
      const apiRes = await tryFetchChatGptConversation();
      if (apiRes && apiRes.messages.length) return apiRes;
    }
    const scroller = findMainScrollContainer(prompts[0] && prompts[0].element);
    const se = isRootScroller(scroller) ? (document.scrollingElement || document.documentElement) : scroller;
    const isLong = se.scrollHeight > (isRootScroller(scroller) ? window.innerHeight : se.clientHeight) * 1.4;
    if (forceScroll || (isLong && !exportCache)) {
      if (exportProgressEl) exportProgressEl.textContent = "Scanning full chat...";
      if (exportCancelBtn) exportCancelBtn.style.display = "inline-flex";
      const scanned = await scanWholeConversationViaScroll((txt) => {
        if (exportProgressEl) exportProgressEl.textContent = txt;
      });
      if (exportCancelBtn) exportCancelBtn.style.display = "none";
      if (scanned) {
        exportCache = { url: window.location.href, data: scanned };
        return scanned;
      }
      return null;
    }
    if (exportCache && exportCache.url === window.location.href) return exportCache.data;
    return { title: document.title.replace(TITLE_PREFIX, ""), messages: collectDomSnapshot(), source: "dom" };
  }

  function buildExportBaseName(title) {
    const date = new Date().toISOString().slice(0, 10);
    const clean = sanitizeFilename(title || document.title.replace(TITLE_PREFIX, ""), "");
    return (clean || adapter.name + "-chat") + "-" + date;
  }

  function formatMarkdown(title, messages) {
    const head = cfg.exportIncludeMeta
      ? `# ${title}\n\n- **Site:** ${adapter.name}\n- **URL:** ${window.location.href}\n- **Messages:** ${messages.length}\n- **Exported:** ${new Date().toISOString()}\n\n---\n\n`
      : "";
    const body = messages
      .map((m) => `### ${m.role === "user" ? "You" : "Assistant"}\n\n${m.text}`)
      .join("\n\n---\n\n");
    return head + body + "\n";
  }

  function formatPlainText(title, messages) {
    const head = cfg.exportIncludeMeta ? `${title}\n${window.location.href}\nMessages: ${messages.length}\n\n` : "";
    const body = messages
      .map((m) => `[${m.role === "user" ? "YOU" : "ASSISTANT"}]\n${m.text}`)
      .join("\n\n" + "=".repeat(42) + "\n\n");
    return head + body + "\n";
  }

  async function runExport(format) {
    if (exportScanning) return;
    if (exportProgressEl) exportProgressEl.textContent = "Preparing export...";
    const res = await resolveFullConversation(false);
    if (!res || !res.messages.length) {
      if (exportProgressEl) exportProgressEl.textContent = exportAbort ? "Scan cancelled." : "No messages found.";
      showToast(exportAbort ? "Export cancelled" : "No messages found");
      return;
    }
    const base = buildExportBaseName(res.title);
    const tag = res.source === "api" ? " (full API)" : res.source === "scroll" ? " (full scan)" : "";
    if (exportProgressEl) exportProgressEl.textContent = `Ready: ${res.messages.length} msgs${tag}`;

    if (format === "md") {
      triggerDownload(formatMarkdown(res.title, res.messages), base + ".md", "text/markdown;charset=utf-8");
      showToast(`Exported ${res.messages.length} msgs (.md)${tag}`);
    } else if (format === "json") {
      const payload = {
        site: adapter.name,
        title: res.title,
        url: window.location.href,
        source: res.source,
        messageCount: res.messages.length,
        exportedAt: new Date().toISOString(),
        messages: res.messages,
      };
      triggerDownload(JSON.stringify(payload, null, 2), base + ".json", "application/json;charset=utf-8");
      showToast(`Exported ${res.messages.length} msgs (.json)${tag}`);
    } else if (format === "txt") {
      triggerDownload(formatPlainText(res.title, res.messages), base + ".txt", "text/plain;charset=utf-8");
      showToast(`Exported ${res.messages.length} msgs (.txt)${tag}`);
    } else if (format === "copy-md") {
      await copyText(formatMarkdown(res.title, res.messages));
      showToast(`Copied ${res.messages.length} msgs as Markdown`);
    }
  }

  // -------------------- Compact Code Blocks --------------------

  const countLines = (s) => {
    if (!s) return 0;
    const t = s.endsWith("\n") ? s.slice(0, -1) : s;
    return t ? t.split("\n").length : 0;
  };

  function cleanLang(raw) {
    const v = (raw || "").trim().toLowerCase().replace(/^language-/, "");
    if (!v || v.length > 20 || IGNORE_LANG.has(v) || !/^[a-z0-9_+#.-]+$/i.test(v)) return "";
    return v;
  }

  function detectLang(pre, code, card) {
    for (const node of [code, pre]) {
      if (node && typeof node.className === "string") {
        const hit = node.className.match(/(?:language|lang)-([a-z0-9_+#-]+)/i);
        if (hit && cleanLang(hit[1])) return cleanLang(hit[1]);
      }
    }
    const root = card || pre.parentElement;
    if (root) {
      for (const sel of [".md-code-block-infostring", ".code-block-decoration > span", "[class*='infostring']", "[data-testid*='lang']", "[class*='banner'] span"]) {
        const m = root.querySelector(sel);
        if (m && !m.closest(`[${CODE_BAR_ATTR}]`) && cleanLang(m.textContent)) return cleanLang(m.textContent);
      }
      const head = pre.querySelector("div:first-child span, div:first-child > div:first-child");
      if (head && !code.contains(head) && !head.closest(`[${CODE_BAR_ATTR}]`) && cleanLang(head.textContent)) {
        return cleanLang(head.textContent);
      }
    }
    return "code";
  }

  function resolveCodeStruct(pre) {
    const code = pre.querySelector("code") || pre;
    let scroller = pre;
    if (code !== pre) {
      let c = code.parentElement;
      while (c && c !== pre) {
        if (c.tagName === "DIV") {
          const st = window.getComputedStyle(c);
          if (
            (st.overflowY === "auto" || st.overflowY === "scroll" || st.overflowX === "auto" || st.overflowX === "scroll" || String(c.className).includes("overflow-")) &&
            c.parentElement && c.parentElement.children.length > 1
          ) {
            scroller = c;
            break;
          }
        }
        c = c.parentElement;
      }
    }
    if (scroller === pre && pre.parentElement) {
      const pCls = typeof pre.parentElement.className === "string" ? pre.parentElement.className : "";
      if (
        pre.parentElement.tagName === "DIV" &&
        pre.parentElement.children.length === 1 &&
        (pCls.includes("formatted-code-block-internal-container") || pCls.includes("code-container"))
      ) {
        scroller = pre.parentElement;
      }
    }
    const card = pre.closest(".md-code-block,.code-block,code-block") || (scroller !== pre && scroller.parentElement ? scroller.parentElement : pre.parentElement);
    return { pre, code, scroller, card };
  }

  function sampleCodeSurface(st) {
    const chain = [st.scroller, st.pre, st.card, st.card && st.card.parentElement, document.body];
    let bg = null;
    for (let i = 0; i < chain.length; i += 1) {
      if (!chain[i]) continue;
      const p = parseRgba(window.getComputedStyle(chain[i]).backgroundColor);
      if (p && p.a > 0.25) { bg = p; break; }
    }
    const isDark = bg ? lum(bg) < 135 : currentTheme === "dark";
    if (!bg) bg = isDark ? { r: 20, g: 23, b: 31, a: 1 } : { r: 244, g: 246, b: 249, a: 1 };
    const barRgb = mix(bg, isDark ? { r: 255, g: 255, b: 255 } : { r: 15, g: 23, b: 42 }, isDark ? 0.045 : 0.035);
    const ref = st.barMount === "card-end" && st.card ? st.card : st.scroller;
    const rs = ref ? window.getComputedStyle(ref) : null;
    const border = rs && parseFloat(rs.borderBottomWidth) > 0 ? rs.borderBottomColor : "";
    const pal = getPalette();
    return {
      barBg: rgba(barRgb, 0.96),
      fade: `linear-gradient(to bottom, ${rgba(bg, 0)} 0%, ${rgba(bg, 0.85)} 68%, ${rgba(bg, 1)} 100%)`,
      divider: border || (isDark ? "rgba(255,255,255,0.085)" : "rgba(15,23,42,0.09)"),
      text: isDark ? "#e2e8f0" : "#1e293b",
      muted: isDark ? "#94a3b8" : "#64748b",
      ghostHover: isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.07)",
      accent: pal.accent,
      accentSoft: pal.accentSoft,
      live: pal.live,
      radL: rs && parseFloat(rs.borderBottomLeftRadius) > 0 ? rs.borderBottomLeftRadius : "10px",
      radR: rs && parseFloat(rs.borderBottomRightRadius) > 0 ? rs.borderBottomRightRadius : "10px",
      matchBorder: st.barMount !== "card-end" && border ? `1px solid ${border}` : "none",
    };
  }

  function saveInline(node) {
    const props = ["max-height", "overflow-y", "overflow-x", "overscroll-behavior", "scroll-behavior", "border-bottom-left-radius", "border-bottom-right-radius", "transition"];
    const out = {};
    for (let i = 0; i < props.length; i += 1) {
      out[props[i]] = [node.style.getPropertyValue(props[i]), node.style.getPropertyPriority(props[i])];
    }
    return out;
  }

  function restoreInline(node, saved) {
    if (!node || !saved) return;
    Object.keys(saved).forEach((p) => {
      if (saved[p][0]) node.style.setProperty(p, saved[p][0], saved[p][1]);
      else node.style.removeProperty(p);
    });
    node.removeAttribute(CODE_CLAMP_ATTR);
    node.classList.remove(HIDE_SB_CLASS);
  }

  function updateFade(st) {
    if (!st.fadeMask) return;
    const t = st.scroller;
    const atEnd = t.scrollHeight - t.scrollTop - t.clientHeight <= 6;
    st.fadeMask.style.opacity = st.isClamped && !st.userExpanded && !atEnd ? "1" : "0";
  }

  function clampInstant(st) {
    const t = st.scroller;
    if (!st.savedStyles) st.savedStyles = saveInline(t);
    t.style.removeProperty("transition");
    t.style.setProperty("max-height", compactHeightPx() + "px", "important");
    t.style.setProperty("overflow-y", "auto", "important");
    t.style.setProperty("overflow-x", "auto", "important");
    t.style.setProperty("overscroll-behavior", "contain");
    t.style.setProperty("scroll-behavior", "auto");
    t.style.setProperty("border-bottom-left-radius", "0px", "important");
    t.style.setProperty("border-bottom-right-radius", "0px", "important");
    t.setAttribute(CODE_CLAMP_ATTR, "1");
    t.classList.toggle(HIDE_SB_CLASS, Boolean(cfg.customScrollbar));
    st.isClamped = true;
    updateFade(st);
  }

  function releaseInstant(st) {
    window.clearTimeout(st.animTimer);
    const wasAnim = st.isAnimating;
    st.isAnimating = false;
    if (st.isClamped || wasAnim) {
      restoreInline(st.scroller, st.savedStyles);
      st.isClamped = false;
    }
    if (hoveredCodeTarget === st.scroller && codeScrollbar) codeScrollbar.detach();
    updateFade(st);
  }

  function animateCodeToggle(st, expand) {
    window.clearTimeout(st.animTimer);
    const t = st.scroller;
    if (noMotion()) {
      expand ? releaseInstant(st) : clampInstant(st);
      updateCodeBar(st);
      return;
    }
    st.isAnimating = true;
    if (!st.savedStyles) st.savedStyles = saveInline(t);
    const hCompact = compactHeightPx();

    if (expand) {
      const sH = Math.max(hCompact, Math.round(t.getBoundingClientRect().height));
      t.style.setProperty("max-height", sH + "px", "important");
      t.style.setProperty("overflow-y", "hidden", "important");
      void t.offsetHeight;
      t.style.setProperty("transition", `max-height 260ms ${EASE_OUT}`);
      t.style.setProperty("max-height", Math.max(sH, t.scrollHeight) + "px", "important");
      st.isClamped = false;
      updateFade(st);
      st.animTimer = window.setTimeout(() => {
        restoreInline(t, st.savedStyles);
        t.style.setProperty("border-bottom-left-radius", "0px", "important");
        t.style.setProperty("border-bottom-right-radius", "0px", "important");
        st.isAnimating = false;
      }, 280);
    } else {
      const sH = Math.min(Math.round(t.getBoundingClientRect().height), t.scrollHeight);
      t.style.setProperty("max-height", sH + "px", "important");
      t.style.setProperty("overflow-y", "hidden", "important");
      t.style.setProperty("border-bottom-left-radius", "0px", "important");
      t.style.setProperty("border-bottom-right-radius", "0px", "important");
      void t.offsetHeight;
      t.style.setProperty("transition", `max-height 240ms ${EASE_OUT}`);
      t.style.setProperty("max-height", hCompact + "px", "important");
      st.isClamped = true;
      st.animTimer = window.setTimeout(() => {
        t.style.removeProperty("transition");
        t.style.setProperty("overflow-y", "auto", "important");
        t.style.setProperty("overflow-x", "auto", "important");
        t.style.setProperty("overscroll-behavior", "contain");
        t.style.setProperty("scroll-behavior", "auto");
        t.setAttribute(CODE_CLAMP_ATTR, "1");
        t.classList.toggle(HIDE_SB_CLASS, Boolean(cfg.customScrollbar));
        st.isAnimating = false;
        updateFade(st);
      }, 260);
    }
    updateCodeBar(st);
  }

  function makeGhostBtn(paths, label, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    setCss(btn, `display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 ${label ? 8 : 6}px;border-radius:6px;border:none;background:transparent;font-family:inherit;font-size:11px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:background-color 140ms ease,color 140ms ease,transform 100ms ease`);
    const svg = icon(paths, 12.5, 1.9);
    btn.appendChild(svg);
    const span = label ? document.createElement("span") : null;
    if (span) { span.textContent = label; btn.appendChild(span); }
    addPress(btn, 0.92);
    btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
    return { btn, svg, span };
  }

  function styleCodeBar(st) {
    if (!st.barShell) return;
    const s = sampleCodeSurface(st);
    st.surface = s;
    setCss(st.barEl, `background-color:${s.barBg};border-top:1px solid ${s.divider};color:${s.text};border-bottom-left-radius:${s.radL};border-bottom-right-radius:${s.radR};border-left:${s.matchBorder};border-right:${s.matchBorder};border-bottom:${s.matchBorder}`);
    st.fadeMask.style.backgroundImage = s.fade;
    st.langPill.style.color = s.text;
    st.metaSep.style.color = s.muted;
    st.metaText.style.color = s.muted;
    st.liveDot.style.backgroundColor = s.live;

    const paint = (c, acc) => {
      const bg = acc ? s.accentSoft : "transparent";
      const fg = acc ? s.accent : s.muted;
      setCss(c.btn, `background-color:${bg};color:${fg}`);
      c.btn.onmouseenter = () => setCss(c.btn, `background-color:${acc ? s.accentSoft : s.ghostHover};color:${acc ? s.accent : s.text}`);
      c.btn.onmouseleave = () => setCss(c.btn, `background-color:${bg};color:${fg}`);
    };
    paint(st.copyCtrl, false);
    paint(st.expandCtrl, false);
    paint(st.fullCtrl, true);
  }

  function ensureCodeBar(st) {
    if (st.barShell && st.barShell.isConnected) return;
    const shell = document.createElement("div");
    shell.setAttribute(CODE_BAR_ATTR, "1");
    setCss(shell, "position:relative;width:100%;box-sizing:border-box;z-index:2;user-select:none");

    const fade = document.createElement("div");
    setCss(fade, "position:absolute;left:0;right:0;bottom:100%;height:40px;pointer-events:none;opacity:0;transition:opacity 180ms ease");
    const bar = document.createElement("div");
    setCss(bar, "display:flex;align-items:center;justify-content:space-between;gap:8px;height:36px;padding:0 8px 0 12px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,sans-serif;font-size:11px;line-height:1");

    const left = document.createElement("div");
    setCss(left, "display:flex;align-items:center;gap:6px;min-width:0;flex:1;cursor:pointer;height:100%");
    left.title = "Open fullscreen code viewer";
    left.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openViewer(st); });

    const liveDot = document.createElement("span");
    setCss(liveDot, "width:6px;height:6px;border-radius:50%;flex-shrink:0;display:none");
    const langPill = document.createElement("span");
    setCss(langPill, "font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;flex-shrink:0");
    const sep = document.createElement("span");
    sep.textContent = "·";
    setCss(sep, "opacity:0.5;flex-shrink:0");
    const meta = document.createElement("span");
    setCss(meta, "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;font-variant-numeric:tabular-nums");
    left.append(liveDot, langPill, sep, meta);

    const right = document.createElement("div");
    setCss(right, "display:flex;align-items:center;gap:3px;flex-shrink:0");

    const copyCtrl = makeGhostBtn(ICONS.copy, "", () => {
      copyText(st.code.textContent || "").then(() => {
        setSvgPaths(copyCtrl.svg, ICONS.check);
        copyCtrl.btn.style.color = (st.surface && st.surface.live) || getPalette().live;
        window.clearTimeout(st.copyTimer);
        st.copyTimer = window.setTimeout(() => {
          setSvgPaths(copyCtrl.svg, ICONS.copy);
          copyCtrl.btn.style.color = (st.surface && st.surface.muted) || getPalette().muted;
        }, 1400);
      });
    });
    copyCtrl.btn.title = "Copy code";

    const expandCtrl = makeGhostBtn(ICONS.chevDown, "Expand", () => {
      st.userExpanded = !st.userExpanded;
      animateCodeToggle(st, st.userExpanded);
    });
    expandCtrl.svg.style.transition = `transform 220ms ${EASE_OUT}`;
    const fullCtrl = makeGhostBtn(ICONS.full, "Full", () => openViewer(st));

    right.append(copyCtrl.btn, expandCtrl.btn, fullCtrl.btn);
    bar.append(left, right);
    shell.append(fade, bar);

    st.barShell = shell; st.fadeMask = fade; st.barEl = bar;
    st.liveDot = liveDot; st.langPill = langPill; st.metaSep = sep; st.metaText = meta;
    st.copyCtrl = copyCtrl; st.expandCtrl = expandCtrl; st.fullCtrl = fullCtrl;

    const canStack = (n) => {
      if (!n || n === document.body || n === document.documentElement) return false;
      const d = window.getComputedStyle(n);
      return d.display === "flex" || d.display === "inline-flex"
        ? d.flexDirection.startsWith("column")
        : d.display === "block" || d.display === "flow-root";
    };
    if (st.card && canStack(st.card)) { st.card.appendChild(shell); st.barMount = "card-end"; }
    else if (st.scroller.parentElement && canStack(st.scroller.parentElement)) { st.scroller.parentElement.insertBefore(shell, st.scroller.nextSibling); st.barMount = "after-scroll"; }
    else if (st.card && st.card.parentElement) { st.card.parentElement.insertBefore(shell, st.card.nextSibling); st.barMount = "after-card"; }

    styleCodeBar(st);
  }

  function syncPulse(dot, run, anim) {
    if (run && !noMotion() && typeof dot.animate === "function") {
      if (anim && anim.playState === "running") return anim;
      return dot.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0.35, transform: "scale(0.82)" }, { opacity: 1, transform: "scale(1)" }], { duration: 1100, iterations: Infinity, easing: "ease-in-out" });
    }
    if (anim) anim.cancel();
    return null;
  }

  function updateCodeBar(st) {
    if (!st.barShell) return;
    st.langPill.textContent = st.lang;
    st.metaText.textContent = (st.isStreaming ? "Live · " : "") + st.lineCount + (st.lineCount === 1 ? " line" : " lines");
    st.liveDot.style.display = st.isStreaming ? "inline-block" : "none";
    st.pulseAnim = syncPulse(st.liveDot, st.isStreaming, st.pulseAnim);
    st.expandCtrl.span.textContent = st.userExpanded ? "Collapse" : "Expand";
    st.expandCtrl.svg.style.transform = st.userExpanded ? "rotate(180deg)" : "rotate(0deg)";
    updateFade(st);
  }

  function cleanupCode(st) {
    releaseInstant(st);
    window.clearTimeout(st.copyTimer);
    if (st.pulseAnim) st.pulseAnim.cancel();
    if (st.onScroll) st.scroller.removeEventListener("scroll", st.onScroll);
    if (st.onEnter) st.scroller.removeEventListener("pointerenter", st.onEnter);
    if (st.barShell && st.barShell.parentNode) st.barShell.remove();
    codeStates.delete(st);
    codeStateMap.delete(st.pre);
  }

  function processCode(st, now) {
    if (!st.pre.isConnected || !st.code.isConnected) { cleanupCode(st); return false; }
    const raw = st.code.textContent || "";
    if (!st.init) {
      st.init = true; st.lastText = raw; st.lastLen = raw.length; st.lineCount = countLines(raw);
    } else if (raw.length !== st.lastLen || raw !== st.lastText) {
      st.lastText = raw; st.lastLen = raw.length; st.lastChange = now; st.isStreaming = true; st.lineCount = countLines(raw);
      kickReplyCheck();
    } else if (st.isStreaming && now - st.lastChange >= STREAM_IDLE_MS) {
      st.isStreaming = false;
    }
    if (st.lang === "code") {
      const det = detectLang(st.pre, st.code, st.card);
      if (det !== "code") st.lang = det;
    }

    const active = cfg.enabled && cfg.compactCode && isSupportedRoute() && st.lineCount >= cfg.minCodeLines;
    if (active) {
      ensureCodeBar(st);
      st.barShell.style.display = "block";
      if (!st.isAnimating) {
        if (!st.userExpanded) {
          clampInstant(st);
          if (st.isStreaming && st.autoScroll) st.scroller.scrollTop = st.scroller.scrollHeight;
        } else {
          releaseInstant(st);
          st.scroller.style.setProperty("border-bottom-left-radius", "0px", "important");
          st.scroller.style.setProperty("border-bottom-right-radius", "0px", "important");
        }
      }
      updateCodeBar(st);
    } else {
      releaseInstant(st);
      if (st.pulseAnim) { st.pulseAnim.cancel(); st.pulseAnim = null; }
      if (st.barShell) st.barShell.style.display = "none";
    }
    if (viewerState === st) renderViewer(false);
    return st.isStreaming;
  }

  function runStreamPoll() {
    streamTimer = 0;
    const now = performance.now();
    let keep = Boolean(viewerState);
    codeStates.forEach((s) => { if (processCode(s, now)) keep = true; });
    if (keep) streamTimer = window.setTimeout(runStreamPoll, STREAM_POLL_MS);
  }

  const kickStreamPoll = () => { if (!streamTimer) streamTimer = window.setTimeout(runStreamPoll, STREAM_POLL_MS); };

  function scanCodeBlocks() {
    const now = performance.now();
    let anyLive = false;
    codeStates.forEach((s) => { if (!s.pre.isConnected || !s.code.isConnected) cleanupCode(s); });
    const pres = document.querySelectorAll("pre");
    for (let i = 0; i < pres.length; i += 1) {
      const pre = pres[i];
      if (!(pre instanceof HTMLElement) || pre.closest("#" + HOST_ID) || pre.isContentEditable || pre.closest("[contenteditable='true']") || pre.closest(THINKING_EXCLUDE)) continue;
      if (pre.parentElement && pre.parentElement.closest("pre")) continue;
      const r = pre.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;

      let st = codeStateMap.get(pre);
      if (!st) {
        const s = resolveCodeStruct(pre);
        st = {
          pre: s.pre, code: s.code, scroller: s.scroller, card: s.card,
          lang: detectLang(s.pre, s.code, s.card),
          savedStyles: null, isClamped: false, isAnimating: false, animTimer: 0, copyTimer: 0,
          barMount: "", barShell: null, fadeMask: null, barEl: null, liveDot: null, pulseAnim: null,
          langPill: null, metaSep: null, metaText: null, copyCtrl: null, expandCtrl: null, fullCtrl: null,
          init: false, lastText: "", lastLen: 0, lastChange: 0, lineCount: 0,
          isStreaming: false, userExpanded: false, autoScroll: true, surface: null,
          onScroll: null, onEnter: null,
        };
        st.onScroll = () => {
          st.autoScroll = st.scroller.scrollHeight - st.scroller.scrollTop - st.scroller.clientHeight <= 28;
          updateFade(st);
          if (st.isClamped && codeScrollbar && cfg.customScrollbar) {
            hoveredCodeTarget = st.scroller;
            codeScrollbar.attach(st.scroller);
          }
        };
        st.onEnter = () => {
          if (st.isClamped && codeScrollbar && cfg.customScrollbar) {
            hoveredCodeTarget = st.scroller;
            codeScrollbar.attach(st.scroller);
          }
        };
        st.scroller.addEventListener("scroll", st.onScroll, { passive: true });
        st.scroller.addEventListener("pointerenter", st.onEnter, { passive: true });
        codeStateMap.set(pre, st);
        codeStates.add(st);
      }
      if (processCode(st, now)) anyLive = true;
    }
    if (anyLive || viewerState) kickStreamPoll();
  }

  function applyCompactAll() {
    const now = performance.now();
    codeStates.forEach((s) => { processCode(s, now); if (s.barShell) styleCodeBar(s); });
    syncDockBtnStates();
  }

  // -------------------- Fullscreen Code Viewer --------------------

  function makeViewerBtn(paths, label, onClick) {
    const btn = el("button", "qol-btn");
    btn.type = "button";
    const svg = icon(paths, 14, 1.85);
    const span = el("span", "", label);
    btn.append(svg, span);
    addPress(btn, 0.94);
    btn.addEventListener("click", onClick);
    return { btn, svg, span };
  }

  function renderViewer(force) {
    if (!viewerEl || !viewerBody || !viewerState) return;
    const connected = viewerState.code.isConnected;
    const raw = connected ? (viewerState.code.textContent || "") : viewerRenderedText;
    const live = connected && viewerState.isStreaming;
    viewerLivePill.style.display = live ? "inline-flex" : "none";
    viewerPulseAnim = syncPulse(viewerLiveDot, live, viewerPulseAnim);
    viewerWrapBtn.btn.classList.toggle("qol-btn-accent", cfg.viewerWrap);
    viewerLinesBtn.btn.classList.toggle("qol-btn-accent", cfg.viewerLineNums);

    if (!force && raw === viewerRenderedText) return;
    const dist = viewerBody.scrollHeight - viewerBody.scrollTop - viewerBody.clientHeight;
    const stick = force || (viewerAutoFollow && dist <= 56);
    const prevTop = viewerBody.scrollTop, prevLeft = viewerBody.scrollLeft;

    viewerRenderedText = raw;
    const lines = countLines(raw);
    const pal = getPalette();
    viewerLangBadge.textContent = viewerState.lang;
    viewerMeta.textContent = `${lines} ${lines === 1 ? "line" : "lines"} · ${live ? raw.length + " chars" : formatBytes(new Blob([raw]).size)}`;
    viewerBody.textContent = "";

    const font = "ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace";
    const size = isMobile() ? "12.5px" : "13px";
    const showGutter = cfg.viewerLineNums && (!cfg.viewerWrap || lines <= GUTTER_WRAP_LIMIT);

    if (!showGutter) {
      const pre = document.createElement("pre");
      setCss(pre, `margin:0;padding:14px 16px;font-family:${font};font-size:${size};line-height:1.55;tab-size:2;color:${pal.text};white-space:${cfg.viewerWrap ? "pre-wrap" : "pre"};overflow-wrap:${cfg.viewerWrap ? "anywhere" : "normal"}`);
      const c = document.createElement("code"); c.textContent = raw;
      pre.appendChild(c); viewerBody.appendChild(pre);
    } else if (!cfg.viewerWrap) {
      const row = document.createElement("div");
      setCss(row, "display:flex;align-items:stretch;min-width:max-content;min-height:100%");
      const digits = Math.max(2, String(lines).length);
      const nums = []; for (let i = 1; i <= lines; i += 1) nums.push(String(i));
      const gut = document.createElement("pre");
      gut.textContent = nums.join("\n");
      setCss(gut, `margin:0;padding:14px 10px 14px 12px;min-width:${digits}ch;text-align:right;font-family:${font};font-size:${size};line-height:1.55;background:${pal.gutterBg};color:${pal.gutterText};border-right:1px solid ${pal.divider};user-select:none;position:sticky;left:0;z-index:1;box-sizing:content-box`);
      const pre = document.createElement("pre");
      setCss(pre, `margin:0;padding:14px 18px 14px 14px;flex:1;font-family:${font};font-size:${size};line-height:1.55;white-space:pre;tab-size:2;color:${pal.text}`);
      const c = document.createElement("code"); c.textContent = raw;
      pre.appendChild(c); row.append(gut, pre); viewerBody.appendChild(row);
    } else {
      const arr = (raw.endsWith("\n") ? raw.slice(0, -1) : raw).split("\n");
      const digits = Math.max(2, String(arr.length).length);
      const grid = document.createElement("div");
      setCss(grid, `display:grid;grid-template-columns:calc(${digits}ch + 20px) minmax(0,1fr);font-family:${font};font-size:${size};line-height:1.55;padding:10px 0`);
      const frag = document.createDocumentFragment();
      for (let i = 0; i < arr.length; i += 1) {
        const g = document.createElement("div"); g.textContent = String(i + 1);
        setCss(g, `padding:0 10px 0 6px;text-align:right;color:${pal.gutterText};background:${pal.gutterBg};border-right:1px solid ${pal.divider};user-select:none;font-variant-numeric:tabular-nums`);
        const t = document.createElement("div"); t.textContent = arr[i];
        setCss(t, `padding:0 14px 0 12px;white-space:pre-wrap;overflow-wrap:anywhere;min-height:1.55em;tab-size:2;color:${pal.text}`);
        frag.append(g, t);
      }
      grid.appendChild(frag); viewerBody.appendChild(grid);
    }
    viewerBody.scrollTop = stick && viewerAutoFollow ? viewerBody.scrollHeight : prevTop;
    viewerBody.scrollLeft = prevLeft;
    syncAllOverlayScrollbars();
  }

  function openViewer(st) {
    ensureUi();
    hidePreview(true);
    closeSubPanels(true);
    viewerState = st;
    viewerRenderedText = "";
    viewerAutoFollow = st.isStreaming;
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setCss(viewerEl, "display:flex;opacity:1");
    viewerBody.scrollTop = 0;
    viewerBody.scrollLeft = 0;
    renderViewer(true);
    kickStreamPoll();
    animate(viewerEl, [{ opacity: 0, transform: "scale(0.97) translateY(12px)" }, { opacity: 1, transform: "scale(1) translateY(0)" }], { duration: 220, easing: EASE_OUT });
    try { window.history.pushState({ qolViewer: true }, "", window.location.href); viewerPushedHistory = true; } catch (_) { viewerPushedHistory = false; }
    window.setTimeout(() => viewerCloseBtn && viewerCloseBtn.btn.focus(), 20);
  }

  function closeViewer(fromPop) {
    if (!viewerState && (!viewerEl || viewerEl.style.display === "none")) return;
    viewerState = null;
    viewerRenderedText = "";
    if (viewerPulseAnim) { viewerPulseAnim.cancel(); viewerPulseAnim = null; }
    document.body.style.overflow = savedBodyOverflow;
    if (!fromPop && viewerPushedHistory && window.history.state && window.history.state.qolViewer) {
      viewerPushedHistory = false;
      ignorePopState = true;
      try { window.history.back(); } catch (_) { ignorePopState = false; }
    } else {
      viewerPushedHistory = false;
    }
    animateOut(viewerEl, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.975) translateY(10px)" }], { duration: 160, easing: EASE_OUT }, () => {
      if (!viewerState) { setCss(viewerEl, "display:none;opacity:0"); syncAllOverlayScrollbars(); }
    });
  }

  // -------------------- Paste to .TXT --------------------

  function resolveTxtName() {
    return (
      sanitizeFilename(txtNameInput ? txtNameInput.value : "", ".txt") ||
      sanitizeFilename(cfg.txtDefaultName, ".txt") ||
      `snippet-${randomToken(8)}.txt`
    );
  }

  function attachFile(file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    const inputs = Array.from(document.querySelectorAll('input[type="file"]')).filter((inp) => {
      const acc = (inp.getAttribute("accept") || "").toLowerCase();
      return !acc || acc.includes("txt") || acc.includes("text") || acc.includes("*/*");
    });
    const inp = inputs[inputs.length - 1];
    if (inp) {
      try {
        inp.files = dt.files;
        inp.dispatchEvent(new Event("input", { bubbles: true }));
        inp.dispatchEvent(new Event("change", { bubbles: true }));
        return "Attached: " + file.name;
      } catch (_) {}
    }
    const target = findComposer() || document.querySelector("form,main") || document.body;
    const fire = (ev) => !target.dispatchEvent(ev);
    fire(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
    fire(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
    let ok = fire(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
    if (!ok) {
      try { ok = fire(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt })); } catch (_) {}
    }
    return ok ? "Sent to chat: " + file.name : "Couldn't attach automatically — download and add manually.";
  }

  function refreshTxtFile() {
    if (!txtArea || !txtDragChip) return;
    const raw = txtArea.value;
    if (!raw.trim()) {
      preparedFile = null;
      txtDragChip.style.display = "none";
      txtDot.style.display = "none";
      handleDot.style.display = "none";
      if (txtMetaBadge) txtMetaBadge.textContent = "0 lines";
      handlePulseAnim = syncPulse(handleDot, false, handlePulseAnim);
      return;
    }
    const lines = countLines(raw);
    const bytes = new Blob([raw]).size;
    if (txtMetaBadge) txtMetaBadge.textContent = `${lines} ${lines === 1 ? "line" : "lines"} · ${formatBytes(bytes)}`;
    const name = resolveTxtName();
    preparedFile = new File([raw], name, { type: "text/plain", lastModified: Date.now() });
    txtDragLabel.textContent = "Drag to chat: " + name;
    txtDragChip.style.display = "flex";
    txtDot.style.display = "block";
    handleDot.style.display = "block";
    handlePulseAnim = syncPulse(handleDot, true, handlePulseAnim);
  }

  // -------------------- Prompt Library UI --------------------

  function renderLibrary() {
    if (!libListBody) return;
    const q = (libSearchInput ? libSearchInput.value : "").trim().toLowerCase();
    libListBody.textContent = "";
    const items = savedPrompts.filter((p) => !q || p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q));
    if (!items.length) {
      const empty = el("div", "qol-muted", "No saved prompts.");
      empty.style.cssText = "padding:16px 8px;text-align:center";
      libListBody.appendChild(empty);
      return;
    }
    items.forEach((p) => {
      const card = el("div", "qol-card");
      const top = el("div", "qol-row");
      top.style.justifyContent = "space-between";
      const t = el("span", "", p.title);
      t.style.cssText = "font-size:12px;font-weight:650";
      const acts = el("div", "qol-row");
      acts.style.gap = "4px";

      const ins = el("button", "qol-mini-btn accent", "Insert");
      ins.type = "button";
      ins.addEventListener("click", () => {
        insertIntoComposer(p.content, false);
        setLibraryOpen(false, false);
        showToast("Inserted: " + p.title);
      });
      const ed = el("button", "qol-mini-btn"); ed.type = "button"; ed.title = "Edit"; ed.appendChild(icon(ICONS.edit, 12, 1.9));
      ed.addEventListener("click", () => {
        editingPromptId = p.id; libTitleInput.value = p.title; libContentInput.value = p.content;
        libFormBox.style.display = "flex"; libTitleInput.focus();
      });
      const del = el("button", "qol-mini-btn danger"); del.type = "button"; del.title = "Delete"; del.appendChild(icon(ICONS.trash, 12, 1.9));
      del.addEventListener("click", () => {
        savedPrompts = savedPrompts.filter((x) => x.id !== p.id);
        setStore("prompts", savedPrompts);
        renderLibrary();
        showToast("Deleted prompt");
      });
      acts.append(ins, ed, del);
      top.append(t, acts);
      const body = el("div", "qol-muted", p.content);
      body.style.cssText = "white-space:pre-wrap;max-height:56px;overflow:hidden";
      card.append(top, body);
      libListBody.appendChild(card);
    });
    syncAllOverlayScrollbars();
  }

  // -------------------- Jump Rail & Mouse Wheel Navigation --------------------

  function styleTick(i) {
    const node = tickNodes[i], entry = prompts[i];
    if (!node || !entry) return;
    const p = getPalette();
    const active = i === activeIndex;
    const dist = hoveredIndex >= 0 ? Math.abs(i - hoveredIndex) : 99;
    let w = Math.round(9 + clamp(entry.charLength / 140, 0, 1) * 7);
    let h = 2.5, col = p.tickIdle, op = 0.88, glow = "none";
    if (active) { w = Math.max(w, 19); h = 3.2; col = p.accent; glow = p.accentGlow; op = 1; }
    if (dist === 0) { w = 25; h = 3.8; col = active ? p.accent : p.tickHover; op = 1; }
    else if (dist === 1) { w = Math.max(w, 18); h = 3; col = active ? p.accent : p.tickNear; op = 0.96; }
    else if (dist === 2) { w = Math.max(w, 14); op = 0.92; }
    setCss(node.bar, `width:${w}px;height:${h}px;background:${col};box-shadow:${glow};opacity:${op}`);
  }

  const styleAllTicks = () => { for (let i = 0; i < tickNodes.length; i += 1) styleTick(i); };

  function updateCounter() {
    if (counterPill) counterPill.textContent = prompts.length ? `${activeIndex >= 0 ? activeIndex + 1 : 1}/${prompts.length}` : "0";
  }

  function ensureActiveTickVisible() {
    if (!ticksBox || activeIndex < 0 || !tickNodes[activeIndex] || ticksBox.scrollHeight <= ticksBox.clientHeight + 2) return;
    const r = tickNodes[activeIndex].row;
    if (r.offsetTop < ticksBox.scrollTop + 10) ticksBox.scrollTop = Math.max(0, r.offsetTop - 10);
    else if (r.offsetTop + r.offsetHeight > ticksBox.scrollTop + ticksBox.clientHeight - 10) {
      ticksBox.scrollTop = r.offsetTop + r.offsetHeight - ticksBox.clientHeight + 10;
    }
  }

  function rebuildTicks() {
    ticksBox.textContent = "";
    tickNodes = [];
    const align = cfg.side === "left" ? "flex-start" : "flex-end";
    const pad = cfg.side === "left" ? "0 0 0 5px" : "0 5px 0 0";
    for (let i = 0; i < prompts.length; i += 1) {
      const row = el("div", "qol-tick-row");
      row.setAttribute("role", "button");
      row.setAttribute("aria-label", `Jump to prompt ${i + 1}`);
      setCss(row, `justify-content:${align};padding:${pad}`);
      const bar = el("div", "qol-tick-bar");
      row.appendChild(bar);
      ticksBox.appendChild(row);
      tickNodes.push({ row, bar });
    }
    styleAllTicks();
  }

  function updateActivePrompt() {
    activeRaf = 0;
    if (!prompts.length) { activeIndex = -1; updateCounter(); return; }
    const scroller = findMainScrollContainer(prompts[0].element);
    const root = isRootScroller(scroller);
    const boundsTop = root ? 0 : scroller.getBoundingClientRect().top;
    const boundsH = root ? window.innerHeight : scroller.clientHeight;
    const focal = boundsTop + boundsH * 0.28;
    let best = 0, bestDist = Infinity, lastPassed = -1;

    for (let i = 0; i < prompts.length; i += 1) {
      const n = prompts[i].element;
      if (!n.isConnected) continue;
      const top = n.getBoundingClientRect().top;
      if (top <= focal) lastPassed = i;
      const d = Math.abs(top - focal);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    const next = lastPassed >= 0 ? lastPassed : best;
    if (next !== activeIndex) {
      const old = activeIndex;
      activeIndex = next;
      if (old >= 0) styleTick(old);
      styleTick(activeIndex);
      updateCounter();
      ensureActiveTickVisible();
      if (listOpen) renderList(listInput.value);
    } else {
      updateCounter();
    }
  }

  const scheduleActiveUpdate = () => { if (!activeRaf) activeRaf = window.requestAnimationFrame(updateActivePrompt); };

  function showPreview(idx, autoFadeMs) {
    window.clearTimeout(previewAutoHideTimer);
    if (!previewCard || !railOpen || idx < 0 || idx >= prompts.length) { hidePreview(false); return; }
    const prev = hoveredIndex;
    hoveredIndex = idx;
    for (let i = Math.max(0, Math.min(prev < 0 ? idx : prev, idx) - 2); i <= Math.min(tickNodes.length - 1, Math.max(prev, idx) + 2); i += 1) {
      styleTick(i);
    }
    const entry = prompts[idx], tick = tickNodes[idx];
    if (!entry || !tick) return;

    previewBadge.textContent = "#" + (idx + 1);
    previewStatus.textContent = idx === activeIndex ? "Current" : "";
    previewStatus.style.display = idx === activeIndex ? "inline" : "none";
    previewMeta.textContent = entry.isMedia
      ? "Media"
      : entry.isEmpty
        ? "Prompt"
        : `${entry.wordCount} ${entry.wordCount === 1 ? "word" : "words"}`;
    previewText.textContent = entry.preview;

    const first = !previewVisible;
    previewVisible = true;
    previewCard.style.display = "block";
    const rRect = tick.row.getBoundingClientRect();
    const railRect = railPanel.getBoundingClientRect();
    const cRect = previewCard.getBoundingClientRect();
    const cW = Math.max(196, cRect.width || 256), cH = Math.max(52, cRect.height || 72);
    const left = clamp(cfg.side === "left" ? railRect.right + 10 : railRect.left - cW - 10, 8, Math.max(8, window.innerWidth - cW - 8));
    const top = clamp(rRect.top + rRect.height / 2 - cH / 2, 10, Math.max(10, window.innerHeight - cH - 10));

    if (first) {
      previewCard.style.transition = "opacity 120ms ease";
      previewCard.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) scale(0.96)`;
      void previewCard.offsetHeight;
      previewCard.style.transition = `transform 110ms ${EASE_OUT}, opacity 120ms ease`;
    }
    previewCard.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) scale(1)`;
    previewCard.style.opacity = "1";

    if (autoFadeMs) previewAutoHideTimer = window.setTimeout(() => hidePreview(false), autoFadeMs);
  }

  function hidePreview(instant) {
    window.clearTimeout(previewAutoHideTimer);
    const old = hoveredIndex;
    hoveredIndex = -1;
    if (old >= 0) for (let i = Math.max(0, old - 2); i <= Math.min(tickNodes.length - 1, old + 2); i += 1) styleTick(i);
    previewVisible = false;
    if (!previewCard) return;
    previewCard.style.opacity = "0";
    if (instant) previewCard.style.display = "none";
    else window.setTimeout(() => { if (!previewVisible && previewCard) previewCard.style.display = "none"; }, 130);
  }

  function stepFlash(now) {
    if (!flashTarget || !flashTarget.isConnected || !flashEl) {
      flashRaf = 0; flashEl.style.display = "none"; return;
    }
    const elapsed = now - flashStartMs;
    if (elapsed >= FLASH_DURATION_MS) { flashRaf = 0; flashTarget = null; flashEl.style.display = "none"; return; }
    const r = flashTarget.getBoundingClientRect();
    const t = elapsed / FLASH_DURATION_MS;
    const padX = 14 - 8 * clamp(t / 0.22, 0, 1);
    const padY = 10 - 6 * clamp(t / 0.22, 0, 1);
    const a = t < 0.14 ? t / 0.14 : Math.pow(1 - (t - 0.14) / 0.86, 1.85);
    setCss(flashEl, `display:block;left:${Math.max(2, r.left - padX)}px;top:${Math.max(2, r.top - padY)}px;width:${Math.max(24, Math.min(window.innerWidth - 6, r.width + padX * 2))}px;height:${Math.max(20, r.height + padY * 2)}px;opacity:${clamp(a, 0, 1).toFixed(3)}`);
    flashRaf = window.requestAnimationFrame(stepFlash);
  }

  function jumpToPrompt(idx, showFlashPreview) {
    if (idx < 0 || idx >= prompts.length) return;
    const entry = prompts[idx];
    if (!entry || !entry.element.isConnected) { refreshAll(true); return; }
    const scroller = findMainScrollContainer(entry.element);
    const root = isRootScroller(scroller);
    const r = entry.element.getBoundingClientRect();
    const bTop = root ? 0 : scroller.getBoundingClientRect().top;
    const bH = root ? window.innerHeight : scroller.clientHeight;
    const offset = Math.min(92, Math.max(58, bH * 0.11));
    const behavior = cfg.railSmooth && !noMotion() ? "smooth" : "instant";

    if (root) {
      window.scrollTo({ top: Math.max(0, window.scrollY + r.top - offset), behavior });
    } else {
      const targetTop = scroller.scrollTop + (r.top - bTop) - offset;
      scroller.scrollTo({ top: clamp(targetTop, 0, Math.max(0, scroller.scrollHeight - scroller.clientHeight)), behavior });
    }
    const old = activeIndex;
    activeIndex = idx;
    if (old >= 0) styleTick(old);
    styleTick(activeIndex);
    updateCounter();
    ensureActiveTickVisible();
    if (showFlashPreview) showPreview(idx, 950);
    if (cfg.railFlash && !noMotion()) {
      flashTarget = entry.element;
      flashStartMs = performance.now();
      if (!flashRaf) flashRaf = window.requestAnimationFrame(stepFlash);
    }
  }

  function handleRailWheel(e) {
    if (!cfg.railWheelJump || !prompts.length) return;
    e.preventDefault();
    e.stopPropagation();
    const now = performance.now();
    wheelDeltaAcc += e.deltaY;
    if (Math.abs(wheelDeltaAcc) < WHEEL_STEP_THRESHOLD || now - lastWheelJumpMs < WHEEL_COOLDOWN_MS) return;
    const rawDir = wheelDeltaAcc > 0 ? 1 : -1;
    wheelDeltaAcc = 0;
    lastWheelJumpMs = now;
    const dir = cfg.railWheelInvert ? -rawDir : rawDir;
    const base = activeIndex < 0 ? 0 : activeIndex;
    const next = clamp(base + dir, 0, prompts.length - 1);
    if (!railOpen) setRailOpen(true, false);
    if (next !== activeIndex) jumpToPrompt(next, true);
    else showPreview(next, 700);
  }

  function tickAt(y) {
    let best = 0, bestDist = Infinity;
    for (let i = 0; i < tickNodes.length; i += 1) {
      const r = tickNodes[i].row.getBoundingClientRect();
      const d = Math.abs(y - (r.top + r.height / 2));
      if (d < bestDist) { bestDist = d; best = i; }
    }
    return tickNodes.length ? best : -1;
  }

  // -------------------- Panels & Positioning --------------------

  function posRail() {
    if (!railPanel || !dockEl) return;
    const dr = dockEl.getBoundingClientRect();
    const left = cfg.side === "left" ? dr.right + 8 : dr.left - 50;
    setCss(railPanel, `left:${clamp(left, 6, window.innerWidth - 48)}px;top:${clamp(cfg.dockTopPct, 20, 80)}%`);
  }

  function posPopover(panel, anchor, prefW, prefH) {
    if (!panel || !anchor) return;
    const ar = anchor.getBoundingClientRect();
    const w = Math.min(prefW, Math.max(228, window.innerWidth - (isMobile() ? 94 : 68)));
    const rawL = cfg.side === "left" ? ar.right + 9 : ar.left - w - 9;
    const left = clamp(rawL, 8, Math.max(8, window.innerWidth - w - 8));
    const h = Math.min(prefH, Math.max(240, window.innerHeight - 32));
    const top = clamp((window.innerHeight * (clamp(cfg.dockTopPct, 20, 80) / 100)) - h / 2, 14, Math.max(14, window.innerHeight - h - 14));
    setCss(panel, `width:${w}px;max-height:${h}px;height:auto;left:${left}px;top:${top}px`);
  }

  function slideIn(panel, centered) {
    const y = centered ? "translateY(-50%) " : "";
    animate(panel, [{ opacity: 0, transform: `${y}translateX(${sideDir() * 14}px) scale(0.94)` }, { opacity: 1, transform: `${y}translateX(0) scale(1)` }], { duration: 220, easing: EASE_SPRING });
  }

  function slideOut(panel, centered, stillOpen) {
    const y = centered ? "translateY(-50%) " : "";
    animateOut(panel, [{ opacity: 1, transform: `${y}translateX(0) scale(1)` }, { opacity: 0, transform: `${y}translateX(${sideDir() * 10}px) scale(0.95)` }], { duration: 150, easing: EASE_OUT }, () => {
      if (!stillOpen()) { panel.style.display = "none"; syncAllOverlayScrollbars(); }
    });
  }

  function renderList(query) {
    const q = (query || "").trim().toLowerCase();
    listBody.textContent = "";
    filteredRows = [];
    const matches = prompts.filter((p) => !q || p.searchText.includes(q));
    if (listFocusIdx >= matches.length) listFocusIdx = Math.max(0, matches.length - 1);
    if (!matches.length) {
      const em = el("div", "qol-muted", "No matching prompts.");
      em.style.cssText = "padding:18px 8px;text-align:center";
      listBody.appendChild(em);
      return;
    }
    matches.forEach((p, idx) => {
      const btn = el("button", "qol-list-row" + (p.index === activeIndex ? " is-current" : "") + (idx === listFocusIdx ? " is-focus" : ""));
      btn.type = "button";
      const num = el("span", "", "#" + (p.index + 1));
      num.style.cssText = `flex-shrink:0;min-width:24px;padding-top:1px;font-size:11px;font-weight:650;font-variant-numeric:tabular-nums;color:${p.index === activeIndex ? "var(--qol-accent)" : "var(--qol-muted)"}`;
      const txt = el("span", "", p.preview);
      txt.style.cssText = "flex:1;font-size:12.5px;line-height:1.38;word-break:break-word;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden";
      btn.append(num, txt);
      btn.addEventListener("mouseenter", () => { listFocusIdx = idx; });
      btn.addEventListener("click", () => { setListOpen(false, false); jumpToPrompt(p.index, false); });
      listBody.appendChild(btn);
      filteredRows.push({ btn, idx: p.index });
    });
    syncAllOverlayScrollbars();
  }

  function closeOtherPanels(except) {
    if (except !== "list" && listOpen) setListOpen(false, true);
    if (except !== "lib" && libraryOpen) setLibraryOpen(false, true);
    if (except !== "txt" && txtOpen) setTxtOpen(false, true);
    if (except !== "exp" && exportOpen) setExportOpen(false, true);
    if (except !== "set" && settingsOpen) setSettingsOpen(false, true);
  }

  function setListOpen(open, instant) {
    if (open) {
      if (!prompts.length) { showToast("No prompts in this chat yet"); return; }
      clearDockIdleTimer();
      hidePreview(true); listOpen = true; listFocusIdx = Math.max(0, activeIndex);
      listTitle.textContent = `Your Prompts (${prompts.length})`;
      listInput.value = "";
      listPopover.style.display = "flex";
      posPopover(listPopover, railOpen ? railPanel : dockEl, 304, 420);
      renderList("");
      if (!instant) slideIn(listPopover, false);
      window.setTimeout(() => listOpen && listInput.focus(), 20);
    } else if (listOpen || listPopover.style.display !== "none") {
      listOpen = false;
      instant ? (listPopover.style.display = "none") : slideOut(listPopover, false, () => listOpen);
      scheduleDockAutoCollapse();
    }
    syncDockBtnStates();
    syncAllOverlayScrollbars();
  }

  function setLibraryOpen(open, instant) {
    if (open) {
      clearDockIdleTimer();
      closeOtherPanels("lib"); if (railOpen) setRailOpen(false, true); hidePreview(true);
      libraryOpen = true; libraryPanel.style.display = "flex";
      posPopover(libraryPanel, dockEl, 356, 480);
      renderLibrary();
      if (!instant) slideIn(libraryPanel, false);
    } else if (libraryOpen || libraryPanel.style.display !== "none") {
      libraryOpen = false;
      instant ? (libraryPanel.style.display = "none") : slideOut(libraryPanel, false, () => libraryOpen);
      scheduleDockAutoCollapse();
    }
    syncDockBtnStates(); syncDockOpacity(); syncAllOverlayScrollbars();
  }

  function setTxtOpen(open, instant) {
    if (open) {
      clearDockIdleTimer();
      closeOtherPanels("txt"); if (railOpen) setRailOpen(false, true); hidePreview(true);
      txtOpen = true; txtPanel.style.display = "flex";
      posPopover(txtPanel, dockEl, 344, 470);
      if (!instant) slideIn(txtPanel, false);
      window.setTimeout(() => txtOpen && txtArea.focus(), 20);
    } else if (txtOpen || txtPanel.style.display !== "none") {
      txtOpen = false;
      instant ? (txtPanel.style.display = "none") : slideOut(txtPanel, false, () => txtOpen);
      scheduleDockAutoCollapse();
    }
    syncDockBtnStates(); syncDockOpacity(); syncAllOverlayScrollbars();
  }

  function setExportOpen(open, instant) {
    if (open) {
      clearDockIdleTimer();
      closeOtherPanels("exp"); if (railOpen) setRailOpen(false, true); hidePreview(true);
      exportOpen = true;
      const curMsgs = collectDomSnapshot().length;
      const apiHint = adapter.name === "chatgpt" && cfg.exportUseChatGptApi && /\/c\//.test(window.location.pathname) ? " · Full API ready" : "";
      exportCountEl.textContent = `${curMsgs} loaded in view${apiHint}. Long chats auto-scan top to bottom.`;
      exportProgressEl.textContent = exportCache && exportCache.url === window.location.href
        ? `Cached full scan: ${exportCache.data.messages.length} msgs`
        : "";
      exportPanel.style.display = "flex";
      posPopover(exportPanel, dockEl, 300, 340);
      if (!instant) slideIn(exportPanel, false);
    } else if (exportOpen || exportPanel.style.display !== "none") {
      exportOpen = false;
      instant ? (exportPanel.style.display = "none") : slideOut(exportPanel, false, () => exportOpen);
      scheduleDockAutoCollapse();
    }
    syncDockBtnStates(); syncDockOpacity(); syncAllOverlayScrollbars();
  }

  function setSettingsOpen(open, instant) {
    if (open) {
      clearDockIdleTimer();
      closeOtherPanels("set"); if (railOpen) setRailOpen(false, true); hidePreview(true);
      settingsOpen = true; settingsPanel.style.display = "flex";
      posPopover(settingsPanel, dockEl, 346, Math.min(580, window.innerHeight - 36));
      settingsBody.style.maxHeight = Math.max(180, Math.min(520, window.innerHeight - 96)) + "px";
      settingsSyncFns.forEach((fn) => fn());
      if (!instant) slideIn(settingsPanel, false);
    } else if (settingsOpen || settingsPanel.style.display !== "none") {
      settingsOpen = false;
      instant ? (settingsPanel.style.display = "none") : slideOut(settingsPanel, false, () => settingsOpen);
      scheduleDockAutoCollapse();
    }
    syncDockBtnStates(); syncDockOpacity(); syncAllOverlayScrollbars();
  }

  function setRailOpen(open, instant) {
    if (open) {
      if (!prompts.length) { showToast("No prompts in this chat yet"); return; }
      clearDockIdleTimer();
      closeOtherPanels(null);
      railOpen = true; railPanel.style.display = "flex";
      posRail(); updateCounter(); ensureActiveTickVisible();
      if (!instant) slideIn(railPanel, true);
    } else {
      hidePreview(true);
      if (listOpen) setListOpen(false, instant);
      if (railOpen || railPanel.style.display !== "none") {
        railOpen = false;
        instant ? (railPanel.style.display = "none") : slideOut(railPanel, true, () => railOpen);
        scheduleDockAutoCollapse();
      }
    }
    syncDockBtnStates(); syncDockOpacity();
  }

  function closeSubPanels(instant) {
    closeOtherPanels(null);
    setRailOpen(false, instant);
    closeSlashMenu();
  }

  function setDockCollapsed(collapsed, anim) {
    clearDockIdleTimer();
    saveCfg("collapsed", collapsed);
    if (!cfg.enabled || !isSupportedRoute()) {
      dockEl.style.display = "none"; handleBtn.style.display = "none"; closeSubPanels(true); return;
    }
    if (collapsed) {
      closeSubPanels(!anim);
      if (anim && dockEl.style.display !== "none") {
        animateOut(dockEl, [{ opacity: 1, transform: "translateY(-50%) scale(1)" }, { opacity: 0, transform: `translateY(-50%) translateX(${sideDir() * 14}px) scale(0.92)` }], { duration: 150, easing: EASE_OUT }, () => {
          if (!cfg.collapsed) return;
          dockEl.style.display = "none"; handleBtn.style.display = "flex";
        });
      } else {
        dockEl.style.display = "none"; handleBtn.style.display = "flex";
      }
    } else {
      handleBtn.style.display = "none"; dockEl.style.display = "flex"; syncDockOpacity();
      if (anim) animate(dockEl, [{ opacity: 0, transform: `translateY(-50%) translateX(${sideDir() * 16}px) scale(0.92)` }, { opacity: 1, transform: "translateY(-50%) scale(1)" }], { duration: 220, easing: EASE_SPRING });
      scheduleDockAutoCollapse();
    }
  }

  function syncDockOpacity() {
    if (!dockEl) return;
    const solid = dockHovered || hasOpenPanel();
    const idle = cfg.dockOpacity === "subtle" ? "0.52" : cfg.dockOpacity === "solid" ? "1" : (isMobile() ? "0.9" : "0.82");
    dockEl.style.opacity = solid ? "1" : idle;
  }

  function syncDockBtnStates() {
    if (!railBtn) return;
    railBtn.classList.toggle("is-active", railOpen);
    libraryBtn.classList.toggle("is-active", libraryOpen);
    txtBtn.classList.toggle("is-active", txtOpen);
    exportBtn.classList.toggle("is-active", exportOpen);
    codeBtn.classList.toggle("is-active", cfg.compactCode);
    settingsBtn.classList.toggle("is-active", settingsOpen);
    searchBtn.classList.toggle("is-active", listOpen);
    railBtn.style.opacity = prompts.length || railOpen ? "1" : "0.45";
    codeBtn.title = `Compact code blocks: ${cfg.compactCode ? "ON" : "OFF"}`;
  }

  function syncSide() {
    if (!dockEl) return;
    dockEl.dataset.side = cfg.side;
    handleBtn.dataset.side = cfg.side;
    setSvgPaths(handleIcon, cfg.side === "left" ? ICONS.chevRight : ICONS.chevLeft);
    setSvgPaths(collapseBtn.firstChild, cfg.side === "left" ? ICONS.chevLeft : ICONS.chevRight);
    if (railOpen) posRail();
    if (listOpen) posPopover(listPopover, railOpen ? railPanel : dockEl, 304, 420);
    if (libraryOpen) posPopover(libraryPanel, dockEl, 356, 480);
    if (txtOpen) posPopover(txtPanel, dockEl, 344, 470);
    if (exportOpen) posPopover(exportPanel, dockEl, 300, 340);
    if (settingsOpen) posPopover(settingsPanel, dockEl, 346, Math.min(580, window.innerHeight - 36));
    rebuildTicks();
  }

  // -------------------- Settings Control Builders --------------------

  function addSection(title) {
    settingsBody.appendChild(el("div", "qol-sec-label", title));
  }

  function addToggle(label, sub, key, onChange) {
    const row = el("div", "qol-set-row");
    const meta = el("div", "qol-set-meta");
    meta.appendChild(el("span", "qol-set-name", label));
    if (sub) meta.appendChild(el("span", "qol-set-sub", sub));
    const btn = el("button", "qol-toggle"); btn.type = "button";
    const sync = () => {
      const on = Boolean(cfg[key]);
      btn.textContent = on ? "ON" : "OFF";
      btn.classList.toggle("is-on", on);
    };
    btn.addEventListener("click", () => {
      saveCfg(key, !cfg[key]);
      sync();
      if (onChange) onChange(cfg[key]);
    });
    sync();
    settingsSyncFns.push(sync);
    row.append(meta, btn);
    settingsBody.appendChild(row);
  }

  function addSelect(label, sub, key, options, onChange) {
    const row = el("div", "qol-set-row");
    const meta = el("div", "qol-set-meta");
    meta.appendChild(el("span", "qol-set-name", label));
    if (sub) meta.appendChild(el("span", "qol-set-sub", sub));
    const sel = el("select", "qol-select");
    options.forEach(([val, txt]) => {
      const o = document.createElement("option");
      o.value = String(val); o.textContent = txt;
      sel.appendChild(o);
    });
    const sync = () => { sel.value = String(cfg[key]); };
    sel.addEventListener("change", () => {
      const v = typeof DEFAULTS[key] === "number" ? Number(sel.value) : sel.value;
      saveCfg(key, v);
      if (onChange) onChange(v);
    });
    sync();
    settingsSyncFns.push(sync);
    row.append(meta, sel);
    settingsBody.appendChild(row);
  }

  function addRange(label, sub, key, min, max, step, fmt, onInput, onCommit) {
    const row = el("div", "qol-set-row");
    const meta = el("div", "qol-set-meta");
    const nameEl = el("span", "qol-set-name", `${label} · ${fmt(cfg[key])}`);
    meta.appendChild(nameEl);
    if (sub) meta.appendChild(el("span", "qol-set-sub", sub));
    const inp = el("input", "qol-range");
    inp.type = "range"; inp.min = String(min); inp.max = String(max); inp.step = String(step);
    const sync = () => { inp.value = String(cfg[key]); nameEl.textContent = `${label} · ${fmt(cfg[key])}`; };
    inp.addEventListener("input", () => {
      const v = Number(inp.value);
      saveCfg(key, v);
      nameEl.textContent = `${label} · ${fmt(v)}`;
      if (onInput) onInput(v);
    });
    if (onCommit) {
      inp.addEventListener("change", () => onCommit(Number(inp.value)));
    }
    sync();
    settingsSyncFns.push(sync);
    row.append(meta, inp);
    settingsBody.appendChild(row);
  }

  function addAccentSwatches() {
    const row = el("div", "qol-set-row");
    const meta = el("div", "qol-set-meta");
    meta.append(el("span", "qol-set-name", "Accent color"), el("span", "qol-set-sub", "Highlights, ticks & scrollbar"));
    const wrap = el("div", "qol-swatches");
    const btns = {};
    Object.keys(ACCENTS).forEach((k) => {
      const b = el("button", "qol-swatch"); b.type = "button"; b.title = k;
      b.style.background = currentTheme === "dark" ? ACCENTS[k].dark : ACCENTS[k].light;
      b.addEventListener("click", () => { saveCfg("accentColor", k); refreshAll(true); });
      wrap.appendChild(b); btns[k] = b;
    });
    const sync = () => {
      Object.keys(btns).forEach((k) => {
        btns[k].style.background = currentTheme === "dark" ? ACCENTS[k].dark : ACCENTS[k].light;
        btns[k].classList.toggle("is-on", cfg.accentColor === k);
      });
    };
    sync();
    settingsSyncFns.push(sync);
    row.append(meta, wrap);
    settingsBody.appendChild(row);
  }

  // -------------------- Build UI --------------------

  function makeDockButton(paths, title, onClick, size) {
    const b = el("button", "qol-icon-btn");
    b.type = "button"; b.title = title; b.setAttribute("aria-label", title);
    b.appendChild(icon(paths, size || 15, 1.85));
    addPress(b, 0.88);
    b.addEventListener("click", onClick);
    return b;
  }

  function makePanelTitle(iconPaths, titleText) {
    const wrap = el("div", "qol-panel-title-wrap");
    const ic = el("div", "qol-head-icon");
    ic.appendChild(icon(iconPaths, 14, 1.9));
    wrap.append(ic, el("span", "qol-panel-title", titleText));
    return wrap;
  }

  function ensureUi() {
    if (hostEl) {
      if (!hostEl.isConnected) document.documentElement.appendChild(hostEl);
      return;
    }
    hostEl = document.createElement("div");
    hostEl.id = HOST_ID;
    setCss(hostEl, "position:fixed !important;inset:0 !important;width:auto !important;height:auto !important;pointer-events:none !important;z-index:2147483647 !important;display:block !important;visibility:visible !important;opacity:1 !important;background:transparent !important;border:0 !important;margin:0 !important;padding:0 !important");
    shadowRoot = hostEl.attachShadow({ mode: "open" });

    shadowStyleEl = document.createElement("style");
    shadowStyleEl.textContent = buildShadowCss();
    shadowRoot.appendChild(shadowStyleEl);

    // Handle & Dock
    handleBtn = el("button", "qol-handle"); handleBtn.type = "button";
    handleBtn.title = "Open AI Chat QoL Suite"; handleBtn.setAttribute("aria-label", "Open AI Chat QoL Suite");
    handleIcon = icon(ICONS.chevLeft, 14, 2);
    handleDot = el("span", "qol-dot");
    handleBtn.append(handleIcon, handleDot);
    handleBtn.addEventListener("click", () => setDockCollapsed(false, true));

    dockEl = el("nav", "qol-dock"); dockEl.setAttribute("aria-label", "AI Chat QoL dock");
    dockEl.addEventListener("mouseenter", () => {
      dockHovered = true;
      clearDockIdleTimer();
      syncDockOpacity();
    });
    dockEl.addEventListener("mouseleave", () => {
      dockHovered = false;
      syncDockOpacity();
      scheduleDockAutoCollapse();
    });

    railBtn = makeDockButton(ICONS.rail, "Jump Rail · wheel to jump (Alt+J)", () => setRailOpen(!railOpen, false));
    railBtn.addEventListener("wheel", handleRailWheel, { passive: false });
    libraryBtn = makeDockButton(ICONS.library, "Prompt Library (Alt+L)", () => setLibraryOpen(!libraryOpen, false));
    txtBtn = makeDockButton(ICONS.txt, "Paste to .TXT (Alt+U)", () => setTxtOpen(!txtOpen, false));
    txtDot = el("span", "qol-txt-dot"); txtBtn.appendChild(txtDot);
    exportBtn = makeDockButton(ICONS.export, "Export Chat (Alt+E)", () => setExportOpen(!exportOpen, false));
    codeBtn = makeDockButton(ICONS.code, "Compact code blocks", () => {
      saveCfg("compactCode", !cfg.compactCode); applyCompactAll();
      showToast(cfg.compactCode ? "Compact code enabled" : "Code blocks expanded");
    });
    settingsBtn = makeDockButton(ICONS.settings, "Settings", () => setSettingsOpen(!settingsOpen, false));
    collapseBtn = makeDockButton(ICONS.chevRight, "Collapse dock", () => setDockCollapsed(true, true), 14);
    dockEl.append(railBtn, libraryBtn, txtBtn, exportBtn, codeBtn, settingsBtn, collapseBtn);

    // Jump Rail Wing
    railPanel = el("aside", "qol-rail"); railPanel.setAttribute("aria-label", "Prompt Jump Rail");
    railPanel.addEventListener("wheel", handleRailWheel, { passive: false });
    counterPill = el("div", "qol-counter", "0");
    prevBtn = makeDockButton(ICONS.chevUp, "Previous prompt (Alt+[)", () => prompts.length && jumpToPrompt(Math.max(0, activeIndex - 1), true), 13);
    prevBtn.style.cssText = "width:26px;height:22px";
    nextBtn = makeDockButton(ICONS.chevDown, "Next prompt (Alt+])", () => prompts.length && jumpToPrompt(activeIndex < 0 ? 0 : Math.min(prompts.length - 1, activeIndex + 1), true), 13);
    nextBtn.style.cssText = "width:26px;height:22px";
    searchBtn = makeDockButton(ICONS.search, "Search prompts", () => setListOpen(!listOpen, false), 13);
    searchBtn.style.cssText = "width:26px;height:24px";

    ticksBox = el("div", "qol-ticks qol-no-sb");
    ticksBox.addEventListener("pointerdown", (e) => {
      if ((e.button !== 0 && e.pointerType === "mouse") || !prompts.length) return;
      isScrubbing = true; scrubPointerId = e.pointerId; clearDockIdleTimer();
      try { ticksBox.setPointerCapture(e.pointerId); } catch (_) {}
      const hit = tickAt(e.clientY); if (hit >= 0) showPreview(hit);
    });
    ticksBox.addEventListener("pointermove", (e) => {
      if (!prompts.length) return;
      if (isScrubbing || e.pointerType === "mouse") { const hit = tickAt(e.clientY); if (hit >= 0) showPreview(hit); }
    });
    ticksBox.addEventListener("pointerup", (e) => {
      if (!isScrubbing || (scrubPointerId !== null && e.pointerId !== scrubPointerId)) return;
      const hit = tickAt(e.clientY); isScrubbing = false; scrubPointerId = null;
      try { ticksBox.releasePointerCapture(e.pointerId); } catch (_) {}
      if (e.pointerType !== "mouse") hidePreview(false);
      if (hit >= 0) jumpToPrompt(hit, false);
    });
    ticksBox.addEventListener("pointercancel", () => { isScrubbing = false; scrubPointerId = null; hidePreview(true); });
    ticksBox.addEventListener("pointerleave", (e) => { if (!isScrubbing && e.pointerType === "mouse") hidePreview(false); });
    railPanel.append(counterPill, prevBtn, ticksBox, nextBtn, searchBtn);

    // Preview Card
    previewCard = el("div", "qol-preview");
    const pHead = el("div", "qol-preview-head");
    previewBadge = el("span", "qol-badge");
    previewStatus = el("span", "qol-preview-status");
    previewMeta = el("span", "qol-preview-meta");
    pHead.append(previewBadge, previewStatus, previewMeta);
    previewText = el("div", "qol-preview-text");
    previewCard.append(pHead, previewText);

    // Prompt Search List
    listPopover = el("section", "qol-panel"); listPopover.setAttribute("role", "dialog");
    const lHead = el("div", "qol-panel-head");
    listTitle = el("span", "qol-panel-title", "Your Prompts");
    lHead.append(listTitle, makeDockButton(ICONS.close, "Close", () => setListOpen(false, false), 14));
    listInput = el("input", "qol-input"); listInput.type = "search"; listInput.placeholder = "Filter your prompts...";
    listInput.addEventListener("input", () => { listFocusIdx = 0; renderList(listInput.value); });
    listInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); setListOpen(false, false); }
      else if (e.key === "ArrowDown" && filteredRows.length) { e.preventDefault(); listFocusIdx = Math.min(filteredRows.length - 1, listFocusIdx + 1); renderList(listInput.value); filteredRows[listFocusIdx].btn.scrollIntoView({ block: "nearest" }); }
      else if (e.key === "ArrowUp" && filteredRows.length) { e.preventDefault(); listFocusIdx = Math.max(0, listFocusIdx - 1); renderList(listInput.value); filteredRows[listFocusIdx].btn.scrollIntoView({ block: "nearest" }); }
      else if (e.key === "Enter" && filteredRows[listFocusIdx]) { e.preventDefault(); const pick = filteredRows[listFocusIdx].idx; setListOpen(false, false); jumpToPrompt(pick, false); }
    });
    listBody = el("div", "qol-scroll-area qol-no-sb");
    listBody.style.maxHeight = "310px";
    listPopover.append(lHead, listInput, listBody);

    // Prompt Library Panel
    libraryPanel = el("section", "qol-panel"); libraryPanel.setAttribute("role", "dialog");
    const libHead = el("div", "qol-panel-head");
    libHead.appendChild(makePanelTitle(ICONS.library, "Prompt Library"));
    const libBtns = el("div", "qol-row"); libBtns.style.gap = "4px";
    libBtns.append(
      makeDockButton(ICONS.plus, "New prompt", () => {
        editingPromptId = null; libTitleInput.value = ""; libContentInput.value = "";
        libFormBox.style.display = "flex"; libTitleInput.focus();
      }, 14),
      makeDockButton(ICONS.close, "Close", () => setLibraryOpen(false, false), 14),
    );
    libHead.appendChild(libBtns);
    libSearchInput = el("input", "qol-input"); libSearchInput.type = "search"; libSearchInput.placeholder = "Search (or type / in chat)...";
    libSearchInput.addEventListener("input", renderLibrary);

    libFormBox = el("div", ""); libFormBox.style.cssText = "display:none;flex-direction:column;gap:6px;flex-shrink:0";
    libTitleInput = el("input", "qol-input"); libTitleInput.placeholder = "Title (e.g. Code review)";
    libContentInput = el("textarea", "qol-textarea"); libContentInput.style.height = "84px"; libContentInput.placeholder = "Prompt text...";
    const libRow = el("div", "qol-row");
    libSaveBtn = el("button", "qol-btn qol-btn-primary", "Save"); libSaveBtn.type = "button"; libSaveBtn.style.flex = "1";
    libCancelBtn = el("button", "qol-btn", "Cancel"); libCancelBtn.type = "button";
    libSaveBtn.addEventListener("click", () => {
      const content = libContentInput.value;
      if (!content.trim()) { showToast("Enter prompt text first"); return; }
      const title = libTitleInput.value.trim() || content.trim().slice(0, 32);
      if (editingPromptId) savedPrompts = savedPrompts.map((p) => (p.id === editingPromptId ? { id: p.id, title, content } : p));
      else savedPrompts.unshift({ id: "p-" + Date.now() + "-" + randomToken(4), title, content });
      setStore("prompts", savedPrompts);
      editingPromptId = null; libFormBox.style.display = "none";
      renderLibrary(); showToast("Prompt saved");
    });
    libCancelBtn.addEventListener("click", () => { editingPromptId = null; libFormBox.style.display = "none"; });
    libRow.append(libSaveBtn, libCancelBtn);
    libFormBox.append(libTitleInput, libContentInput, libRow);
    libListBody = el("div", "qol-scroll-area qol-no-sb");
    libListBody.style.maxHeight = "290px";
    libraryPanel.append(libHead, libSearchInput, libFormBox, libListBody);

    // Remade Themed Paste to .TXT Panel
    txtPanel = el("section", "qol-panel"); txtPanel.setAttribute("role", "dialog");
    const tHead = el("div", "qol-panel-head");
    const tRight = el("div", "qol-row"); tRight.style.gap = "6px";
    txtMetaBadge = el("span", "qol-badge", "0 lines");
    tRight.append(txtMetaBadge, makeDockButton(ICONS.close, "Close", () => setTxtOpen(false, false), 14));
    tHead.append(makePanelTitle(ICONS.file, "Paste to .TXT"), tRight);

    const txtField = el("div", "qol-txt-field");
    txtNameInput = el("input", "qol-txt-name-inp");
    txtNameInput.type = "text";
    txtNameInput.placeholder = "filename (blank = random)";
    txtNameInput.value = cfg.txtDefaultName || "";
    txtNameInput.addEventListener("input", refreshTxtFile);
    const txtExtTag = el("span", "qol-txt-ext", ".txt");
    txtRandBtn = el("button", "qol-txt-rand"); txtRandBtn.type = "button";
    txtRandBtn.title = "Generate random filename";
    txtRandBtn.appendChild(icon(ICONS.refresh, 13, 1.9));
    txtRandBtn.addEventListener("click", () => {
      txtNameInput.value = `snippet-${randomToken(8)}`;
      refreshTxtFile();
      txtStatus.textContent = `Filename set to ${resolveTxtName()}`;
    });
    txtField.append(txtNameInput, txtExtTag, txtRandBtn);

    const txtEditorWrap = el("div", "qol-txt-editor-wrap");
    txtArea = el("textarea", "qol-txt-area");
    txtArea.placeholder = "Paste long code, errors, or logs here...";
    txtArea.spellcheck = false;
    txtArea.addEventListener("input", refreshTxtFile);
    txtEditorWrap.appendChild(txtArea);

    const tRow = el("div", "qol-row");
    txtAttachBtn = el("button", "qol-btn qol-btn-accent"); txtAttachBtn.type = "button"; txtAttachBtn.style.flex = "1";
    txtAttachBtn.append(icon(ICONS.txt, 14, 1.9), el("span", "", "Attach .txt"));
    txtAttachBtn.addEventListener("click", () => {
      if (!txtArea.value.trim()) { txtStatus.textContent = "Paste some text first."; return; }
      refreshTxtFile();
      const msg = attachFile(preparedFile);
      txtStatus.textContent = msg; showToast(msg);
    });
    txtDownloadBtn = el("button", "qol-btn qol-btn-square"); txtDownloadBtn.type = "button"; txtDownloadBtn.title = "Download .txt";
    txtDownloadBtn.appendChild(icon(ICONS.save, 14, 1.9));
    txtDownloadBtn.addEventListener("click", () => {
      if (!txtArea.value.trim()) { txtStatus.textContent = "Paste some text first."; return; }
      const name = resolveTxtName(); triggerDownload(txtArea.value, name, "text/plain;charset=utf-8");
      txtStatus.textContent = "Downloaded: " + name; showToast("Saved " + name);
    });
    txtCopyBtn = el("button", "qol-btn qol-btn-square"); txtCopyBtn.type = "button"; txtCopyBtn.title = "Copy text";
    txtCopyBtn.appendChild(icon(ICONS.copy, 14, 1.9));
    txtCopyBtn.addEventListener("click", () => {
      if (!txtArea.value.trim()) { txtStatus.textContent = "Nothing to copy yet."; return; }
      copyText(txtArea.value).then(() => {
        txtStatus.textContent = "Copied text to clipboard.";
        showToast("Copied text");
      });
    });
    txtClearBtn = el("button", "qol-btn qol-btn-square qol-btn-danger"); txtClearBtn.type = "button"; txtClearBtn.title = "Clear";
    txtClearBtn.appendChild(icon(ICONS.trash, 14, 1.9));
    txtClearBtn.addEventListener("click", () => {
      txtArea.value = "";
      refreshTxtFile();
      txtStatus.textContent = "Cleared.";
      txtArea.focus();
    });
    tRow.append(txtAttachBtn, txtDownloadBtn, txtCopyBtn, txtClearBtn);

    txtDragChip = el("div", "qol-txt-drag"); txtDragChip.draggable = true;
    txtDragLabel = el("span", ""); txtDragLabel.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600";
    txtDragChip.append(icon(ICONS.grip, 14, 2), txtDragLabel);
    txtDragChip.addEventListener("dragstart", (e) => {
      if (!preparedFile) refreshTxtFile();
      if (!preparedFile || !e.dataTransfer) { e.preventDefault(); return; }
      e.dataTransfer.items.add(preparedFile); e.dataTransfer.effectAllowed = "copy";
    });
    txtStatus = el("div", "qol-txt-status", "Leave filename blank for snippet-xxxxxxxx.txt");
    txtPanel.append(tHead, txtField, txtEditorWrap, tRow, txtDragChip, txtStatus);

    // Export Panel
    exportPanel = el("section", "qol-panel"); exportPanel.setAttribute("role", "dialog");
    const eHead = el("div", "qol-panel-head");
    eHead.append(makePanelTitle(ICONS.export, "Export Full Chat"), makeDockButton(ICONS.close, "Close", () => setExportOpen(false, false), 14));
    exportCountEl = el("div", "qol-muted");
    exportProgressEl = el("div", "qol-muted");
    exportProgressEl.style.color = "var(--qol-accent)";

    const eScanRow = el("div", "qol-row");
    exportScanBtn = el("button", "qol-btn qol-btn-accent"); exportScanBtn.type = "button"; exportScanBtn.style.flex = "1";
    exportScanBtn.textContent = "Rescan whole chat";
    exportScanBtn.addEventListener("click", async () => {
      if (exportScanning) return;
      exportCache = null;
      exportCancelBtn.style.display = "inline-flex";
      const res = await resolveFullConversation(true);
      exportCancelBtn.style.display = "none";
      if (res) {
        exportProgressEl.textContent = `Ready: ${res.messages.length} msgs (${res.source})`;
        showToast(`Loaded ${res.messages.length} messages`);
      } else {
        exportProgressEl.textContent = "Scan cancelled.";
      }
    });
    exportCancelBtn = el("button", "qol-btn qol-btn-danger", "Stop");
    exportCancelBtn.type = "button"; exportCancelBtn.style.display = "none";
    exportCancelBtn.addEventListener("click", () => { exportAbort = true; });
    eScanRow.append(exportScanBtn, exportCancelBtn);

    const makeExpBtn = (label, fmt) => {
      const b = el("button", "qol-btn qol-btn-left", label); b.type = "button";
      b.addEventListener("click", () => runExport(fmt));
      return b;
    };
    exportPanel.append(
      eHead, exportCountEl, exportProgressEl, eScanRow,
      makeExpBtn("Download Markdown (.md)", "md"),
      makeExpBtn("Download JSON (.json)", "json"),
      makeExpBtn("Download Plain Text (.txt)", "txt"),
      makeExpBtn("Copy Markdown", "copy-md"),
    );

    // Settings Panel
    settingsPanel = el("section", "qol-panel"); settingsPanel.setAttribute("role", "dialog");
    const sHead = el("div", "qol-panel-head");
    sHead.append(makePanelTitle(ICONS.settings, "Settings"), makeDockButton(ICONS.close, "Close", () => setSettingsOpen(false, false), 14));
    settingsBody = el("div", "qol-scroll-area qol-no-sb");

    addSection("Appearance");
    addSelect("Theme", "Follow page or override", "themeMode", [["auto", "Auto"], ["dark", "Dark"], ["light", "Light"]], () => refreshAll(true));
    addAccentSwatches();
    addSelect("Dock side", "Left or right edge", "side", [["right", "Right"], ["left", "Left"]], () => refreshAll(true));
    addRange("Dock position", "Vertical placement on screen", "dockTopPct", 20, 80, 1, (v) => v + "%", () => {
      applyThemeVars();
      syncSide();
    });
    addSelect("Dock size", "Button & padding scale", "dockScale", [["compact", "Compact"], ["normal", "Normal"], ["large", "Large"]], () => {
      applyThemeVars();
      syncSide();
    });
    addSelect("Dock opacity", "Idle fade level", "dockOpacity", [["subtle", "Subtle"], ["balanced", "Balanced"], ["solid", "Solid"]], syncDockOpacity);
    addSelect("Panel blur", "Glass backdrop strength", "panelBlur", [["off", "Off"], ["soft", "Soft"], ["strong", "Strong"]], applyThemeVars);
    addToggle("Animations", "Smooth transitions & flash ring", "animations");

    addSection("Dock Auto-Collapse");
    addToggle("Auto-collapse when idle", "Tuck dock into edge handle automatically", "dockAutoCollapse", (on) => {
      if (on) scheduleDockAutoCollapse();
      else clearDockIdleTimer();
    });
    addSelect("Idle delay", "Wait time before collapsing", "dockAutoCollapseDelay", [[2, "2s"], [4, "4s"], [6, "6s"], [10, "10s"], [15, "15s"]], () => {
      if (cfg.dockAutoCollapse) scheduleDockAutoCollapse();
    });

    addSection("Custom Scrollbar");
    addToggle("Overlay scrollbar", "Replaces native browser scrollbar", "customScrollbar", () => {
      syncAllOverlayScrollbars();
      applyCompactAll();
    });
    addToggle("Auto-hide when idle", "Fade thin line away until scrolled", "sbAutoHide", syncAllOverlayScrollbars);
    addSelect("Expanded width", "Size on hover or drag", "sbExpandedWidth", [[6, "6 px"], [8, "8 px"], [10, "10 px"]], () => {
      applyThemeVars();
      syncAllOverlayScrollbars();
    });

    addSection("Jump Rail");
    addToggle("Mouse wheel jump", "Scroll over rail to jump prompts", "railWheelJump");
    addToggle("Invert wheel", "Flip up/down jump direction", "railWheelInvert");
    addToggle("Highlight pulse", "Flash target message on jump", "railFlash");
    addToggle("Smooth scroll", "Animate jump scrolling", "railSmooth");

    addSection("Code Blocks");
    addToggle("Compact code blocks", "Clamp tall blocks with footer bar", "compactCode", applyCompactAll);
    addSelect("Clamped height", "Max visible block height", "compactHeight", [[180, "180 px"], [220, "220 px"], [280, "280 px"], [360, "360 px"]], applyCompactAll);
    addSelect("Minimum lines", "Lines needed before clamping", "minCodeLines", [[4, "4 lines"], [8, "8 lines"], [10, "10 lines"], [16, "16 lines"], [24, "24 lines"]], applyCompactAll);

    addSection("Alerts");
    addToggle("Reply sound alert", "Chime when AI finishes replying", "replyAlertSound", (on) => on && unlockAudio());
    addToggle("Chime when focused", "Play sound even on active tab", "replyAlertAlways");
    addSelect("Chime tone", "Plays preview automatically", "replyAlertTone", [["soft", "Soft"], ["bell", "Bell"], ["ping", "Ping"], ["chime", "Triad"]], () => {
      unlockAudio();
      playChime(true);
    });
    addRange("Chime volume", "Previews on release", "replyAlertVolume", 0.03, 0.25, 0.01, (v) => Math.round((v / 0.25) * 100) + "%", null, () => {
      unlockAudio();
      playChime(true);
    });
    addToggle("Tab title alert", "Prefix title with Done when away", "replyAlertTitle", (on) => !on && clearTitleAlert());

    addSection("Prompt Tools");
    addToggle("Slash menu (/)", "Quick-insert saved prompts", "slashTrigger", (on) => !on && closeSlashMenu());
    addToggle("Draft saver", "Auto-restore unsent text", "draftSaver");
    const defWrap = el("div", ""); defWrap.style.paddingTop = "4px";
    const defNameInp = el("input", "qol-input"); defNameInp.placeholder = "Default .txt filename (optional)";
    defNameInp.value = cfg.txtDefaultName || "";
    defNameInp.addEventListener("input", () => {
      saveCfg("txtDefaultName", defNameInp.value.trim());
      refreshTxtFile();
    });
    settingsSyncFns.push(() => { if (defNameInp.value !== cfg.txtDefaultName) defNameInp.value = cfg.txtDefaultName || ""; });
    defWrap.appendChild(defNameInp);
    settingsBody.appendChild(defWrap);

    addSection("Export");
    addToggle("Include metadata", "Add site, URL, date header", "exportIncludeMeta");
    addToggle("Include reasoning", "Keep thinking/thought blocks", "exportIncludeThoughts", () => { exportCache = null; });
    if (adapter.name === "chatgpt") {
      addToggle("ChatGPT full API", "Pull full thread via session API", "exportUseChatGptApi", () => { exportCache = null; });
    }

    addSection("Actions");
    const actRow = el("div", "qol-row"); actRow.style.paddingTop = "4px";
    const testBtn = el("button", "qol-btn", "Test chime"); testBtn.type = "button"; testBtn.style.flex = "1";
    testBtn.addEventListener("click", () => { unlockAudio(); playChime(true); });
    const clrBtn = el("button", "qol-btn", "Clear drafts"); clrBtn.type = "button"; clrBtn.style.flex = "1";
    clrBtn.addEventListener("click", () => { setStore("drafts", {}); showToast("Saved drafts cleared"); });
    actRow.append(testBtn, clrBtn);

    const resetBtn = el("button", "qol-btn qol-btn-danger qol-btn-left", "Reset all settings to defaults");
    resetBtn.type = "button";
    resetBtn.style.marginTop = "4px";
    let resetArmedTimer = 0;
    resetBtn.addEventListener("click", () => {
      if (resetBtn.dataset.armed === "1") {
        window.clearTimeout(resetArmedTimer);
        resetBtn.dataset.armed = "0";
        resetBtn.textContent = "Reset all settings to defaults";
        Object.keys(DEFAULTS).forEach((k) => saveCfg(k, DEFAULTS[k]));
        refreshAll(true);
        showToast("Settings reset to defaults");
      } else {
        resetBtn.dataset.armed = "1";
        resetBtn.textContent = "Click again to confirm reset";
        resetArmedTimer = window.setTimeout(() => {
          resetBtn.dataset.armed = "0";
          resetBtn.textContent = "Reset all settings to defaults";
        }, 3000);
      }
    });
    settingsBody.append(actRow, resetBtn);
    settingsPanel.append(sHead, settingsBody);

    // Slash menu, Toast, Flash
    slashMenu = el("div", "qol-slash qol-no-sb"); slashMenu.setAttribute("role", "listbox");
    toastEl = el("div", "qol-toast");
    flashEl = el("div", "qol-flash");

    // Fullscreen Code Viewer
    viewerEl = el("div", "qol-viewer"); viewerEl.setAttribute("role", "dialog");
    viewerHeader = el("div", "qol-viewer-head");
    const vLeft = el("div", "qol-row"); vLeft.style.minWidth = "0";
    viewerLangBadge = el("span", "qol-badge", "code");
    viewerLangBadge.style.textTransform = "uppercase";
    viewerLivePill = el("span", "qol-live-pill");
    viewerLiveDot = el("span", "qol-live-dot");
    viewerLivePill.append(viewerLiveDot, el("span", "", "Live"));
    viewerMeta = el("span", "qol-muted");
    vLeft.append(viewerLangBadge, viewerLivePill, viewerMeta);

    const vActs = el("div", "qol-row"); vActs.style.flexWrap = "wrap";
    viewerWrapBtn = makeViewerBtn(ICONS.wrap, "Wrap", () => { saveCfg("viewerWrap", !cfg.viewerWrap); renderViewer(true); });
    viewerLinesBtn = makeViewerBtn(ICONS.lines, "Lines", () => { saveCfg("viewerLineNums", !cfg.viewerLineNums); renderViewer(true); });
    viewerCopyBtn = makeViewerBtn(ICONS.copy, "Copy", () => {
      copyText(viewerRenderedText).then(() => {
        viewerCopyBtn.span.textContent = "Copied"; setSvgPaths(viewerCopyBtn.svg, ICONS.check);
        window.setTimeout(() => { viewerCopyBtn.span.textContent = "Copy"; setSvgPaths(viewerCopyBtn.svg, ICONS.copy); }, 1400);
      });
    });
    viewerSaveBtn = makeViewerBtn(ICONS.save, "Save", () => {
      const lang = viewerState ? viewerState.lang : "code";
      triggerDownload(viewerRenderedText, `${lang === "code" ? "snippet" : lang}-${randomToken(6)}${LANG_EXT[lang] || ".txt"}`);
    });
    viewerTxtBtn = makeViewerBtn(ICONS.file, "To TXT", () => {
      const snap = viewerRenderedText; closeViewer(false);
      txtArea.value = snap; refreshTxtFile(); txtStatus.textContent = "Loaded code into Paste to .TXT.";
      if (cfg.collapsed) setDockCollapsed(false, true);
      window.setTimeout(() => setTxtOpen(true, false), 60);
    });
    viewerCloseBtn = makeViewerBtn(ICONS.close, "Close", () => closeViewer(false));
    vActs.append(viewerWrapBtn.btn, viewerLinesBtn.btn, viewerCopyBtn.btn, viewerSaveBtn.btn, viewerTxtBtn.btn, viewerCloseBtn.btn);
    viewerHeader.append(vLeft, vActs);
    viewerBody = el("div", "qol-viewer-body qol-no-sb");
    viewerBody.addEventListener("scroll", () => {
      viewerAutoFollow = viewerBody.scrollHeight - viewerBody.scrollTop - viewerBody.clientHeight <= 40;
    }, { passive: true });
    viewerEl.append(viewerHeader, viewerBody);

    shadowRoot.append(
      flashEl, dockEl, handleBtn, railPanel, previewCard,
      listPopover, libraryPanel, txtPanel, exportPanel, settingsPanel,
      slashMenu, toastEl, viewerEl,
    );

    // Mount on documentElement so React body swaps never drop the dock
    document.documentElement.appendChild(hostEl);

    // Bind custom overlay scrollbars
    pageScrollbar = createOverlayScrollbar({
      front: false,
      inset: 4,
      visibleCheck: () => !viewerState,
    });
    codeScrollbar = createOverlayScrollbar({
      front: false,
      inset: 4,
      visibleCheck: () => !viewerState && Boolean(hoveredCodeTarget && hoveredCodeTarget.isConnected),
    });
    const viewerSb = createOverlayScrollbar({
      front: true,
      inset: 4,
      visibleCheck: () => Boolean(viewerState),
    });
    viewerSb.attach(viewerBody);
    const setSb = createOverlayScrollbar({ front: true, inset: 2, visibleCheck: () => settingsOpen });
    setSb.attach(settingsBody);
    const listSb = createOverlayScrollbar({ front: true, inset: 2, visibleCheck: () => listOpen });
    listSb.attach(listBody);
    const libSb = createOverlayScrollbar({ front: true, inset: 2, visibleCheck: () => libraryOpen });
    libSb.attach(libListBody);
  }

  // -------------------- Orchestration & Events --------------------

  function bindMainScrollTarget(refNode) {
    const container = findMainScrollContainer(refNode);
    const listener = isRootScroller(container) ? window : container;
    if (scrollTargetRef !== listener) {
      if (scrollTargetRef) scrollTargetRef.removeEventListener("scroll", scheduleActiveUpdate);
      listener.addEventListener("scroll", scheduleActiveUpdate, { passive: true });
      scrollTargetRef = listener;
    }
    if (pageScrollbar) pageScrollbar.attach(container);
  }

  function refreshAll(force) {
    ensureUi();
    const detected = detectTheme();
    const themeChanged = detected !== currentTheme;
    currentTheme = detected;

    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      exportCache = null;
      force = true;
      hoveredIndex = -1;
      activeIndex = -1;
      hidePreview(true);
      closeSubPanels(true);
      if (replyPhase === "idle" || Date.now() - replyArmedAt > 10000) resetReplyTracker(true);
    }

    if (isSupportedRoute() && cfg.enabled) {
      prompts = findPromptEntries(false);
      const sig = [prompts.length, cfg.side, ...prompts.map((p) => p.preview.slice(0, 36))].join("|");
      bindMainScrollTarget(prompts[0] && prompts[0].element);
      if (force || sig !== lastPromptSig) {
        lastPromptSig = sig;
        rebuildTicks();
        if (activeIndex >= prompts.length) activeIndex = prompts.length - 1;
        if (listOpen) { listTitle.textContent = `Your Prompts (${prompts.length})`; renderList(listInput.value); }
        if (!prompts.length && railOpen) setRailOpen(false, true);
      }
      scanCodeBlocks();
      tryRestoreDraft();
    } else {
      prompts = [];
      lastPromptSig = "";
      applyCompactAll();
      if (pageScrollbar) pageScrollbar.detach();
    }

    if (themeChanged || force) {
      applyThemeVars();
      syncSide();
      settingsSyncFns.forEach((fn) => fn());
      codeStates.forEach((s) => s.barShell && styleCodeBar(s));
      if (viewerState) renderViewer(true);
    } else {
      styleAllTicks();
      syncDockBtnStates();
    }

    if (!cfg.enabled || !isSupportedRoute()) {
      clearDockIdleTimer();
      dockEl.style.display = "none";
      handleBtn.style.display = "none";
      closeSubPanels(true);
    } else if (cfg.collapsed) {
      if (!dockEl._exitAnim) {
        dockEl.style.display = "none";
        handleBtn.style.display = "flex";
      }
    } else {
      handleBtn.style.display = "none";
      dockEl.style.display = "flex";
      syncDockOpacity();
      if (cfg.dockAutoCollapse && !dockIdleTimer) scheduleDockAutoCollapse();
    }
    syncAllOverlayScrollbars();
    scheduleActiveUpdate();
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = window.setTimeout(() => { scanTimer = 0; refreshAll(false); }, SCAN_DEBOUNCE_MS);
  }

  function toggleFromDock(fn, cur) {
    if (!cfg.collapsed) { fn(!cur, false); return; }
    setDockCollapsed(false, true);
    window.setTimeout(() => fn(true, false), 50);
  }

  function onClickCapture(e) {
    unlockAudio();
    const t = e.target;
    if (!(t instanceof Element) || t.closest("#" + HOST_ID)) return;
    const btn = t.closest("button");
    if (!btn || btn.hasAttribute("disabled") || btn.getAttribute("aria-disabled") === "true") return;
    if (isRealStopBtn(btn)) { resetReplyTracker(true); return; }
    try {
      if (btn.matches(SEND_BTN_SEL)) {
        const comp = findComposer();
        if (comp && getComposerText(comp).trim()) armReplyTracker();
        clearDraftAfterSend(draftKey(), comp, comp ? getComposerText(comp).trim().length : 0);
      }
    } catch (_) {}
  }

  function onKeydown(e) {
    if (slashOpen && slashMatches.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); slashFocusIdx = (slashFocusIdx + 1) % slashMatches.length; highlightSlashRow(); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); slashFocusIdx = (slashFocusIdx - 1 + slashMatches.length) % slashMatches.length; highlightSlashRow(); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); const pick = slashMatches[slashFocusIdx] || slashMatches[0]; if (pick) insertIntoComposer(pick.content, true); return; }
      if (e.key === "Escape") { e.preventDefault(); closeSlashMenu(); return; }
    }
    if (e.key === "Escape") {
      if (viewerState) { e.preventDefault(); closeViewer(false); return; }
      if (listOpen) { e.preventDefault(); setListOpen(false, false); return; }
      if (libraryOpen) { e.preventDefault(); setLibraryOpen(false, false); return; }
      if (txtOpen) { e.preventDefault(); setTxtOpen(false, false); return; }
      if (exportOpen) { e.preventDefault(); if (exportScanning) exportAbort = true; setExportOpen(false, false); return; }
      if (settingsOpen) { e.preventDefault(); setSettingsOpen(false, false); return; }
      if (railOpen) { e.preventDefault(); setRailOpen(false, false); }
      return;
    }

    if (
      e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey &&
      e.target instanceof HTMLElement && !e.target.closest("#" + HOST_ID) &&
      (e.target.tagName === "TEXTAREA" || e.target.isContentEditable || e.target.closest("[contenteditable='true']"))
    ) {
      const comp = e.target.isContentEditable ? (e.target.closest("[contenteditable='true']") || e.target) : e.target;
      const len = getComposerText(comp).trim().length;
      if (len > 0) {
        unlockAudio();
        armReplyTracker();
        clearDraftAfterSend(draftKey(), comp, len);
      }
    }

    if (!cfg.enabled || !isSupportedRoute() || viewerState) return;
    if (e.getModifierState && e.getModifierState("AltGraph")) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.code === "KeyJ" ? "j" : e.code === "KeyL" ? "l" : e.code === "KeyU" ? "u" : e.code === "KeyE" ? "e" : e.key.toLowerCase();
      if (k === "j") { e.preventDefault(); toggleFromDock(setRailOpen, railOpen); }
      else if (k === "l") { e.preventDefault(); toggleFromDock(setLibraryOpen, libraryOpen); }
      else if (k === "u") { e.preventDefault(); toggleFromDock(setTxtOpen, txtOpen); }
      else if (k === "e") { e.preventDefault(); toggleFromDock(setExportOpen, exportOpen); }
      else if ((e.key === "[" || e.code === "BracketLeft") && prompts.length) { e.preventDefault(); jumpToPrompt(Math.max(0, activeIndex - 1), true); }
      else if ((e.key === "]" || e.code === "BracketRight") && prompts.length) { e.preventDefault(); jumpToPrompt(activeIndex < 0 ? 0 : Math.min(prompts.length - 1, activeIndex + 1), true); }
    }
  }

  function onOutsideClick(e) {
    if ((!listOpen && !libraryOpen && !txtOpen && !exportOpen && !settingsOpen && !slashOpen) || viewerState) return;
    const path = e.composedPath ? e.composedPath() : [];
    const inside = [dockEl, railPanel, listPopover, libraryPanel, txtPanel, exportPanel, settingsPanel, slashMenu, handleBtn].some((n) => path.includes(n));
    if (!inside) { closeOtherPanels(null); closeSlashMenu(); }
  }

  function isOwnMutation(m) {
    const t = m.target;
    if (t && hostEl && (t === hostEl || hostEl.contains(t))) return true;
    if (t && pageStyleEl && t === pageStyleEl) return true;
    if (t instanceof Element && t.closest(`[${CODE_BAR_ATTR}]`)) return true;
    if (m.addedNodes.length && !m.removedNodes.length) {
      return Array.from(m.addedNodes).every((n) => n instanceof Element && (n.id === HOST_ID || n.id === PAGE_STYLE_ID || n.hasAttribute(CODE_BAR_ATTR)));
    }
    return false;
  }

  function ensureObservers() {
    if (document.body && !observer) {
      observer = new MutationObserver((list) => {
        let scan = false, code = false;
        for (let i = 0; i < list.length; i += 1) {
          const m = list[i];
          if (isOwnMutation(m)) continue;
          scan = true;
          if (m.target instanceof Element && (m.target.tagName === "PRE" || m.target.tagName === "CODE" || m.target.closest("pre"))) code = true;
        }
        if (code) kickStreamPoll();
        if (scan) { kickReplyCheck(); scheduleScan(); }
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    if (!rootObserver && document.documentElement) {
      rootObserver = new MutationObserver(() => {
        if (hostEl && !hostEl.isConnected) document.documentElement.appendChild(hostEl);
        if (pageStyleEl && !pageStyleEl.isConnected) ensurePageStyles();
        const det = detectTheme();
        if (det !== currentTheme) {
          currentTheme = det;
          applyThemeVars();
          settingsSyncFns.forEach((fn) => fn());
          codeStates.forEach((s) => s.barShell && styleCodeBar(s));
        }
        ensureObservers();
      });
      rootObserver.observe(document.documentElement, {
        childList: true,
        attributes: true,
        attributeFilter: ["class", "data-theme", "data-color-mode", "style"],
      });
    }
  }

  function hookHistory() {
    ["pushState", "replaceState"].forEach((name) => {
      const orig = window.history[name];
      if (typeof orig === "function") {
        window.history[name] = function () {
          const out = orig.apply(this, arguments);
          scheduleScan();
          return out;
        };
      }
    });
    window.addEventListener("popstate", () => {
      if (ignorePopState) { ignorePopState = false; return; }
      if (viewerState) { closeViewer(true); return; }
      scheduleScan();
    });
  }

  function registerMenus() {
    if (typeof GM_registerMenuCommand !== "function") return;
    GM_registerMenuCommand("Show / Toggle dock", () => {
      saveCfg("enabled", true);
      setDockCollapsed(!cfg.collapsed, true);
      refreshAll(true);
    });
    GM_registerMenuCommand("Toggle dock left / right", () => { saveCfg("side", cfg.side === "right" ? "left" : "right"); refreshAll(true); });
    GM_registerMenuCommand("Prompt Library (Alt+L)", () => toggleFromDock(setLibraryOpen, libraryOpen));
    GM_registerMenuCommand("Export Full Chat (Alt+E)", () => toggleFromDock(setExportOpen, exportOpen));
    GM_registerMenuCommand("Paste to .TXT (Alt+U)", () => toggleFromDock(setTxtOpen, txtOpen));
    GM_registerMenuCommand("Settings", () => toggleFromDock(setSettingsOpen, settingsOpen));
    GM_registerMenuCommand("Toggle custom scrollbar", () => { saveCfg("customScrollbar", !cfg.customScrollbar); syncAllOverlayScrollbars(); applyCompactAll(); });
    GM_registerMenuCommand("Rescan page", () => refreshAll(true));
  }

  function init() {
    try {
      ensureUi();
      applyThemeVars();
      registerMenus();
      hookHistory();
      resetReplyTracker(true);

      document.addEventListener("pointerdown", unlockAudio, { passive: true, capture: true });
      document.addEventListener("click", onClickCapture, true);
      document.addEventListener("keydown", onKeydown, true);
      document.addEventListener("input", onComposerInput, true);
      document.addEventListener("click", onOutsideClick, true);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) clearTitleAlert(); });
      window.addEventListener("focus", clearTitleAlert);
      window.addEventListener("resize", () => {
        if (resizeRaf) return;
        resizeRaf = window.requestAnimationFrame(() => {
          resizeRaf = 0;
          hidePreview(true);
          syncSide();
          applyCompactAll();
          syncAllOverlayScrollbars();
          scheduleActiveUpdate();
        });
      }, { passive: true });
      if (window.matchMedia) {
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        if (mq && mq.addEventListener) mq.addEventListener("change", () => refreshAll(true));
      }

      ensureObservers();
      refreshAll(true);
      window.setTimeout(() => refreshAll(false), 1200);
      window.setInterval(() => {
        if (window.location.href !== lastUrl) refreshAll(true);
        if (hostEl && !hostEl.isConnected) document.documentElement.appendChild(hostEl);
        if (pageStyleEl && !pageStyleEl.isConnected) ensurePageStyles();
        if (!observer && document.body) ensureObservers();
        if (pageScrollbar) pageScrollbar.sync();
      }, 1000);
    } catch (err) {
      console.error("[AI Chat QoL Suite] Init error:", err);
    }
  }

  init();
})();
