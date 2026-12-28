// ==UserScript==
// @name         Snowman Builder for AI Chats
// @namespace    https://github.com/lushyDEE/userscripts
// @version      4.1.0
// @author       lushy
// @description  Falling snow on AI chat sites. Roll snowballs on the prompt box, stack them into snowmen, and optionally let the AI know what you built.
// @license      MIT
// @match        https://gemini.google.com/*
// @match        https://aistudio.google.com/*
// @match        https://chatgpt.com/*
// @match        https://chat.openai.com/*
// @match        https://claude.ai/*
// @match        https://chat.deepseek.com/*
// @match        https://www.perplexity.ai/*
// @match        https://perplexity.ai/*
// @match        https://grok.com/*
// @match        https://copilot.microsoft.com/*
// @match        https://chat.mistral.ai/*
// @match        https://chat.qwen.ai/*
// @match        https://www.kimi.com/*
// @match        https://kimi.com/*
// @match        https://poe.com/*
// @match        https://www.meta.ai/*
// @match        https://chat.z.ai/*
// @match        https://you.com/*
// @match        https://duck.ai/*
// @match        https://lmarena.ai/*
// @match        https://arena.ai/*
// @match        https://venice.ai/*
// @match        https://openrouter.ai/*
// @match        https://t3.chat/*
// @match        https://huggingface.co/chat/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @run-at       document-start
// ==/UserScript==

(function () {
  "use strict";

  const STORAGE_KEY = "snow_maker_settings_v1";
  const COLUMN_WIDTH = 4;
  const MAX_BALLS = 12;
  const MAX_SNOWMEN = 8;
  const MAX_PARTICLES = 280;
  const MAX_UNDO_STEPS = 25;
  const MAX_RECENT_ACTIONS = 6;
  const GRAVITY = 1080;
  const MAX_SLOPE = 2.5;
  const BOX_SCAN_INTERVAL_MS = 450;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const CTX_OPEN = "";
  const CTX_STRIP_REGEX = /\s*\[\[SNOW_CTX\]\][\s\S]*?\[\[\/SNOW_CTX\]\]/g;
  const SNOW_TRIGGER_REGEX =
    /\b(snow(y|ing|fall|flakes?|m[ae]n|balls?)?|snow (man|men|ball|flake)s?|winter|christmas|salju(nya)?|boneka salju|bola salju)\b/i;

  const DEFAULT_SETTINGS = {
    snowfallEnabled: true,
    floorEnabled: true,
    boxSnowVisible: true,
    crumbleAtMax: true,
    autoMelt: false,
    aiAwarenessEnabled: true,
    aiSmartTriggerOnly: true,
    aiBoxInjectHosts: {},
    flakeAmountPct: 100,
    pileHeightPct: 100,
    collectRatePct: 100,
    maxBallDiameter: 65,
    startBallDiameter: 16,
    holidayLights: false,
    holidaySounds: true,
    secretUnlocked: false,
  };

  const GENERIC_INPUTS = [
    "textarea:not([readonly])",
    "[contenteditable='true'][role='textbox']",
    "div[contenteditable='true']",
  ];
  const PROSEMIRROR = "div.ProseMirror[contenteditable='true']";
  const LEXICAL = "[data-lexical-editor='true']";

  // Sites with an `api` entry can add the snow note to the request itself.
  // All others type it into the prompt box just before sending (`boxInject`).
  const CHATGPT = {
    inputs: [PROSEMIRROR, "#prompt-textarea"],
    boxInject: false,
    api: {
      matches: (path) => path === "/backend-api/f/conversation" || path === "/backend-api/conversation",
      transform: (body, label) => (typeof body === "string" ? transformChatGptBody(body, label) : null),
    },
  };

  const SITES = {
    "gemini.google.com": {
      inputs: ["rich-textarea div.ql-editor[contenteditable='true']", "div.ql-editor.textarea"],
      api: {
        matches: (path) => path.includes("/StreamGenerate"),
        transform: (body, label) => transformGeminiFormBody(body, label),
      },
    },
    "chatgpt.com": CHATGPT,
    "chat.openai.com": CHATGPT,
    "chat.deepseek.com": {
      inputs: ["textarea.ds-scroll-area"],
      send: "div.ds-button--primary.ds-button--filled.ds-button--circle",
      boxInject: false,
      api: {
        matches: (path) => path.startsWith("/api/v0/chat/"),
        transform: (body, label) => (typeof body === "string" ? transformDeepSeekBody(body, label) : null),
      },
    },
    "claude.ai": { inputs: [PROSEMIRROR] },
    "aistudio.google.com": {
      inputs: ["ms-prompt-input-wrapper textarea", "ms-autosize-textarea textarea"],
      send: "ms-run-button button",
    },
    "www.perplexity.ai": { inputs: ["#ask-input", LEXICAL] },
    "perplexity.ai": { inputs: ["#ask-input", LEXICAL] },
    "grok.com": { inputs: [PROSEMIRROR, "textarea"] },
    "copilot.microsoft.com": { inputs: ["textarea#userInput"] },
    "chat.mistral.ai": { inputs: [PROSEMIRROR, "textarea"] },
    "chat.qwen.ai": { inputs: ["textarea#chat-input"], send: "#send-message-button" },
    "www.kimi.com": { inputs: [LEXICAL], send: ".send-button-container" },
    "kimi.com": { inputs: [LEXICAL], send: ".send-button-container" },
    "poe.com": {
      inputs: ["textarea[class*='textArea']"],
      send: "[data-button-send='true'], button[class*='sendButton']",
    },
    "huggingface.co": {},
    "www.meta.ai": { inputs: [LEXICAL] },
    "chat.z.ai": { inputs: ["textarea#chat-input"], send: "#send-message-button" },
    "you.com": {},
    "duck.ai": { inputs: ["textarea[name='user-prompt']"] },
    "lmarena.ai": { inputs: ["textarea[name='message']"] },
    "arena.ai": { inputs: ["textarea[name='message']"] },
    "venice.ai": {},
    "openrouter.ai": {},
    "t3.chat": { inputs: ["textarea#chat-input"] },
  };

  const site = SITES[location.hostname];
  if (!site) {
    return;
  }

  const inputSelectors = [...(site.inputs || []), ...GENERIC_INPUTS];
  const activeSiteConfig = {
    inputSelectors,
    editorSelectors: inputSelectors,
    fallbackSelectors: ["form", "fieldset"],
    maxAncestorSteps: 14,
    minHeight: 36,
    maxHeight: 400,
  };

  function cloneDefaultSettings() {
    return {
      ...DEFAULT_SETTINGS,
      aiBoxInjectHosts: {},
    };
  }

  function loadSettings() {
    try {
      const rawValue =
        typeof GM_getValue === "function" ? GM_getValue(STORAGE_KEY, "") : localStorage.getItem(STORAGE_KEY);
      if (!rawValue) {
        return cloneDefaultSettings();
      }
      const parsed = JSON.parse(rawValue);
      const mergedHosts = {
        ...(parsed && typeof parsed.aiBoxInjectHosts === "object" && parsed.aiBoxInjectHosts !== null
          ? parsed.aiBoxInjectHosts
          : {}),
      };
      return {
        ...cloneDefaultSettings(),
        ...parsed,
        aiBoxInjectHosts: mergedHosts,
      };
    } catch (error) {
      return cloneDefaultSettings();
    }
  }

  function saveSettings(nextSettings) {
    try {
      const encoded = JSON.stringify(nextSettings);
      if (typeof GM_setValue === "function") {
        GM_setValue(STORAGE_KEY, encoded);
      } else {
        localStorage.setItem(STORAGE_KEY, encoded);
      }
    } catch (error) {
      // Storage unavailable; keep settings in memory.
    }
  }

  const settings = loadSettings();

  function isBoxInjectEnabledForHost() {
    const saved = settings.aiBoxInjectHosts && settings.aiBoxInjectHosts[location.hostname];
    return typeof saved === "boolean" ? saved : site.boxInject !== false;
  }

  function setBoxInjectEnabledForHost(enabled) {
    if (!settings.aiBoxInjectHosts || typeof settings.aiBoxInjectHosts !== "object") {
      settings.aiBoxInjectHosts = {};
    }
    settings.aiBoxInjectHosts[location.hostname] = Boolean(enabled);
    saveSettings(settings);
  }

  function clamp(value, minValue, maxValue) {
    return Math.max(minValue, Math.min(maxValue, value));
  }

  function randomRange(minValue, maxValue) {
    return minValue + Math.random() * (maxValue - minValue);
  }

  function applyStyles(element, styles) {
    Object.assign(element.style, styles);
    return element;
  }

  const state = {
    viewportWidth: window.innerWidth || 1280,
    viewportHeight: window.innerHeight || 720,
    pixelRatio: Math.min(2, window.devicePixelRatio || 1),
    isDarkTheme: true,
    promptBoxElement: null,
    lastBoxScanTime: 0,
    boxRect: null,
    prevBoxLeft: null,
    prevBoxTop: null,
    boxDrift: new Float32Array(0),
    floorDrift: new Float32Array(Math.max(2, Math.ceil((window.innerWidth || 1280) / COLUMN_WIDTH) + 1)),
    flakes: [],
    balls: [],
    snowmen: [],
    particles: [],
    recentActions: [],
    nextEntityId: 1,
    snowDrag: null,
    grabDrag: null,
    snowmanDrag: null,
    hoveredTarget: null,
    pointerX: -999,
    pointerY: -999,
    lastPointerX: -999,
    lastPointerY: -999,
    pointerActive: false,
    pointerHistory: [],
    undoStack: [],
    redoStack: [],
    panelOpen: false,
    animationFrameId: 0,
    lastFrameTime: performance.now(),
    elapsedTime: 0,
    seededBoxOnce: false,
    lastAiSyncLabel: "Standby",
  };

  let canvas = null;
  let ctx = null;
  let uiContainer = null;
  let undoBtn = null;
  let redoBtn = null;
  let aiStatusSpan = null;
  let bypassSubmitIntercept = false;
  let submitInjectionInFlight = false;
  let submitCleanupTimerId = 0;
  const controlSyncCallbacks = [];
  const xhrMetaMap = new WeakMap();

  function updateAiSyncStatus(transportLabel) {
    const timeText = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const suffix = transportLabel ? ` (${transportLabel})` : "";
    state.lastAiSyncLabel = `Sent ${timeText}${suffix}`;
    if (aiStatusSpan) {
      aiStatusSpan.textContent = state.lastAiSyncLabel;
    }
  }

  function logSnowAction(actionText) {
    state.recentActions.push(actionText);
    if (state.recentActions.length > MAX_RECENT_ACTIONS) {
      state.recentActions.shift();
    }
    tellPet({ type: "action", text: actionText });
  }

  function getDriftStats(driftArray) {
    if (!driftArray || driftArray.length === 0) {
      return { avg: 0, max: 0 };
    }
    let sum = 0;
    let peak = 0;
    for (let index = 0; index < driftArray.length; index += 1) {
      const value = driftArray[index];
      sum += value;
      if (value > peak) {
        peak = value;
      }
    }
    return {
      avg: Math.round(sum / driftArray.length),
      max: Math.round(peak),
    };
  }

  function shouldAttachSnowContext(promptText) {
    if (!settings.aiAwarenessEnabled) {
      return false;
    }
    if (typeof promptText !== "string" || !promptText.trim()) {
      return false;
    }
    if (promptText.includes(CTX_OPEN)) {
      return false;
    }
    if (!settings.aiSmartTriggerOnly) {
      return true;
    }
    return SNOW_TRIGGER_REGEX.test(promptText);
  }

  function buildSnowContextBlock() {
    const boxStats = getDriftStats(state.boxDrift);
    const floorStats = getDriftStats(state.floorDrift);
    const boxLocationLabel = state.boxRect ? "detected" : "not visible";

    const ballParts = state.balls.slice(0, 8).map((ball) => {
      const diameter = Math.round(ball.radius * 2);
      const locationText = ball.onBox ? "on prompt box" : ball.onFloor ? "on floor bank" : "in mid-air";
      return `${diameter}px (${locationText})`;
    });
    const ballSummary =
      state.balls.length === 0
        ? "none"
        : `${state.balls.length} [${ballParts.join(", ")}${state.balls.length > 8 ? ", ..." : ""}]`;

    const manParts = state.snowmen.slice(0, 6).map((snowman) => {
      const tiers = snowman.segments.length;
      const where = snowman.onBox ? "on prompt box" : snowman.onFloor ? "on floor bank" : "airborne";
      const hatNote = tiers >= 3 ? ", mini top hat" : "";
      const scarfName = snowman.scarfName || "colored";
      return `${tiers}-tier (${where}, ${scarfName} scarf${hatNote})`;
    });
    const snowmanSummary =
      state.snowmen.length === 0 ? "none" : `${state.snowmen.length} [${manParts.join("; ")}]`;

    const actionsSummary =
      state.recentActions.length > 0 ? state.recentActions.join("; ") : "idle (no recent edits yet)";

    // Single-line payload prevents Quill, ProseMirror, and Markdown renderers from splitting across sibling elements.
    const details = [
      "Note added by my Snow Maker userscript: this is the current state of the snow animation on my screen. Use it if relevant to my message.",
      `Site: ${location.hostname}`,
      `Snowfall: ${settings.snowfallEnabled ? "on" : "off"} (${settings.flakeAmountPct}% flakes)`,
      `Prompt box: ${boxLocationLabel}`,
      `Prompt-box drift: ${settings.boxSnowVisible ? "visible" : "hidden"} (avg ${boxStats.avg}px, peak ${boxStats.max}px)`,
      `Floor drift: ${settings.floorEnabled ? "visible" : "hidden"} (avg ${floorStats.avg}px, peak ${floorStats.max}px)`,
      `Snowballs: ${ballSummary}`,
      `Snowmen: ${snowmanSummary}`,
      `Recent actions: ${actionsSummary}`,
      `Settings: auto-melt=${settings.autoMelt ? "on" : "off"}, crumble-at-max=${settings.crumbleAtMax ? "on" : "off"}, max-ball=${settings.maxBallDiameter}px`,
    ];
    return `${CTX_OPEN} ${details.join(" | ")} ${CTX_CLOSE}`;
  }

  function appendSnowContext(promptText, transportLabel) {
    const clean = promptText.replace(CTX_STRIP_REGEX, "");
    if (!shouldAttachSnowContext(clean)) return clean;
    updateAiSyncStatus(transportLabel);
    return `${clean}\n\n${buildSnowContextBlock()}`;
  }

  function transformChatGptBody(rawBody, transportLabel) {
    const parsed = JSON.parse(rawBody);
    if (!parsed || !Array.isArray(parsed.messages)) {
      return null;
    }
    let modified = false;
    for (let msgIndex = parsed.messages.length - 1; msgIndex >= 0; msgIndex -= 1) {
      const message = parsed.messages[msgIndex];
      if (!message || !message.author || message.author.role !== "user") {
        continue;
      }
      if (!message.content || !Array.isArray(message.content.parts)) {
        continue;
      }
      for (let partIndex = message.content.parts.length - 1; partIndex >= 0; partIndex -= 1) {
        const part = message.content.parts[partIndex];
        if (typeof part === "string") {
          const updated = appendSnowContext(part, transportLabel);
          if (updated !== part) {
            message.content.parts[partIndex] = updated;
            modified = true;
          }
          break;
        }
      }
      break;
    }
    return modified ? JSON.stringify(parsed) : null;
  }

  function transformDeepSeekBody(rawBody, transportLabel) {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed.prompt !== "string") {
      return null;
    }
    const updated = appendSnowContext(parsed.prompt, transportLabel);
    if (updated === parsed.prompt) {
      return null;
    }
    parsed.prompt = updated;
    return JSON.stringify(parsed);
  }

  function transformGeminiFormBody(rawBody, transportLabel) {
    const isParamsObj = rawBody instanceof URLSearchParams;
    const params = isParamsObj ? new URLSearchParams(rawBody.toString()) : new URLSearchParams(rawBody);
    const outerEncoded = params.get("f.req");
    if (!outerEncoded) {
      return null;
    }
    const outer = JSON.parse(outerEncoded);
    if (!Array.isArray(outer) || typeof outer[1] !== "string") {
      return null;
    }
    const inner = JSON.parse(outer[1]);
    if (!Array.isArray(inner) || !Array.isArray(inner[0]) || typeof inner[0][0] !== "string") {
      return null;
    }
    const updated = appendSnowContext(inner[0][0], transportLabel);
    if (updated === inner[0][0]) {
      return null;
    }
    inner[0][0] = updated;
    outer[1] = JSON.stringify(inner);
    params.set("f.req", JSON.stringify(outer));
    return isParamsObj ? params : params.toString();
  }

  function maybeTransformOutgoingBody(rawUrl, method, body, transportLabel) {
    if (!settings.aiAwarenessEnabled || !body) {
      return null;
    }
    if (method && String(method).toUpperCase() !== "POST") {
      return null;
    }
    let pathName = "";
    if (rawUrl) {
      try {
        pathName = new URL(String(rawUrl), location.href).pathname;
      } catch (error) {
        pathName = "";
      }
    }

    if (!site.api || !pathName || !site.api.matches(pathName)) {
      return null;
    }
    try {
      return site.api.transform(body, transportLabel);
    } catch (error) {
      return null;
    }
  }

  function installNetworkHooks() {
    const pageWindow = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
    if (pageWindow.__snowMakerHooksInstalled) {
      return;
    }
    pageWindow.__snowMakerHooksInstalled = true;

    const nativeFetch = pageWindow.fetch;
    if (typeof nativeFetch === "function") {
      pageWindow.fetch = async function patchedFetch(input, init) {
        try {
          if (settings.aiAwarenessEnabled) {
            const urlString = input instanceof Request ? input.url : String(input || "");
            const reqMethod = (init && init.method) || (input instanceof Request ? input.method : "GET");

            if (init && init.body !== undefined) {
              const transformed = maybeTransformOutgoingBody(urlString, reqMethod, init.body, "fetch");
              if (transformed !== null) {
                const nextInit = { ...init, body: transformed };
                if (nextInit.headers) {
                  const cleanHeaders = new Headers(nextInit.headers);
                  cleanHeaders.delete("content-length");
                  nextInit.headers = cleanHeaders;
                }
                return nativeFetch.call(this, input, nextInit);
              }
            } else if (input instanceof Request && String(reqMethod).toUpperCase() === "POST") {
              const pathName = new URL(urlString, location.href).pathname;
              const matchesTarget = Boolean(site.api) && site.api.matches(pathName);

              if (matchesTarget) {
                const clonedText = await input.clone().text();
                const transformed = maybeTransformOutgoingBody(urlString, reqMethod, clonedText, "fetch");
                if (transformed !== null) {
                  const cleanHeaders = new Headers(input.headers);
                  cleanHeaders.delete("content-length");
                  const nextRequest = new Request(input, {
                    body: transformed,
                    headers: cleanHeaders,
                  });
                  return nativeFetch.call(this, nextRequest);
                }
              }
            }
          }
        } catch (error) {
          // Never interrupt outgoing chat traffic if site payload changes.
        }
        return nativeFetch.call(this, input, init);
      };
    }

    const xhrProto = pageWindow.XMLHttpRequest && pageWindow.XMLHttpRequest.prototype;
    if (xhrProto && typeof xhrProto.open === "function" && typeof xhrProto.send === "function") {
      const nativeOpen = xhrProto.open;
      const nativeSend = xhrProto.send;

      xhrProto.open = function patchedOpen(method, url) {
        try {
          xhrMetaMap.set(this, {
            method: String(method || "GET"),
            url: String(url || ""),
          });
        } catch (error) {
          // Ignore WeakMap failures on unusual proxies.
        }
        return nativeOpen.apply(this, arguments);
      };

      xhrProto.send = function patchedSend(body) {
        try {
          const meta = xhrMetaMap.get(this);
          const transformed = maybeTransformOutgoingBody(
            meta ? meta.url : "",
            meta ? meta.method : "",
            body,
            "xhr",
          );
          if (transformed !== null) {
            return nativeSend.call(this, transformed);
          }
        } catch (error) {
          // Fall back to untouched body on any parse mismatch.
        }
        return nativeSend.apply(this, arguments);
      };
    }
  }

  installNetworkHooks();
  window.addEventListener("keydown", handleSubmitKeyDown, { capture: true });
  window.addEventListener("click", handleSubmitClick, { capture: true });

  // ---- Prompt Editor Injection (required for Gemini WebChannel/protobuf; optional fallback elsewhere) ----

  function findPromptEditorElement(hintElement) {
    if (hintElement && hintElement instanceof Element) {
      for (let index = 0; index < activeSiteConfig.editorSelectors.length; index += 1) {
        const matched = hintElement.closest(activeSiteConfig.editorSelectors[index]);
        if (matched && isVisibleElement(matched)) {
          return matched;
        }
      }
    }
    for (let index = 0; index < activeSiteConfig.editorSelectors.length; index += 1) {
      const nodes = document.querySelectorAll(activeSiteConfig.editorSelectors[index]);
      let bestMatch = null;
      let bestScore = -1;
      for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex += 1) {
        const candidate = nodes[nodeIndex];
        if (!isVisibleElement(candidate)) {
          continue;
        }
        const rect = candidate.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight + 24) {
          continue;
        }
        if (candidate.closest("[aria-hidden='true']")) {
          continue;
        }
        const score = rect.width + rect.top * 0.1;
        if (score > bestScore) {
          bestScore = score;
          bestMatch = candidate;
        }
      }
      if (bestMatch) {
        return bestMatch;
      }
    }
    return null;
  }

  function getEditorPlainText(editor) {
    if (!editor) {
      return "";
    }
    if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
      return editor.value || "";
    }
    return editor.innerText || editor.textContent || "";
  }

  function setNativeInputValue(inputEl, nextValue) {
    const prototype =
      inputEl.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor && typeof descriptor.set === "function") {
      descriptor.set.call(inputEl, nextValue);
    } else {
      inputEl.value = nextValue;
    }
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    inputEl.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function insertContextIntoEditor(editor, suffix) {
    if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
      setNativeInputValue(editor, `${editor.value || ""}${suffix}`);
      return getEditorPlainText(editor).includes(CTX_OPEN);
    }

    editor.focus();
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    let inserted = false;
    try {
      inserted = document.execCommand("insertText", false, suffix);
    } catch (error) {
      inserted = false;
    }

    if (!inserted || !getEditorPlainText(editor).includes(CTX_OPEN)) {
      const targetParent =
        editor.lastElementChild && editor.lastElementChild.tagName === "P" ? editor.lastElementChild : editor;
      targetParent.appendChild(document.createTextNode(suffix));
      try {
        editor.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            inputType: "insertText",
            data: suffix,
          }),
        );
      } catch (error) {
        editor.dispatchEvent(new Event("input", { bubbles: true }));
      }
      editor.dispatchEvent(new Event("change", { bubbles: true }));
    }

    return getEditorPlainText(editor).includes(CTX_OPEN);
  }

  function stripContextFromEditor(editor) {
    if (!editor || !editor.isConnected) {
      return;
    }
    if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
      const currentVal = editor.value || "";
      if (currentVal.includes(CTX_OPEN)) {
        setNativeInputValue(editor, currentVal.replace(CTX_STRIP_REGEX, ""));
      }
      return;
    }
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const matchingNodes = [];
    let current = walker.nextNode();
    while (current) {
      if (current.nodeValue && current.nodeValue.includes(CTX_OPEN)) {
        matchingNodes.push(current);
      }
      current = walker.nextNode();
    }
    let changed = false;
    for (let index = 0; index < matchingNodes.length; index += 1) {
      const textNode = matchingNodes[index];
      const nextText = textNode.nodeValue.replace(CTX_STRIP_REGEX, "");
      if (nextText !== textNode.nodeValue) {
        textNode.nodeValue = nextText;
        changed = true;
      }
    }
    if (changed) {
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function isButtonEnabled(button) {
    if (!button || !button.isConnected) {
      return false;
    }
    if (button.disabled) {
      return false;
    }
    if (button.getAttribute("aria-disabled") === "true") {
      return false;
    }
    if (button.classList.contains("ds-button--disabled")) {
      return false;
    }
    const rect = button.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  const SEND_LABEL = /^(send|submit|run|kirim)(\s+(message|prompt|pesan))?$/i;
  const SEND_TEST_ID = /^(chat-)?(send|submit)([-_]?(message|prompt))?([-_]?button)?$/i;

  function looksLikeSendButton(button) {
    const labels = [button.getAttribute("aria-label"), button.getAttribute("title")];
    return (
      labels.some((label) => label && SEND_LABEL.test(label.trim())) ||
      SEND_TEST_ID.test(button.getAttribute("data-testid") || "") ||
      button.classList.contains("send-button") ||
      (button.getAttribute("type") === "submit" &&
        Boolean(button.closest("form, fieldset")?.querySelector("textarea, [contenteditable='true']")))
    );
  }

  function matchSendButtonFromTarget(target) {
    if (!(target instanceof Element)) {
      return null;
    }
    const custom = site.send ? target.closest(site.send) : null;
    if (custom) {
      return custom;
    }
    const button = target.closest("button, [role='button']");
    return button && looksLikeSendButton(button) ? button : null;
  }

  function findSendButton(editor) {
    let scope = editor;
    for (let step = 0; step < 8 && scope && scope !== document.body; step += 1) {
      const selector = site.send ? `${site.send}, button, [role='button']` : "button, [role='button']";
      const found = Array.from(scope.querySelectorAll(selector))
        .reverse()
        .find(
          (button) =>
            ((site.send && button.matches(site.send)) || looksLikeSendButton(button)) &&
            isButtonEnabled(button),
        );
      if (found) {
        return found;
      }
      scope = scope.parentElement;
    }
    return null;
  }

  function triggerReplayedSubmit(editor, preferredButton) {
    bypassSubmitIntercept = true;
    try {
      const targetButton =
        preferredButton && isButtonEnabled(preferredButton) ? preferredButton : findSendButton(editor);
      if (targetButton) {
        targetButton.click();
      } else if (editor && editor.isConnected) {
        editor.focus();
        editor.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            code: "Enter",
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true,
          }),
        );
      }
    } finally {
      window.setTimeout(() => {
        bypassSubmitIntercept = false;
        submitInjectionInFlight = false;
      }, 120);
    }
  }

  function injectAndReplaySubmit(editor, preferredButton) {
    if (submitInjectionInFlight || !editor) {
      return;
    }
    submitInjectionInFlight = true;
    const suffix = `  ${buildSnowContextBlock()}`;
    const injected = insertContextIntoEditor(editor, suffix);

    if (!injected) {
      triggerReplayedSubmit(editor, preferredButton);
      return;
    }

    updateAiSyncStatus("box");

    if (submitCleanupTimerId) {
      window.clearTimeout(submitCleanupTimerId);
    }
    submitCleanupTimerId = window.setTimeout(() => {
      submitCleanupTimerId = 0;
      if (editor.isConnected && getEditorPlainText(editor).includes(CTX_OPEN)) {
        stripContextFromEditor(editor);
        state.lastAiSyncLabel = "Standby (send failed)";
        if (aiStatusSpan) {
          aiStatusSpan.textContent = state.lastAiSyncLabel;
        }
      }
    }, 900);

    window.setTimeout(() => {
      triggerReplayedSubmit(editor, preferredButton);
    }, 55);
  }

  function handleSubmitKeyDown(event) {
    if (bypassSubmitIntercept || submitInjectionInFlight) {
      return;
    }
    if (!settings.aiAwarenessEnabled || !isBoxInjectEnabledForHost()) {
      return;
    }
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.isComposing
    ) {
      return;
    }
    const editor = findPromptEditorElement(event.target);
    if (!editor || (!editor.contains(event.target) && editor !== event.target)) {
      return;
    }
    const promptText = getEditorPlainText(editor);
    if (!shouldAttachSnowContext(promptText)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    injectAndReplaySubmit(editor, null);
  }

  function handleSubmitClick(event) {
    if (bypassSubmitIntercept || submitInjectionInFlight) {
      return;
    }
    if (!settings.aiAwarenessEnabled || !isBoxInjectEnabledForHost()) {
      return;
    }
    if (uiContainer && uiContainer.contains(event.target)) {
      return;
    }
    const sendButton = matchSendButtonFromTarget(event.target);
    if (!sendButton || !isButtonEnabled(sendButton)) {
      return;
    }
    const editor = findPromptEditorElement(null);
    if (!editor) {
      return;
    }
    const promptText = getEditorPlainText(editor);
    if (!shouldAttachSnowContext(promptText)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    injectAndReplaySubmit(editor, sendButton);
  }

  // ---- Color, DOM & Physics Helpers ----

  function parseColorRgba(colorString) {
    if (!colorString) {
      return { red: 0, green: 0, blue: 0, alpha: 0 };
    }
    const match = colorString.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!match) {
      return { red: 0, green: 0, blue: 0, alpha: 0 };
    }
    return {
      red: Number(match[1]),
      green: Number(match[2]),
      blue: Number(match[3]),
      alpha: match[4] === undefined ? 1 : Number(match[4]),
    };
  }

  function getLuminance(color) {
    return 0.2126 * color.red + 0.7152 * color.green + 0.0722 * color.blue;
  }

  function isTextInputElement(element) {
    if (!element || !(element instanceof Element)) {
      return false;
    }
    const tagName = element.tagName;
    if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
      return true;
    }
    if (element.isContentEditable) {
      return true;
    }
    return Boolean(element.closest("[contenteditable='true'], textarea, input"));
  }

  function isInteractiveDomElement(element) {
    if (!element || !(element instanceof Element)) {
      return false;
    }
    return Boolean(
      element.closest(
        "button, a, input, textarea, select, label, [role='button'], [role='menuitem'], [role='option'], [contenteditable='true']",
      ),
    );
  }

  function hasRoundedCardStyle(styles) {
    const topLeft = parseFloat(styles.borderTopLeftRadius) || 0;
    const topRight = parseFloat(styles.borderTopRightRadius) || 0;
    const effectiveRadius = Math.min(topLeft, topRight);
    if (effectiveRadius < 10) {
      return false;
    }
    const bgColor = parseColorRgba(styles.backgroundColor);
    const borderTopWidth = parseFloat(styles.borderTopWidth) || 0;
    const borderColor = parseColorRgba(styles.borderTopColor);
    const hasVisibleBorder =
      borderTopWidth >= 0.5 && styles.borderTopStyle !== "none" && borderColor.alpha > 0.06;
    const hasShadow = Boolean(styles.boxShadow && styles.boxShadow !== "none");
    return bgColor.alpha > 0.08 || hasVisibleBorder || hasShadow;
  }

  function isVisibleElement(element) {
    if (!element || !element.isConnected) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 14) {
      return false;
    }
    const styles = getComputedStyle(element);
    if (styles.display === "none" || styles.visibility === "hidden" || parseFloat(styles.opacity) < 0.05) {
      return false;
    }
    return true;
  }

  function pickPromptInput() {
    let bestElement = null;
    let bestScore = -1;

    for (let selectorIndex = 0; selectorIndex < activeSiteConfig.inputSelectors.length; selectorIndex += 1) {
      const selector = activeSiteConfig.inputSelectors[selectorIndex];
      const matches = document.querySelectorAll(selector);
      for (let nodeIndex = 0; nodeIndex < matches.length; nodeIndex += 1) {
        const candidate = matches[nodeIndex];
        if (!isVisibleElement(candidate)) {
          continue;
        }
        const rect = candidate.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight + 24) {
          continue;
        }
        if (candidate.closest("[aria-hidden='true']")) {
          continue;
        }
        const score = rect.width + rect.top * 0.1;
        if (score > bestScore) {
          bestScore = score;
          bestElement = candidate;
        }
      }
      if (bestElement) {
        return bestElement;
      }
    }
    return null;
  }

  function findPromptBoxElement() {
    const inputElement = pickPromptInput();
    if (!inputElement) {
      return null;
    }

    let currentElement = inputElement;
    let fallbackElement = null;

    for (let step = 0; step < activeSiteConfig.maxAncestorSteps; step += 1) {
      if (
        !currentElement ||
        currentElement === document.body ||
        currentElement === document.documentElement
      ) {
        break;
      }
      const styles = getComputedStyle(currentElement);
      if (styles.display !== "contents") {
        const rect = currentElement.getBoundingClientRect();
        const fitsViewport = rect.width >= 200 && rect.width <= window.innerWidth * 0.94;
        const fitsHeight =
          rect.height >= activeSiteConfig.minHeight && rect.height <= activeSiteConfig.maxHeight;

        if (fitsViewport && fitsHeight) {
          if (hasRoundedCardStyle(styles)) {
            return currentElement;
          }
          for (let fbIndex = 0; fbIndex < activeSiteConfig.fallbackSelectors.length; fbIndex += 1) {
            if (currentElement.matches(activeSiteConfig.fallbackSelectors[fbIndex])) {
              fallbackElement = currentElement;
            }
          }
        }
      }
      currentElement = currentElement.parentElement;
    }

    return fallbackElement || inputElement;
  }

  function createResampledDrift(oldDrift, targetLength) {
    const safeLength = Math.max(2, targetLength);
    const nextDrift = new Float32Array(safeLength);
    if (!oldDrift || oldDrift.length === 0) {
      return nextDrift;
    }
    if (oldDrift.length === safeLength) {
      nextDrift.set(oldDrift);
      return nextDrift;
    }
    const maxOldIndex = oldDrift.length - 1;
    const maxNewIndex = safeLength - 1;
    for (let columnIndex = 0; columnIndex < safeLength; columnIndex += 1) {
      const ratio = columnIndex / maxNewIndex;
      const sourcePosition = ratio * maxOldIndex;
      const leftIndex = Math.floor(sourcePosition);
      const rightIndex = Math.min(maxOldIndex, leftIndex + 1);
      const fraction = sourcePosition - leftIndex;
      nextDrift[columnIndex] = oldDrift[leftIndex] * (1 - fraction) + oldDrift[rightIndex] * fraction;
    }
    return nextDrift;
  }

  function seedStarterDrift(driftArray, baseDepth, edgeTaper) {
    const count = driftArray.length;
    if (count < 2) {
      return;
    }
    const phaseA = randomRange(0, Math.PI * 2);
    const phaseB = randomRange(0, Math.PI * 2);
    for (let columnIndex = 0; columnIndex < count; columnIndex += 1) {
      const ratio = columnIndex / (count - 1);
      const wave =
        0.8 +
        0.14 * Math.sin(ratio * Math.PI * 3.1 + phaseA) +
        0.08 * Math.sin(ratio * Math.PI * 7.4 + phaseB);
      let taper = 1;
      if (edgeTaper) {
        taper = Math.pow(Math.sin(ratio * Math.PI), 0.38);
      }
      driftArray[columnIndex] = Math.max(0, baseDepth * wave * taper);
    }
  }

  function getMaxBoxPileHeight() {
    return 36 * (settings.pileHeightPct / 100);
  }

  function getMaxFloorPileHeight() {
    return 44 * (settings.pileHeightPct / 100);
  }

  function getMaxBallRadius() {
    return clamp(settings.maxBallDiameter / 2, 18, 75);
  }

  function getStartBallRadius() {
    return clamp(settings.startBallDiameter / 2, 5, 16);
  }

  function getCollectFactor() {
    return settings.collectRatePct / 100;
  }

  function resizeCanvas() {
    if (!canvas || !ctx) {
      return;
    }
    state.viewportWidth = window.innerWidth;
    state.viewportHeight = window.innerHeight;
    state.pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(state.viewportWidth * state.pixelRatio));
    canvas.height = Math.max(1, Math.round(state.viewportHeight * state.pixelRatio));
    ctx.setTransform(state.pixelRatio, 0, 0, state.pixelRatio, 0, 0);

    const targetFloorCols = Math.max(2, Math.ceil(state.viewportWidth / COLUMN_WIDTH) + 1);
    state.floorDrift = createResampledDrift(state.floorDrift, targetFloorCols);
  }

  function detectThemeFromBoxOrBody(boxElement) {
    let sampleColor = null;
    if (boxElement) {
      const boxBg = parseColorRgba(getComputedStyle(boxElement).backgroundColor);
      if (boxBg.alpha > 0.25) {
        sampleColor = boxBg;
      }
    }
    if (!sampleColor && document.body) {
      const bodyBg = parseColorRgba(getComputedStyle(document.body).backgroundColor);
      if (bodyBg.alpha > 0.25) {
        sampleColor = bodyBg;
      }
    }
    if (!sampleColor) {
      const htmlBg = parseColorRgba(getComputedStyle(document.documentElement).backgroundColor);
      if (htmlBg.alpha > 0.25) {
        sampleColor = htmlBg;
      }
    }
    if (sampleColor) {
      state.isDarkTheme = getLuminance(sampleColor) < 138;
    } else if (window.matchMedia) {
      state.isDarkTheme = window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
  }

  function syncPromptBox(nowMs, forceRescan) {
    const needsScan =
      forceRescan ||
      !state.promptBoxElement ||
      !state.promptBoxElement.isConnected ||
      nowMs - state.lastBoxScanTime > BOX_SCAN_INTERVAL_MS;

    if (needsScan) {
      state.lastBoxScanTime = nowMs;
      const foundElement = findPromptBoxElement();
      if (foundElement !== state.promptBoxElement) {
        state.promptBoxElement = foundElement;
        state.prevBoxLeft = null;
        state.prevBoxTop = null;
      }
      detectThemeFromBoxOrBody(state.promptBoxElement);
    }

    if (!state.promptBoxElement || !isVisibleElement(state.promptBoxElement)) {
      state.boxRect = null;
      state.prevBoxLeft = null;
      state.prevBoxTop = null;
      return;
    }

    const rect = state.promptBoxElement.getBoundingClientRect();
    const styles = getComputedStyle(state.promptBoxElement);
    const radiusTopLeft = parseFloat(styles.borderTopLeftRadius) || 0;
    const radiusTopRight = parseFloat(styles.borderTopRightRadius) || 0;
    const effectiveRadius = clamp(
      Math.min(radiusTopLeft, radiusTopRight),
      0,
      Math.min(rect.width * 0.42, rect.height * 0.5),
    );

    const prevWidth = state.boxRect ? state.boxRect.width : rect.width;
    state.boxRect = {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
      radius: effectiveRadius,
    };

    const targetBoxCols = Math.max(2, Math.ceil(rect.width / COLUMN_WIDTH) + 1);
    if (!state.seededBoxOnce || state.boxDrift.length === 0) {
      state.boxDrift = new Float32Array(targetBoxCols);
      seedStarterDrift(state.boxDrift, 14 * (settings.pileHeightPct / 100), true);
      state.seededBoxOnce = true;
    } else if (state.boxDrift.length !== targetBoxCols || Math.abs(rect.width - prevWidth) > 3) {
      state.boxDrift = createResampledDrift(state.boxDrift, targetBoxCols);
    }

    if (state.prevBoxLeft !== null && state.prevBoxTop !== null) {
      const deltaX = rect.left - state.prevBoxLeft;
      const deltaY = rect.top - state.prevBoxTop;
      if (Math.abs(deltaX) > 0.05 || Math.abs(deltaY) > 0.05) {
        for (let ballIndex = 0; ballIndex < state.balls.length; ballIndex += 1) {
          const ball = state.balls[ballIndex];
          if (ball.onBox && (!state.grabDrag || state.grabDrag.ball !== ball)) {
            ball.posX += deltaX;
            ball.posY += deltaY;
          }
        }
        for (let snowmanIndex = 0; snowmanIndex < state.snowmen.length; snowmanIndex += 1) {
          const snowman = state.snowmen[snowmanIndex];
          if (snowman.onBox && (!state.snowmanDrag || state.snowmanDrag.snowman !== snowman)) {
            snowman.posX += deltaX;
            snowman.baseY += deltaY;
          }
        }
      }
    }

    state.prevBoxLeft = rect.left;
    state.prevBoxTop = rect.top;
  }

  function getBoxSurfaceY(worldX) {
    const box = state.boxRect;
    if (!box) {
      return state.viewportHeight;
    }
    const localX = clamp(worldX - box.left, 0, box.width);
    const radius = box.radius;
    if (radius > 0 && localX < radius) {
      const horizontalOffset = radius - localX;
      return (
        box.top + (radius - Math.sqrt(Math.max(0, radius * radius - horizontalOffset * horizontalOffset)))
      );
    }
    if (radius > 0 && localX > box.width - radius) {
      const horizontalOffset = localX - (box.width - radius);
      return (
        box.top + (radius - Math.sqrt(Math.max(0, radius * radius - horizontalOffset * horizontalOffset)))
      );
    }
    return box.top;
  }

  function getEdgeTaperMultiplier(localX, totalWidth, radius) {
    if (radius <= 2) {
      return 1;
    }
    const taperZone = Math.max(12, radius * 0.65);
    if (localX < taperZone) {
      return clamp(localX / taperZone, 0.08, 1);
    }
    if (localX > totalWidth - taperZone) {
      return clamp((totalWidth - localX) / taperZone, 0.08, 1);
    }
    return 1;
  }

  function getBoxDriftAt(worldX) {
    const box = state.boxRect;
    if (!box || !settings.boxSnowVisible || state.boxDrift.length === 0) {
      return 0;
    }
    const ratio = clamp((worldX - box.left) / Math.max(1, box.width), 0, 1);
    const rawIndex = ratio * (state.boxDrift.length - 1);
    const leftIndex = Math.floor(rawIndex);
    const rightIndex = Math.min(state.boxDrift.length - 1, leftIndex + 1);
    const fraction = rawIndex - leftIndex;
    return state.boxDrift[leftIndex] * (1 - fraction) + state.boxDrift[rightIndex] * fraction;
  }

  function getFloorDriftAt(worldX) {
    if (!settings.floorEnabled || state.floorDrift.length === 0) {
      return 0;
    }
    const ratio = clamp(worldX / Math.max(1, state.viewportWidth), 0, 1);
    const rawIndex = ratio * (state.floorDrift.length - 1);
    const leftIndex = Math.floor(rawIndex);
    const rightIndex = Math.min(state.floorDrift.length - 1, leftIndex + 1);
    const fraction = rawIndex - leftIndex;
    return state.floorDrift[leftIndex] * (1 - fraction) + state.floorDrift[rightIndex] * fraction;
  }

  function depositSnow(driftArray, centerIndex, amount, spreadRadius, maxHeight) {
    const lastIndex = driftArray.length - 1;
    for (let offset = -spreadRadius; offset <= spreadRadius; offset += 1) {
      const targetIndex = centerIndex + offset;
      if (targetIndex < 0 || targetIndex > lastIndex) {
        continue;
      }
      const weight = 1 - Math.abs(offset) / (spreadRadius + 1);
      driftArray[targetIndex] = Math.min(maxHeight, driftArray[targetIndex] + amount * weight);
    }
  }

  function addBoxSnow(worldX, amount, spreadRadius) {
    const box = state.boxRect;
    if (!box || !settings.boxSnowVisible || state.boxDrift.length === 0) {
      return;
    }
    const localX = worldX - box.left;
    if (localX < 0 || localX > box.width) {
      return;
    }
    const centerIndex = Math.round((localX / Math.max(1, box.width)) * (state.boxDrift.length - 1));
    const maxHere = getMaxBoxPileHeight() * getEdgeTaperMultiplier(localX, box.width, box.radius);
    depositSnow(state.boxDrift, centerIndex, amount, spreadRadius, maxHere);
  }

  function addFloorSnow(worldX, amount, spreadRadius) {
    if (!settings.floorEnabled || state.floorDrift.length === 0) {
      return;
    }
    const ratio = clamp(worldX / Math.max(1, state.viewportWidth), 0, 1);
    const centerIndex = Math.round(ratio * (state.floorDrift.length - 1));
    depositSnow(state.floorDrift, centerIndex, amount, spreadRadius, getMaxFloorPileHeight());
  }

  function relaxDrift(driftArray, maxSlope) {
    const count = driftArray.length;
    if (count < 2) {
      return;
    }
    for (let index = 0; index < count - 1; index += 1) {
      const diff = driftArray[index] - driftArray[index + 1];
      if (Math.abs(diff) > maxSlope) {
        const transfer = (Math.abs(diff) - maxSlope) * 0.42;
        if (diff > 0) {
          driftArray[index] -= transfer;
          driftArray[index + 1] += transfer;
        } else {
          driftArray[index] += transfer;
          driftArray[index + 1] -= transfer;
        }
      }
    }
    for (let index = count - 2; index >= 0; index -= 1) {
      const diff = driftArray[index] - driftArray[index + 1];
      if (Math.abs(diff) > maxSlope) {
        const transfer = (Math.abs(diff) - maxSlope) * 0.42;
        if (diff > 0) {
          driftArray[index] -= transfer;
          driftArray[index + 1] += transfer;
        } else {
          driftArray[index] += transfer;
          driftArray[index + 1] -= transfer;
        }
      }
    }
  }

  function scoopSnowFromDrift(surface, worldX, radius) {
    const isBox = surface === "box";
    const driftArray = isBox ? state.boxDrift : state.floorDrift;
    if (driftArray.length === 0) {
      return 0;
    }
    if (isBox && (!state.boxRect || !settings.boxSnowVisible)) {
      return 0;
    }
    if (!isBox && !settings.floorEnabled) {
      return 0;
    }

    const startWorldX = isBox ? state.boxRect.left : 0;
    const spanWidth = isBox ? state.boxRect.width : state.viewportWidth;
    const minIndex = clamp(
      Math.floor(((worldX - radius * 0.9 - startWorldX) / Math.max(1, spanWidth)) * (driftArray.length - 1)),
      0,
      driftArray.length - 1,
    );
    const maxIndex = clamp(
      Math.ceil(((worldX + radius * 0.9 - startWorldX) / Math.max(1, spanWidth)) * (driftArray.length - 1)),
      0,
      driftArray.length - 1,
    );

    let totalScooped = 0;
    for (let index = minIndex; index <= maxIndex; index += 1) {
      const colWorldX = startWorldX + (index / Math.max(1, driftArray.length - 1)) * spanWidth;
      const normalizedDist = Math.abs(colWorldX - worldX) / Math.max(4, radius);
      if (normalizedDist > 1) {
        continue;
      }
      const scoopStrength = Math.cos(normalizedDist * Math.PI * 0.5) * 0.55;
      const taken = Math.min(driftArray[index], driftArray[index] * scoopStrength + 0.35);
      if (taken > 0) {
        driftArray[index] = Math.max(0, driftArray[index] - taken);
        totalScooped += taken;
      }
    }
    return totalScooped;
  }

  function pushSnowWithCursor(surface, worldX, stepDx, speed) {
    const isBox = surface === "box";
    const driftArray = isBox ? state.boxDrift : state.floorDrift;
    if (driftArray.length === 0) {
      return;
    }
    if (isBox && (!state.boxRect || !settings.boxSnowVisible)) {
      return;
    }
    if (!isBox && !settings.floorEnabled) {
      return;
    }

    const startWorldX = isBox ? state.boxRect.left : 0;
    const spanWidth = isBox ? state.boxRect.width : state.viewportWidth;
    const maxHeight = isBox ? getMaxBoxPileHeight() : getMaxFloorPileHeight();
    const centerIndex = clamp(
      Math.round(((worldX - startWorldX) / Math.max(1, spanWidth)) * (driftArray.length - 1)),
      0,
      driftArray.length - 1,
    );
    const direction = stepDx >= 0 ? 1 : -1;
    const pushFactor = clamp(speed / 950, 0.14, 0.62);

    for (let offset = -3; offset <= 3; offset += 1) {
      const sourceIndex = centerIndex + offset;
      const destIndex = sourceIndex + direction * 2;
      if (sourceIndex < 0 || sourceIndex >= driftArray.length) {
        continue;
      }
      const removed = driftArray[sourceIndex] * pushFactor * (1 - Math.abs(offset) / 4);
      if (removed <= 0.15) {
        continue;
      }
      driftArray[sourceIndex] = Math.max(0, driftArray[sourceIndex] - removed);
      if (destIndex >= 0 && destIndex < driftArray.length) {
        driftArray[destIndex] = Math.min(maxHeight * 1.3, driftArray[destIndex] + removed * 0.78);
      }
      if (speed > 180 && Math.random() < 0.35) {
        const particleY = isBox
          ? getBoxSurfaceY(worldX) - driftArray[sourceIndex]
          : state.viewportHeight - driftArray[sourceIndex];
        spawnParticles(worldX, particleY, 1, direction * randomRange(25, 115), -randomRange(35, 130), 2.8);
      }
    }
  }

  function cloneStateSnapshot() {
    return {
      boxDrift: new Float32Array(state.boxDrift),
      floorDrift: new Float32Array(state.floorDrift),
      balls: state.balls.map((ball) => ({ ...ball, speckles: ball.speckles.map((sp) => ({ ...sp })) })),
      snowmen: state.snowmen.map((snowman) => ({
        ...snowman,
        segments: snowman.segments.map((seg) => ({ ...seg })),
      })),
    };
  }

  function applySnapshot(snapshot) {
    state.boxDrift = createResampledDrift(
      snapshot.boxDrift,
      state.boxDrift.length || snapshot.boxDrift.length,
    );
    state.floorDrift = createResampledDrift(
      snapshot.floorDrift,
      state.floorDrift.length || snapshot.floorDrift.length,
    );
    state.balls = snapshot.balls.map((ball) => ({
      ...ball,
      speckles: ball.speckles.map((sp) => ({ ...sp })),
    }));
    state.snowmen = snapshot.snowmen.map((snowman) => ({
      ...snowman,
      segments: snowman.segments.map((seg) => ({ ...seg })),
    }));
    state.snowDrag = null;
    state.grabDrag = null;
    state.snowmanDrag = null;
    updateUndoButtonStates();
  }

  function pushUndoSnapshot() {
    state.undoStack.push(cloneStateSnapshot());
    if (state.undoStack.length > MAX_UNDO_STEPS) {
      state.undoStack.shift();
    }
    state.redoStack.length = 0;
    updateUndoButtonStates();
  }

  function performUndo() {
    if (state.undoStack.length === 0) {
      return;
    }
    state.redoStack.push(cloneStateSnapshot());
    const previous = state.undoStack.pop();
    applySnapshot(previous);
    logSnowAction("undid last snow action");
  }

  function performRedo() {
    if (state.redoStack.length === 0) {
      return;
    }
    state.undoStack.push(cloneStateSnapshot());
    const next = state.redoStack.pop();
    applySnapshot(next);
    logSnowAction("redid snow action");
  }

  function resetAllToDefaults() {
    Object.assign(settings, cloneDefaultSettings());
    saveSettings(settings);

    for (let index = 0; index < controlSyncCallbacks.length; index += 1) {
      controlSyncCallbacks[index]();
    }

    state.balls.length = 0;
    state.snowmen.length = 0;
    state.particles.length = 0;
    state.flakes.length = 0;
    state.recentActions.length = 0;
    state.undoStack.length = 0;
    state.redoStack.length = 0;
    state.snowDrag = null;
    state.grabDrag = null;
    state.snowmanDrag = null;
    state.hoveredTarget = null;
    state.seededBoxOnce = false;
    state.lastAiSyncLabel = "Standby";
    if (aiStatusSpan) {
      aiStatusSpan.textContent = state.lastAiSyncLabel;
    }

    const targetFloorCols = Math.max(2, Math.ceil(state.viewportWidth / COLUMN_WIDTH) + 1);
    state.floorDrift = new Float32Array(targetFloorCols);
    seedStarterDrift(state.floorDrift, 20, false);

    syncPromptBox(performance.now(), true);
    if (state.boxRect) {
      const targetBoxCols = Math.max(2, Math.ceil(state.boxRect.width / COLUMN_WIDTH) + 1);
      state.boxDrift = new Float32Array(targetBoxCols);
      seedStarterDrift(state.boxDrift, 14, true);
      state.seededBoxOnce = true;
    } else {
      state.boxDrift = new Float32Array(0);
    }

    setCanvasInteractiveCursor("");
    updateUndoButtonStates();
    logSnowAction("reset snow overlay and settings to defaults");
  }

  function spawnParticles(posX, posY, count, baseVelX, baseVelY, maxSize) {
    for (let index = 0; index < count; index += 1) {
      if (state.particles.length >= MAX_PARTICLES) {
        state.particles.shift();
      }
      state.particles.push({
        posX,
        posY,
        velX: baseVelX + randomRange(-95, 95),
        velY: baseVelY + randomRange(-85, 45),
        radius: randomRange(1.4, maxSize || 4.2),
        life: randomRange(0.7, 1.9),
        maxLife: 1.9,
        settles: Math.random() < 0.85,
      });
    }
  }

  function makeBallSpeckles() {
    const speckles = [];
    for (let index = 0; index < 5; index += 1) {
      const angle = randomRange(0, Math.PI * 2);
      const distance = randomRange(0.22, 0.7);
      speckles.push({
        angle,
        distance,
        size: randomRange(0.08, 0.16),
        alpha: randomRange(0.18, 0.34),
      });
    }
    return speckles;
  }

  function createSnowball(posX, posY, radius, onBox) {
    if (state.balls.length >= MAX_BALLS) {
      let oldestFreeIndex = -1;
      for (let index = 0; index < state.balls.length; index += 1) {
        if (!state.grabDrag || state.grabDrag.ball !== state.balls[index]) {
          oldestFreeIndex = index;
          break;
        }
      }
      if (oldestFreeIndex !== -1) {
        const retired = state.balls.splice(oldestFreeIndex, 1)[0];
        spawnParticles(retired.posX, retired.posY, 10, 0, -40, 3.8);
      }
    }

    const ball = {
      id: state.nextEntityId,
      posX,
      posY,
      velX: 0,
      velY: 0,
      radius,
      rotation: randomRange(0, Math.PI * 2),
      onBox: Boolean(onBox),
      onFloor: false,
      idleSeconds: 0,
      durability: 100,
      speckles: makeBallSpeckles(),
    };
    state.nextEntityId += 1;
    state.balls.push(ball);
    return ball;
  }

  function shatterBall(ball, intensity, reason) {
    const index = state.balls.indexOf(ball);
    if (index === -1) {
      return;
    }
    state.balls.splice(index, 1);
    const chunkCount = clamp(Math.round(ball.radius * 0.9 + intensity * 0.02), 12, 34);
    spawnParticles(
      ball.posX,
      ball.posY,
      chunkCount,
      ball.velX * 0.28,
      -Math.max(70, Math.abs(ball.velY) * 0.28),
      clamp(ball.radius * 0.26, 3.5, 8),
    );
    logSnowAction(reason || "shattered a snowball");
  }

  function getSnowmanMetrics(snowman) {
    const computed = [];
    let currentBottom = snowman.baseY;
    for (let segIndex = 0; segIndex < snowman.segments.length; segIndex += 1) {
      const seg = snowman.segments[segIndex];
      const centerY = currentBottom - seg.radius;
      computed.push({
        centerX: snowman.posX + seg.offsetX,
        centerY,
        radius: seg.radius,
      });
      currentBottom = centerY - seg.radius * 0.56;
    }
    return computed;
  }

  function createSnowmanFromBalls(bottomBall, topBall) {
    if (state.snowmen.length >= MAX_SNOWMEN) {
      state.snowmen.shift();
    }
    const scarfOptions = [
      { color: "#c94048", name: "red" },
      { color: "#3f74b5", name: "blue" },
      { color: "#2f8f72", name: "green" },
      { color: "#a54a6f", name: "plum" },
    ];
    const chosenScarf = scarfOptions[Math.floor(Math.random() * scarfOptions.length)];
    const snowman = {
      id: state.nextEntityId,
      posX: bottomBall.posX,
      baseY: bottomBall.posY + bottomBall.radius,
      velX: (bottomBall.velX * 0.7 + topBall.velX * 0.3) * 0.5,
      velY: Math.min(0, bottomBall.velY * 0.3),
      onBox: bottomBall.onBox,
      onFloor: bottomBall.onFloor,
      facing: topBall.posX >= bottomBall.posX ? 1 : -1,
      scarfColor: chosenScarf.color,
      scarfName: chosenScarf.name,
      wobble: clamp((topBall.velX - bottomBall.velX) * 0.0012, -0.22, 0.22),
      wobbleVel: 0,
      segments: [
        { radius: bottomBall.radius, offsetX: 0 },
        {
          radius: Math.min(topBall.radius, bottomBall.radius * 0.86),
          offsetX: clamp((topBall.posX - bottomBall.posX) * 0.14, -4, 4),
        },
      ],
    };
    state.nextEntityId += 1;
    state.snowmen.push(snowman);
    spawnParticles(bottomBall.posX, bottomBall.posY - bottomBall.radius * 0.85, 10, 0, -45, 3);
    logSnowAction(
      `built a 2-tier snowman with a ${chosenScarf.name} scarf ${snowman.onBox ? "on the prompt box" : "on the floor bank"}`,
    );
    return snowman;
  }

  function tryUpgradeSnowman(snowman, ball) {
    if (snowman.segments.length >= 3) {
      return false;
    }
    const metrics = getSnowmanMetrics(snowman);
    const topSeg = metrics[metrics.length - 1];
    if (ball.radius > topSeg.radius * 0.94 || ball.radius < 6) {
      return false;
    }
    const dx = ball.posX - topSeg.centerX;
    const dy = ball.posY - topSeg.centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > topSeg.radius + ball.radius + 8) {
      return false;
    }
    if (ball.posY > topSeg.centerY - topSeg.radius * 0.1) {
      return false;
    }
    const relSpeed = Math.hypot(ball.velX - snowman.velX, ball.velY - snowman.velY);
    if (relSpeed > 440) {
      return false;
    }
    snowman.segments.push({
      radius: Math.min(ball.radius, topSeg.radius * 0.84),
      offsetX: clamp(dx * 0.12, -3.5, 3.5),
    });
    snowman.wobbleVel += clamp(dx * 0.04, -1.6, 1.6);
    spawnParticles(topSeg.centerX, topSeg.centerY - topSeg.radius * 0.85, 12, 0, -60, 3.2);
    logSnowAction(`upgraded a snowman to 3 tiers with a mini top hat`);
    return true;
  }

  function popSnowmanTop(snowman) {
    if (snowman.segments.length < 2) {
      return;
    }
    pushUndoSnapshot();
    const metrics = getSnowmanMetrics(snowman);
    const topMetric = metrics[metrics.length - 1];
    const poppedSegment = snowman.segments.pop();
    const poppedBall = createSnowball(topMetric.centerX, topMetric.centerY, poppedSegment.radius, false);
    poppedBall.velX = randomRange(-70, 70);
    poppedBall.velY = -180;
    if (snowman.segments.length < 2) {
      const baseMetric = metrics[0];
      const baseSegment = snowman.segments[0];
      const index = state.snowmen.indexOf(snowman);
      if (index !== -1) {
        state.snowmen.splice(index, 1);
      }
      const baseBall = createSnowball(
        baseMetric.centerX,
        baseMetric.centerY,
        baseSegment.radius,
        snowman.onBox,
      );
      baseBall.onFloor = snowman.onFloor;
    }
    logSnowAction("unstacked a snowman");
  }

  function createFlake(spawnAtTop) {
    const isForeground = Math.random() < 0.42;
    return {
      posX: randomRange(0, state.viewportWidth),
      posY: spawnAtTop ? randomRange(-40, -4) : randomRange(0, state.viewportHeight),
      radius: isForeground ? randomRange(2.1, 3.6) : randomRange(1.0, 2.0),
      speedY: isForeground ? randomRange(42, 78) : randomRange(20, 40),
      swayAmp: randomRange(8, 22),
      swayFreq: randomRange(0.7, 1.6),
      phase: randomRange(0, Math.PI * 2),
      alpha: isForeground ? randomRange(0.72, 0.94) : randomRange(0.32, 0.58),
    };
  }

  function updateFlakes(deltaTime) {
    const targetFlakeCount = settings.snowfallEnabled ? Math.round(92 * (settings.flakeAmountPct / 100)) : 0;

    while (state.flakes.length < targetFlakeCount) {
      state.flakes.push(createFlake(state.flakes.length > targetFlakeCount * 0.65));
    }
    if (state.flakes.length > targetFlakeCount) {
      state.flakes.length = targetFlakeCount;
    }

    const box = state.boxRect;
    const growthMultiplier = getCollectFactor();

    for (let flakeIndex = 0; flakeIndex < state.flakes.length; flakeIndex += 1) {
      const flake = state.flakes[flakeIndex];
      flake.posY += flake.speedY * deltaTime;
      flake.posX += Math.sin(state.elapsedTime * flake.swayFreq + flake.phase) * flake.swayAmp * deltaTime;

      if (flake.posX < -10) {
        flake.posX = state.viewportWidth + 8;
      } else if (flake.posX > state.viewportWidth + 10) {
        flake.posX = -8;
      }

      let landed = false;

      const maxRadius = getMaxBallRadius();
      for (let ballIndex = 0; ballIndex < state.balls.length; ballIndex += 1) {
        const ball = state.balls[ballIndex];
        const dx = flake.posX - ball.posX;
        const dy = flake.posY - ball.posY;
        if (dx * dx + dy * dy <= ball.radius * ball.radius && dy < 0) {
          if (ball.radius < maxRadius) {
            ball.radius = Math.min(maxRadius, ball.radius + 0.03 * growthMultiplier);
          }
          landed = true;
          break;
        }
      }

      if (
        !landed &&
        box &&
        settings.boxSnowVisible &&
        flake.posX >= box.left + 2 &&
        flake.posX <= box.right - 2
      ) {
        const boxSurface = getBoxSurfaceY(flake.posX) - getBoxDriftAt(flake.posX);
        if (flake.posY >= boxSurface && flake.posY <= boxSurface + 12) {
          addBoxSnow(flake.posX, flake.radius * 0.42, 3);
          landed = true;
        }
      }

      if (!landed && settings.floorEnabled) {
        const floorSurface = state.viewportHeight - getFloorDriftAt(flake.posX);
        if (flake.posY >= floorSurface) {
          addFloorSnow(flake.posX, flake.radius * 0.34, 3);
          landed = true;
        }
      }

      if (landed || flake.posY > state.viewportHeight + 12) {
        state.flakes[flakeIndex] = createFlake(true);
      }
    }
  }

  function updateParticles(deltaTime) {
    for (let index = state.particles.length - 1; index >= 0; index -= 1) {
      const particle = state.particles[index];
      particle.velY += GRAVITY * 0.72 * deltaTime;
      particle.velX *= Math.pow(0.88, deltaTime * 60);
      particle.posX += particle.velX * deltaTime;
      particle.posY += particle.velY * deltaTime;
      particle.life -= deltaTime;

      let settled = false;
      if (
        state.boxRect &&
        settings.boxSnowVisible &&
        particle.velY > 0 &&
        particle.posX >= state.boxRect.left &&
        particle.posX <= state.boxRect.right
      ) {
        const surfaceY = getBoxSurfaceY(particle.posX) - getBoxDriftAt(particle.posX);
        if (particle.posY >= surfaceY && particle.posY <= surfaceY + 14) {
          if (particle.settles) {
            addBoxSnow(particle.posX, particle.radius * 0.55, 2);
          }
          settled = true;
        }
      }

      if (!settled && particle.posY >= state.viewportHeight - getFloorDriftAt(particle.posX)) {
        if (particle.settles && settings.floorEnabled) {
          addFloorSnow(particle.posX, particle.radius * 0.5, 2);
        }
        settled = true;
      }

      if (settled || particle.life <= 0) {
        state.particles.splice(index, 1);
      }
    }
  }

  function stepBallsAndSnowmen(deltaTime) {
    const box = state.boxRect;
    const consumedBallIds = new Set();

    for (let index = 0; index < state.balls.length; index += 1) {
      const ball = state.balls[index];
      const isHeld = state.grabDrag && state.grabDrag.ball === ball;
      const isRolled = state.snowDrag && state.snowDrag.ball === ball;
      if (isHeld || isRolled) {
        ball.idleSeconds = 0;
        continue;
      }

      ball.velY += GRAVITY * deltaTime;
      ball.velX *= Math.pow(0.992, deltaTime * 60);
      ball.posX += ball.velX * deltaTime;
      ball.posY += ball.velY * deltaTime;

      if (ball.posX - ball.radius < 0) {
        ball.posX = ball.radius;
        const impact = Math.abs(ball.velX);
        ball.velX = -ball.velX * 0.5;
        if (impact > 420) {
          spawnParticles(0, ball.posY, 6, 90, -40, 3.2);
          ball.durability -= impact * 0.04;
        }
      } else if (ball.posX + ball.radius > state.viewportWidth) {
        ball.posX = state.viewportWidth - ball.radius;
        const impact = Math.abs(ball.velX);
        ball.velX = -ball.velX * 0.5;
        if (impact > 420) {
          spawnParticles(state.viewportWidth, ball.posY, 6, -90, -40, 3.2);
          ball.durability -= impact * 0.04;
        }
      }

      ball.onBox = false;
      ball.onFloor = false;

      if (box && ball.posX >= box.left - ball.radius * 0.3 && ball.posX <= box.right + ball.radius * 0.3) {
        const surfaceY = getBoxSurfaceY(ball.posX) - getBoxDriftAt(ball.posX) * 0.65;
        const previousBottom = ball.posY - ball.velY * deltaTime + ball.radius;
        const currentBottom = ball.posY + ball.radius;
        if (ball.velY >= 0 && previousBottom <= surfaceY + 18 && currentBottom >= surfaceY) {
          const impactSpeed = ball.velY;
          ball.posY = surfaceY - ball.radius;
          if (impactSpeed > 780 || ball.durability <= 0) {
            shatterBall(ball, impactSpeed, "smashed a snowball on the prompt box");
            consumedBallIds.add(ball.id);
            continue;
          }
          if (impactSpeed > 440) {
            ball.durability -= 26;
            ball.radius = Math.max(6, ball.radius - 1.4);
            spawnParticles(ball.posX, surfaceY, 7, ball.velX * 0.2, -90, 3.4);
            ball.velY = -impactSpeed * 0.22;
          } else {
            ball.velY = 0;
            ball.onBox = true;
            ball.velX *= Math.pow(0.92, deltaTime * 60);
            ball.rotation += (ball.velX * deltaTime) / Math.max(4, ball.radius);
          }
        }
      }

      const floorSurfaceY =
        state.viewportHeight - (settings.floorEnabled ? getFloorDriftAt(ball.posX) * 0.55 : 0);
      if (ball.posY + ball.radius >= floorSurfaceY) {
        const impactSpeed = Math.abs(ball.velY);
        ball.posY = floorSurfaceY - ball.radius;
        if (impactSpeed > 820 || ball.durability <= 0) {
          shatterBall(ball, impactSpeed, "smashed a snowball on the floor bank");
          consumedBallIds.add(ball.id);
          continue;
        }
        if (impactSpeed > 460) {
          ball.durability -= 28;
          ball.radius = Math.max(6, ball.radius - 1.6);
          spawnParticles(ball.posX, floorSurfaceY, 8, ball.velX * 0.2, -100, 3.6);
          ball.velY = -impactSpeed * 0.24;
        } else {
          ball.velY = 0;
          ball.onFloor = true;
          ball.velX *= Math.pow(0.9, deltaTime * 60);
          ball.rotation += (ball.velX * deltaTime) / Math.max(4, ball.radius);
        }
      }

      if (settings.autoMelt && Math.abs(ball.velX) < 6 && Math.abs(ball.velY) < 6) {
        ball.idleSeconds += deltaTime;
        if (ball.idleSeconds > 45) {
          ball.radius -= deltaTime * 0.24;
          if (ball.onBox) {
            addBoxSnow(ball.posX, deltaTime * 0.35, 3);
          } else if (ball.onFloor) {
            addFloorSnow(ball.posX, deltaTime * 0.35, 3);
          }
          if (ball.radius < 4) {
            consumedBallIds.add(ball.id);
          }
        }
      } else {
        ball.idleSeconds = 0;
      }
    }

    if (consumedBallIds.size > 0) {
      state.balls = state.balls.filter((ball) => !consumedBallIds.has(ball.id));
    }

    const stackedIds = new Set();
    for (let ballIndex = 0; ballIndex < state.balls.length; ballIndex += 1) {
      const ball = state.balls[ballIndex];
      if (stackedIds.has(ball.id)) {
        continue;
      }
      if (state.grabDrag && state.grabDrag.ball === ball) {
        continue;
      }
      if (state.snowDrag && state.snowDrag.ball === ball) {
        continue;
      }
      for (let manIndex = 0; manIndex < state.snowmen.length; manIndex += 1) {
        if (tryUpgradeSnowman(state.snowmen[manIndex], ball)) {
          stackedIds.add(ball.id);
          break;
        }
      }
    }

    const newSnowmenQueue = [];
    for (let firstIndex = 0; firstIndex < state.balls.length; firstIndex += 1) {
      const firstBall = state.balls[firstIndex];
      if (stackedIds.has(firstBall.id)) {
        continue;
      }
      for (let secondIndex = firstIndex + 1; secondIndex < state.balls.length; secondIndex += 1) {
        const secondBall = state.balls[secondIndex];
        if (stackedIds.has(secondBall.id)) {
          continue;
        }
        const firstHeld = state.grabDrag && state.grabDrag.ball === firstBall;
        const secondHeld = state.grabDrag && state.grabDrag.ball === secondBall;
        if (firstHeld || secondHeld) {
          continue;
        }

        const dx = secondBall.posX - firstBall.posX;
        const dy = secondBall.posY - firstBall.posY;
        const dist = Math.hypot(dx, dy);
        const minDist = firstBall.radius + secondBall.radius;
        if (dist >= minDist || dist === 0) {
          continue;
        }

        const larger = firstBall.radius >= secondBall.radius ? firstBall : secondBall;
        const smaller = larger === firstBall ? secondBall : firstBall;
        const relSpeed = Math.hypot(firstBall.velX - secondBall.velX, firstBall.velY - secondBall.velY);
        const isAbove = smaller.posY < larger.posY - larger.radius * 0.28;
        const goodRatio = smaller.radius <= larger.radius * 0.94 && smaller.radius >= 6;

        if (
          isAbove &&
          goodRatio &&
          relSpeed < 420 &&
          Math.abs(smaller.posX - larger.posX) < larger.radius * 0.92
        ) {
          stackedIds.add(firstBall.id);
          stackedIds.add(secondBall.id);
          newSnowmenQueue.push([larger, smaller]);
          break;
        }

        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        firstBall.posX -= nx * overlap;
        firstBall.posY -= ny * overlap;
        secondBall.posX += nx * overlap;
        secondBall.posY += ny * overlap;

        const rvx = secondBall.velX - firstBall.velX;
        const rvy = secondBall.velY - firstBall.velY;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const restitution = 0.35;
          const impulse = (-(1 + restitution) * velAlongNormal) / 2;
          firstBall.velX -= impulse * nx;
          firstBall.velY -= impulse * ny;
          secondBall.velX += impulse * nx;
          secondBall.velY += impulse * ny;
        }
      }
    }

    if (stackedIds.size > 0) {
      state.balls = state.balls.filter((ball) => !stackedIds.has(ball.id));
    }
    for (let index = 0; index < newSnowmenQueue.length; index += 1) {
      createSnowmanFromBalls(newSnowmenQueue[index][0], newSnowmenQueue[index][1]);
    }

    for (let index = 0; index < state.snowmen.length; index += 1) {
      const snowman = state.snowmen[index];
      const isHeld = state.snowmanDrag && state.snowmanDrag.snowman === snowman;
      if (isHeld) {
        continue;
      }

      snowman.velY += GRAVITY * deltaTime;
      snowman.velX *= Math.pow(0.95, deltaTime * 60);
      snowman.posX += snowman.velX * deltaTime;
      snowman.baseY += snowman.velY * deltaTime;

      const baseRadius = snowman.segments[0].radius;
      if (snowman.posX - baseRadius < 0) {
        snowman.posX = baseRadius;
        snowman.velX = -snowman.velX * 0.35;
        snowman.wobbleVel -= 0.8;
      } else if (snowman.posX + baseRadius > state.viewportWidth) {
        snowman.posX = state.viewportWidth - baseRadius;
        snowman.velX = -snowman.velX * 0.35;
        snowman.wobbleVel += 0.8;
      }

      snowman.onBox = false;
      snowman.onFloor = false;

      if (box && snowman.posX >= box.left && snowman.posX <= box.right) {
        const boxSurface = getBoxSurfaceY(snowman.posX) - getBoxDriftAt(snowman.posX) * 0.55;
        const prevBaseY = snowman.baseY - snowman.velY * deltaTime;
        if (snowman.velY >= 0 && prevBaseY <= boxSurface + 18 && snowman.baseY >= boxSurface) {
          if (snowman.velY > 180) {
            snowman.wobbleVel += clamp(snowman.velX * 0.01 + randomRange(-0.9, 0.9), -2.2, 2.2);
            spawnParticles(snowman.posX, boxSurface, 8, 0, -50, 3);
          }
          snowman.baseY = boxSurface;
          snowman.velY = 0;
          snowman.velX *= Math.pow(0.75, deltaTime * 60);
          snowman.onBox = true;
        }
      }

      const floorSurface =
        state.viewportHeight - (settings.floorEnabled ? getFloorDriftAt(snowman.posX) * 0.45 : 0);
      if (snowman.baseY >= floorSurface) {
        if (snowman.velY > 180) {
          snowman.wobbleVel += clamp(snowman.velX * 0.01 + randomRange(-0.9, 0.9), -2.2, 2.2);
          spawnParticles(snowman.posX, floorSurface, 8, 0, -50, 3);
        }
        snowman.baseY = floorSurface;
        snowman.velY = 0;
        snowman.velX *= Math.pow(0.72, deltaTime * 60);
        snowman.onFloor = true;
      }

      const springForce = -22 * snowman.wobble;
      snowman.wobbleVel += springForce * deltaTime;
      snowman.wobbleVel *= Math.pow(0.88, deltaTime * 60);
      snowman.wobble += snowman.wobbleVel * deltaTime;
    }
  }

  function hitTestBallOrSnowman(posX, posY) {
    for (let index = state.snowmen.length - 1; index >= 0; index -= 1) {
      const snowman = state.snowmen[index];
      const metrics = getSnowmanMetrics(snowman);
      for (let segIndex = metrics.length - 1; segIndex >= 0; segIndex -= 1) {
        const seg = metrics[segIndex];
        const dist = Math.hypot(posX - seg.centerX, posY - seg.centerY);
        if (dist <= seg.radius + 5) {
          return { type: "snowman", entity: snowman, segmentIndex: segIndex };
        }
      }
    }

    for (let index = state.balls.length - 1; index >= 0; index -= 1) {
      const ball = state.balls[index];
      const dist = Math.hypot(posX - ball.posX, posY - ball.posY);
      if (dist <= ball.radius + 5) {
        return { type: "ball", entity: ball };
      }
    }

    return null;
  }

  function isPointInBoxSnow(posX, posY) {
    const box = state.boxRect;
    if (!box || !settings.boxSnowVisible) {
      return false;
    }
    if (posX < box.left - 4 || posX > box.right + 4) {
      return false;
    }
    const surfaceY = getBoxSurfaceY(posX);
    const driftHeight = getBoxDriftAt(posX);
    if (driftHeight < 2.5) {
      return false;
    }
    return posY <= surfaceY + 4 && posY >= surfaceY - driftHeight - 10;
  }

  function isPointInFloorSnow(posX, posY) {
    if (!settings.floorEnabled) {
      return false;
    }
    const driftHeight = getFloorDriftAt(posX);
    if (driftHeight < 3) {
      return false;
    }
    return posY >= state.viewportHeight - driftHeight - 10;
  }

  function recordPointerVelocity(posX, posY, timeMs) {
    state.pointerHistory.push({ posX, posY, timeMs });
    while (state.pointerHistory.length > 8 && timeMs - state.pointerHistory[0].timeMs > 130) {
      state.pointerHistory.shift();
    }
  }

  function computeReleaseVelocity() {
    if (state.pointerHistory.length < 2) {
      return { velX: 0, velY: 0 };
    }
    const first = state.pointerHistory[0];
    const last = state.pointerHistory[state.pointerHistory.length - 1];
    const elapsedSec = Math.max(0.016, (last.timeMs - first.timeMs) / 1000);
    return {
      velX: clamp((last.posX - first.posX) / elapsedSec, -1200, 1200),
      velY: clamp((last.posY - first.posY) / elapsedSec, -1200, 1200),
    };
  }

  function setCanvasInteractiveCursor(cursorName) {
    if (!canvas) {
      return;
    }
    if (cursorName) {
      canvas.style.pointerEvents = "auto";
      canvas.style.cursor = cursorName;
    } else {
      canvas.style.pointerEvents = "none";
      canvas.style.cursor = "";
    }
  }

  function releaseAllDrags() {
    if (state.grabDrag) {
      const releaseVel = computeReleaseVelocity();
      state.grabDrag.ball.velX = releaseVel.velX;
      state.grabDrag.ball.velY = releaseVel.velY;

      if (Math.hypot(releaseVel.velX, releaseVel.velY) > 360) {
        logSnowAction(`threw a ${Math.round(state.grabDrag.ball.radius * 2)}px snowball`);
      }

      for (let manIndex = 0; manIndex < state.snowmen.length; manIndex += 1) {
        if (tryUpgradeSnowman(state.snowmen[manIndex], state.grabDrag.ball)) {
          const idx = state.balls.indexOf(state.grabDrag.ball);
          if (idx !== -1) {
            state.balls.splice(idx, 1);
          }
          break;
        }
      }
      state.grabDrag = null;
    }

    if (state.snowmanDrag) {
      const releaseVel = computeReleaseVelocity();
      state.snowmanDrag.snowman.velX = releaseVel.velX * 0.55;
      state.snowmanDrag.snowman.velY = releaseVel.velY * 0.4;
      state.snowmanDrag.snowman.wobbleVel += clamp(releaseVel.velX * 0.0025, -2.0, 2.0);
      state.snowmanDrag = null;
    }

    if (state.snowDrag) {
      if (state.snowDrag.ball) {
        const releaseVel = computeReleaseVelocity();
        state.snowDrag.ball.velX = releaseVel.velX * 0.65;
        state.snowDrag.ball.velY = Math.min(0, releaseVel.velY * 0.35);
      }
      state.snowDrag = null;
    }

    state.pointerHistory.length = 0;
    setCanvasInteractiveCursor("");
  }

  function isPetTarget(target) {
    return target instanceof Element && target.id === "pb-host";
  }

  function handlePointerDown(event) {
    if (!canvas || event.button !== 0 || isPetTarget(event.target)) {
      return;
    }
    if (uiContainer && uiContainer.contains(event.target)) {
      return;
    }

    const posX = event.clientX;
    const posY = event.clientY;
    state.pointerX = posX;
    state.pointerY = posY;
    state.lastPointerX = posX;
    state.lastPointerY = posY;
    state.pointerHistory.length = 0;
    recordPointerVelocity(posX, posY, performance.now());

    const hit = hitTestBallOrSnowman(posX, posY);
    if (hit) {
      event.preventDefault();
      event.stopPropagation();
      pushUndoSnapshot();
      if (hit.type === "ball") {
        state.grabDrag = {
          ball: hit.entity,
          offsetX: hit.entity.posX - posX,
          offsetY: hit.entity.posY - posY,
        };
      } else {
        state.snowmanDrag = {
          snowman: hit.entity,
          offsetX: hit.entity.posX - posX,
          offsetY: hit.entity.baseY - posY,
        };
      }
      setCanvasInteractiveCursor("grabbing");
      return;
    }

    if (isInteractiveDomElement(event.target)) {
      return;
    }

    if (isPointInBoxSnow(posX, posY)) {
      event.preventDefault();
      event.stopPropagation();
      state.snowDrag = {
        surface: "box",
        startX: posX,
        lastX: posX,
        lastY: posY,
        travel: 0,
        ball: null,
        snapshotSaved: false,
      };
      setCanvasInteractiveCursor("grabbing");
      return;
    }

    if (isPointInFloorSnow(posX, posY)) {
      event.preventDefault();
      event.stopPropagation();
      state.snowDrag = {
        surface: "floor",
        startX: posX,
        lastX: posX,
        lastY: posY,
        travel: 0,
        ball: null,
        snapshotSaved: false,
      };
      setCanvasInteractiveCursor("grabbing");
    }
  }

  function handlePointerMove(event) {
    if (!canvas) {
      return;
    }
    const posX = event.clientX;
    const posY = event.clientY;
    const nowMs = performance.now();
    const stepDx = state.pointerActive ? posX - state.lastPointerX : 0;
    const stepDy = state.pointerActive ? posY - state.lastPointerY : 0;
    const stepDist = Math.hypot(stepDx, stepDy);
    const instantSpeed = stepDist / Math.max(0.004, (nowMs - (state.lastMoveMs || nowMs - 16)) / 1000);
    state.lastMoveMs = nowMs;

    state.pointerX = posX;
    state.pointerY = posY;
    state.lastPointerX = posX;
    state.lastPointerY = posY;
    state.pointerActive = true;

    if (state.grabDrag) {
      recordPointerVelocity(posX, posY, nowMs);
      const ball = state.grabDrag.ball;
      ball.posX = clamp(posX + state.grabDrag.offsetX, ball.radius, state.viewportWidth - ball.radius);
      ball.posY = clamp(posY + state.grabDrag.offsetY, ball.radius, state.viewportHeight - ball.radius);
      ball.rotation += stepDx / Math.max(5, ball.radius);
      ball.velX = 0;
      ball.velY = 0;

      const maxRadius = getMaxBallRadius();
      if (isPointInBoxSnow(ball.posX, ball.posY + ball.radius * 0.7)) {
        const scooped = scoopSnowFromDrift("box", ball.posX, ball.radius);
        if (scooped > 0) {
          ball.radius = Math.min(
            maxRadius,
            Math.sqrt(ball.radius * ball.radius + scooped * 1.4 * getCollectFactor()),
          );
        }
      } else if (isPointInFloorSnow(ball.posX, ball.posY + ball.radius * 0.7)) {
        const scooped = scoopSnowFromDrift("floor", ball.posX, ball.radius);
        if (scooped > 0) {
          ball.radius = Math.min(
            maxRadius,
            Math.sqrt(ball.radius * ball.radius + scooped * 1.4 * getCollectFactor()),
          );
        }
      }
      return;
    }

    if (state.snowmanDrag) {
      recordPointerVelocity(posX, posY, nowMs);
      const snowman = state.snowmanDrag.snowman;
      snowman.posX = clamp(posX + state.snowmanDrag.offsetX, 20, state.viewportWidth - 20);
      snowman.baseY = clamp(posY + state.snowmanDrag.offsetY, 40, state.viewportHeight);
      snowman.wobbleVel -= clamp(stepDx * 0.015, -0.7, 0.7);
      snowman.velX = 0;
      snowman.velY = 0;
      return;
    }

    if (state.snowDrag) {
      recordPointerVelocity(posX, posY, nowMs);
      const drag = state.snowDrag;
      const isBox = drag.surface === "box";
      const box = state.boxRect;

      if (isBox && !box) {
        releaseAllDrags();
        return;
      }

      pushSnowWithCursor(drag.surface, posX, stepDx, instantSpeed);

      if (!drag.ball) {
        if (instantSpeed < 540) {
          drag.travel += stepDist;
        }
        if (drag.travel >= 10) {
          if (!drag.snapshotSaved) {
            pushUndoSnapshot();
            drag.snapshotSaved = true;
          }
          const startRadius = getStartBallRadius();
          const spawnX = isBox
            ? clamp(posX, box.left + startRadius, box.right - startRadius)
            : clamp(posX, startRadius, state.viewportWidth - startRadius);
          const surfaceY = isBox
            ? getBoxSurfaceY(spawnX) - getBoxDriftAt(spawnX) * 0.35
            : state.viewportHeight - getFloorDriftAt(spawnX) * 0.35;
          drag.ball = createSnowball(spawnX, surfaceY - startRadius, startRadius, isBox);
          logSnowAction(`rolled a snowball ${isBox ? "on the prompt box" : "on the floor bank"}`);
        }
      } else {
        const ball = drag.ball;
        const nextX = isBox
          ? clamp(posX, box.left + 4, box.right - 4)
          : clamp(posX, ball.radius, state.viewportWidth - ball.radius);
        const moveDx = nextX - ball.posX;
        ball.posX = nextX;
        ball.rotation += moveDx / Math.max(4, ball.radius);

        const currentSurfaceY = isBox
          ? getBoxSurfaceY(ball.posX) - getBoxDriftAt(ball.posX) * 0.3
          : state.viewportHeight - getFloorDriftAt(ball.posX) * 0.3;
        if (posY < currentSurfaceY - ball.radius * 2.1 - 24) {
          state.grabDrag = {
            ball,
            offsetX: 0,
            offsetY: 0,
          };
          state.snowDrag = null;
          return;
        }

        const scooped = scoopSnowFromDrift(drag.surface, ball.posX, ball.radius);
        const collectFactor = getCollectFactor();
        const extraTrickle = Math.abs(moveDx) * 0.09 * collectFactor;
        const maxRadius = getMaxBallRadius();
        const areaGain = scooped * 2.2 * collectFactor + extraTrickle * Math.max(4, ball.radius * 0.55);
        const nextRadius = Math.sqrt(ball.radius * ball.radius + areaGain);

        if (settings.crumbleAtMax && nextRadius >= maxRadius) {
          shatterBall(ball, 400, "rolled a snowball past max size until it crumbled");
          state.snowDrag = null;
          setCanvasInteractiveCursor("");
          return;
        }

        ball.radius = Math.min(maxRadius, nextRadius);
        ball.posY = currentSurfaceY - ball.radius;
        if (Math.abs(moveDx) > 1.5 && Math.random() < 0.45) {
          spawnParticles(
            ball.posX - Math.sign(moveDx) * ball.radius * 0.6,
            currentSurfaceY,
            1,
            -moveDx * 6,
            -randomRange(20, 70),
            2.5,
          );
        }
      }
      return;
    }

    if (isPetTarget(event.target)) {
      setCanvasInteractiveCursor("");
      return;
    }

    if (stepDist > 0.5) {
      if (isPointInBoxSnow(posX, posY)) {
        pushSnowWithCursor("box", posX, stepDx, instantSpeed);
      } else if (isPointInFloorSnow(posX, posY)) {
        pushSnowWithCursor("floor", posX, stepDx, instantSpeed);
      }
    }

    if (!uiContainer || !uiContainer.contains(event.target)) {
      const hoverHit = hitTestBallOrSnowman(posX, posY);
      state.hoveredTarget = hoverHit;
      if (hoverHit) {
        setCanvasInteractiveCursor("grab");
      } else {
        setCanvasInteractiveCursor("");
      }
    } else if (canvas.style.pointerEvents === "auto") {
      setCanvasInteractiveCursor("");
    }
  }

  function handleDoubleClick(event) {
    if (!canvas || isPetTarget(event.target) || (uiContainer && uiContainer.contains(event.target))) {
      return;
    }
    const hit = hitTestBallOrSnowman(event.clientX, event.clientY);
    if (hit && hit.type === "snowman") {
      event.preventDefault();
      event.stopPropagation();
      popSnowmanTop(hit.entity);
    }
  }

  function handleContextMenu(event) {
    if (!canvas || isPetTarget(event.target) || (uiContainer && uiContainer.contains(event.target))) {
      return;
    }
    const hit = hitTestBallOrSnowman(event.clientX, event.clientY);
    if (hit && hit.type === "snowman") {
      event.preventDefault();
      popSnowmanTop(hit.entity);
    }
  }

  function handleKeyDown(event) {
    if (isTextInputElement(document.activeElement) || isTextInputElement(event.target)) {
      return;
    }
    const isAccel = event.ctrlKey || event.metaKey;
    if (!isAccel) {
      return;
    }
    const lowerKey = event.key.toLowerCase();
    if (lowerKey === "z" && !event.shiftKey) {
      event.preventDefault();
      performUndo();
    } else if ((lowerKey === "z" && event.shiftKey) || lowerKey === "y") {
      event.preventDefault();
      performRedo();
    }
  }

  function getSnowPalette() {
    if (state.isDarkTheme) {
      return {
        driftTop: "#ffffff",
        driftMid: "#eaf2fc",
        driftBottom: "#bfd2e8",
        driftOutline: "rgba(180, 205, 232, 0.36)",
        ballLight: "#ffffff",
        ballMid: "#e8f1fb",
        ballShadow: "#b9cde4",
        ballStroke: "rgba(155, 182, 212, 0.48)",
        flakeFill: "#f4f9ff",
      };
    }
    return {
      driftTop: "#ffffff",
      driftMid: "#eef4fb",
      driftBottom: "#cddced",
      driftOutline: "rgba(116, 146, 180, 0.48)",
      ballLight: "#ffffff",
      ballMid: "#edf3fa",
      ballShadow: "#c4d5e8",
      ballStroke: "rgba(110, 142, 178, 0.56)",
      flakeFill: "#dce8f6",
    };
  }

  function drawBoxSnowDrift(palette) {
    const box = state.boxRect;
    const drift = state.boxDrift;
    if (!box || !settings.boxSnowVisible || drift.length < 2) {
      return;
    }

    let maxDepth = 0;
    for (let index = 0; index < drift.length; index += 1) {
      if (drift[index] > maxDepth) {
        maxDepth = drift[index];
      }
    }
    if (maxDepth < 0.6) {
      return;
    }

    const pointsTop = [];
    const pointsBase = [];
    const lastIndex = drift.length - 1;
    for (let index = 0; index < drift.length; index += 1) {
      const worldX = box.left + (index / lastIndex) * box.width;
      const baseY = getBoxSurfaceY(worldX) + 2;
      pointsBase.push({ xPos: worldX, yPos: baseY });
      pointsTop.push({ xPos: worldX, yPos: baseY - drift[index] });
    }

    ctx.beginPath();
    ctx.moveTo(pointsBase[0].xPos, pointsBase[0].yPos);
    ctx.lineTo(pointsTop[0].xPos, pointsTop[0].yPos);

    for (let index = 1; index < pointsTop.length - 1; index += 1) {
      const midX = (pointsTop[index].xPos + pointsTop[index + 1].xPos) * 0.5;
      const midY = (pointsTop[index].yPos + pointsTop[index + 1].yPos) * 0.5;
      ctx.quadraticCurveTo(pointsTop[index].xPos, pointsTop[index].yPos, midX, midY);
    }
    const finalTop = pointsTop[pointsTop.length - 1];
    ctx.lineTo(finalTop.xPos, finalTop.yPos);

    for (let index = pointsBase.length - 1; index >= 0; index -= 1) {
      ctx.lineTo(pointsBase[index].xPos, pointsBase[index].yPos);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, box.top - maxDepth, 0, box.top + 8);
    grad.addColorStop(0, palette.driftTop);
    grad.addColorStop(0.68, palette.driftMid);
    grad.addColorStop(1, palette.driftBottom);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.driftOutline;
    ctx.stroke();
  }

  function drawFloorSnowDrift(palette) {
    const drift = state.floorDrift;
    if (!settings.floorEnabled || drift.length < 2) {
      return;
    }

    let maxDepth = 0;
    for (let index = 0; index < drift.length; index += 1) {
      if (drift[index] > maxDepth) {
        maxDepth = drift[index];
      }
    }
    if (maxDepth < 0.8) {
      return;
    }

    const lastIndex = drift.length - 1;
    const points = [];
    for (let index = 0; index < drift.length; index += 1) {
      const worldX = (index / lastIndex) * state.viewportWidth;
      points.push({ xPos: worldX, yPos: state.viewportHeight - drift[index] });
    }

    ctx.beginPath();
    ctx.moveTo(0, state.viewportHeight + 2);
    ctx.lineTo(points[0].xPos, points[0].yPos);

    for (let index = 1; index < points.length - 1; index += 1) {
      const midX = (points[index].xPos + points[index + 1].xPos) * 0.5;
      const midY = (points[index].yPos + points[index + 1].yPos) * 0.5;
      ctx.quadraticCurveTo(points[index].xPos, points[index].yPos, midX, midY);
    }
    ctx.lineTo(points[points.length - 1].xPos, points[points.length - 1].yPos);
    ctx.lineTo(state.viewportWidth, state.viewportHeight + 2);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, state.viewportHeight - maxDepth, 0, state.viewportHeight);
    grad.addColorStop(0, palette.driftTop);
    grad.addColorStop(0.55, palette.driftMid);
    grad.addColorStop(1, palette.driftBottom);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.driftOutline;
    ctx.stroke();
  }

  function drawSnowSphere(centerX, centerY, radius, rotation, speckles, palette) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);

    const grad = ctx.createRadialGradient(
      centerX - radius * 0.3,
      centerY - radius * 0.32,
      radius * 0.1,
      centerX,
      centerY,
      radius * 1.08,
    );
    grad.addColorStop(0, palette.ballLight);
    grad.addColorStop(0.62, palette.ballMid);
    grad.addColorStop(1, palette.ballShadow);
    ctx.fillStyle = grad;
    ctx.fill();

    if (speckles && speckles.length > 0) {
      ctx.clip();
      ctx.fillStyle = "rgba(170, 195, 224, 0.42)";
      for (let index = 0; index < speckles.length; index += 1) {
        const sp = speckles[index];
        const angle = sp.angle + rotation;
        const px = centerX + Math.cos(angle) * sp.distance * radius;
        const py = centerY + Math.sin(angle) * sp.distance * radius;
        ctx.globalAlpha = sp.alpha;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.2, sp.size * radius), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.ballStroke;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawSnowman(snowman, palette) {
    const metrics = getSnowmanMetrics(snowman);
    const facing = snowman.facing || 1;
    const isHovered =
      state.hoveredTarget && state.hoveredTarget.type === "snowman" && state.hoveredTarget.entity === snowman;

    ctx.save();
    ctx.translate(snowman.posX, snowman.baseY);
    ctx.rotate(snowman.wobble);
    ctx.translate(-snowman.posX, -snowman.baseY);

    const torsoMetric = metrics.length === 3 ? metrics[1] : metrics[0];
    const armLen = torsoMetric.radius * 1.05;
    ctx.strokeStyle = "#6c4830";
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1.6, torsoMetric.radius * 0.13);

    for (let side = -1; side <= 1; side += 2) {
      const startX = torsoMetric.centerX + side * torsoMetric.radius * 0.85;
      const startY = torsoMetric.centerY - torsoMetric.radius * 0.1;
      const endX = startX + side * armLen;
      const endY = startY - armLen * 0.36;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.moveTo(endX - side * armLen * 0.25, endY + armLen * 0.08);
      ctx.lineTo(endX - side * armLen * 0.08, endY - armLen * 0.25);
      ctx.stroke();
    }

    for (let index = 0; index < metrics.length; index += 1) {
      const seg = metrics[index];
      drawSnowSphere(seg.centerX, seg.centerY, seg.radius, 0, null, palette);
    }

    const buttonColor = "#242830";
    const buttonCount = metrics.length === 3 ? 3 : 2;
    ctx.fillStyle = buttonColor;
    for (let buttonIdx = 0; buttonIdx < buttonCount; buttonIdx += 1) {
      const ratio = (buttonIdx - (buttonCount - 1) / 2) * 0.42;
      ctx.beginPath();
      ctx.arc(
        torsoMetric.centerX + facing * torsoMetric.radius * 0.14,
        torsoMetric.centerY + ratio * torsoMetric.radius,
        Math.max(1.3, torsoMetric.radius * 0.11),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    const headMetric = metrics[metrics.length - 1];
    const neckY = headMetric.centerY + headMetric.radius * 0.78;
    const scarfThickness = Math.max(3.5, headMetric.radius * 0.34);
    ctx.strokeStyle = snowman.scarfColor;
    ctx.lineCap = "round";
    ctx.lineWidth = scarfThickness;
    ctx.beginPath();
    ctx.moveTo(headMetric.centerX - headMetric.radius * 0.72, neckY);
    ctx.quadraticCurveTo(
      headMetric.centerX,
      neckY + scarfThickness * 0.65,
      headMetric.centerX + headMetric.radius * 0.72,
      neckY,
    );
    ctx.stroke();

    const tailSway = Math.sin(state.elapsedTime * 2.2 + snowman.id) * 2.4;
    ctx.beginPath();
    ctx.moveTo(headMetric.centerX + facing * headMetric.radius * 0.45, neckY + 1);
    ctx.quadraticCurveTo(
      headMetric.centerX + facing * headMetric.radius * 0.7 + tailSway,
      neckY + headMetric.radius * 0.7,
      headMetric.centerX + facing * headMetric.radius * 0.65 + tailSway,
      neckY + headMetric.radius * 1.1,
    );
    ctx.stroke();

    const eyeY = headMetric.centerY - headMetric.radius * 0.16;
    const eyeSpread = headMetric.radius * 0.32;
    const eyeRadius = Math.max(1.2, headMetric.radius * 0.12);
    ctx.fillStyle = buttonColor;
    ctx.beginPath();
    ctx.arc(headMetric.centerX - eyeSpread * 0.7 + facing * 1.2, eyeY, eyeRadius, 0, Math.PI * 2);
    ctx.arc(headMetric.centerX + eyeSpread * 0.8 + facing * 1.2, eyeY, eyeRadius, 0, Math.PI * 2);
    ctx.fill();

    for (let dotIndex = -2; dotIndex <= 2; dotIndex += 1) {
      const smileX = headMetric.centerX + facing * 1.1 + dotIndex * headMetric.radius * 0.16;
      const smileY =
        headMetric.centerY + headMetric.radius * 0.34 - Math.abs(dotIndex) * headMetric.radius * 0.04;
      ctx.beginPath();
      ctx.arc(smileX, smileY, Math.max(0.8, headMetric.radius * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }

    const noseBaseX = headMetric.centerX + facing * headMetric.radius * 0.08;
    const noseBaseY = headMetric.centerY + headMetric.radius * 0.06;
    const noseLen = headMetric.radius * 0.68;
    ctx.fillStyle = "#eb7524";
    ctx.beginPath();
    ctx.moveTo(noseBaseX, noseBaseY - headMetric.radius * 0.14);
    ctx.lineTo(noseBaseX + facing * noseLen, noseBaseY + headMetric.radius * 0.04);
    ctx.lineTo(noseBaseX, noseBaseY + headMetric.radius * 0.14);
    ctx.closePath();
    ctx.fill();

    if (metrics.length === 3) {
      const hatX = headMetric.centerX - facing * headMetric.radius * 0.08;
      const hatY = headMetric.centerY - headMetric.radius * 0.86;
      const hatWidth = headMetric.radius * 1.15;
      const hatHeight = headMetric.radius * 0.95;

      ctx.save();
      ctx.translate(hatX, hatY);
      ctx.rotate(-0.08 * facing);
      ctx.fillStyle = "#1f232a";
      ctx.beginPath();
      ctx.roundRect(-hatWidth * 0.72, -3, hatWidth * 1.44, 5, 2.5);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-hatWidth * 0.45, -hatHeight, hatWidth * 0.9, hatHeight, 3);
      ctx.fill();
      ctx.fillStyle = "#c94048";
      ctx.fillRect(-hatWidth * 0.45, -hatHeight * 0.28, hatWidth * 0.9, Math.max(2.6, hatHeight * 0.18));
      ctx.restore();
    }

    if (isHovered) {
      ctx.strokeStyle = "rgba(140, 195, 255, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(headMetric.centerX, headMetric.centerY, headMetric.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderScene() {
    if (!ctx) {
      return;
    }
    ctx.clearRect(0, 0, state.viewportWidth, state.viewportHeight);
    const palette = getSnowPalette();

    ctx.fillStyle = palette.flakeFill;
    for (let index = 0; index < state.flakes.length; index += 1) {
      const flake = state.flakes[index];
      ctx.globalAlpha = flake.alpha;
      ctx.beginPath();
      ctx.arc(flake.posX, flake.posY, flake.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawBoxSnowDrift(palette);
    drawFloorSnowDrift(palette);

    for (let index = 0; index < state.balls.length; index += 1) {
      const ball = state.balls[index];
      drawSnowSphere(ball.posX, ball.posY, ball.radius, ball.rotation, ball.speckles, palette);
    }

    for (let index = 0; index < state.snowmen.length; index += 1) {
      drawSnowman(state.snowmen[index], palette);
    }

    for (let index = 0; index < state.particles.length; index += 1) {
      const particle = state.particles[index];
      ctx.globalAlpha = clamp(particle.life / 0.85, 0, 0.95);
      ctx.fillStyle = palette.driftTop;
      ctx.beginPath();
      ctx.arc(particle.posX, particle.posY, particle.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- Pet on the page ----
  let pet = null;
  let petPrev = null;
  let petTravel = 0;

  function tellPet(message) {
    document.dispatchEvent(new CustomEvent("pbx:snow", { detail: JSON.stringify(message) }));
  }

  function petIsLive() {
    return Boolean(pet) && performance.now() - pet.seen < 500;
  }

  function petSurface(posX, feetY) {
    const box = state.boxRect;
    if (box && posX >= box.left && posX <= box.right && feetY > box.top - 70 && feetY < box.top + 24) {
      return "box";
    }
    return feetY > state.viewportHeight - 70 ? "floor" : null;
  }

  function handlePetCommand(command) {
    const direction = pet.x > state.viewportWidth / 2 ? -1 : 1;
    const besideX = (distance) => clamp(pet.x + direction * distance, 24, state.viewportWidth - 24);
    if (command.manual) {
      pushUndoSnapshot();
    }
    if (command.cmd === "roll") {
      createSnowball(besideX(pet.w / 2 + 16), pet.feet - 12, 9, false);
      logSnowAction("the pet started rolling a snowball");
    } else if (command.cmd === "build" && state.snowmen.length < MAX_SNOWMEN) {
      const baseX = besideX(pet.w / 2 + 48);
      const bottom = createSnowball(baseX, pet.feet - 18, 18, petSurface(baseX, pet.feet) === "box");
      const top = createSnowball(baseX, pet.feet - 44, 12, false);
      state.balls = state.balls.filter((ball) => ball !== bottom && ball !== top);
      createSnowmanFromBalls(bottom, top);
    } else if (command.cmd === "throw") {
      const startX = besideX(pet.w / 2 + 10);
      const startY = pet.feet - pet.h - 6;
      let target = null;
      state.snowmen.forEach((snowman) => {
        if (!target || Math.abs(snowman.posX - pet.x) < Math.abs(target.posX - pet.x)) {
          target = snowman;
        }
      });
      const metrics = target ? getSnowmanMetrics(target) : null;
      const goal = metrics ? metrics[metrics.length - 1] : null;
      const goalX = goal ? goal.centerX : besideX(260);
      const goalY = goal ? goal.centerY : startY;
      const flight = 0.55;
      const ball = createSnowball(startX, startY, 7, false);
      ball.velX = ((goalX - startX) / flight) * 1.14;
      ball.velY = (goalY - startY - 0.5 * GRAVITY * flight * flight) / flight;
      ball.thrown = true;
      logSnowAction("the pet threw a snowball");
    }
  }

  document.addEventListener("pbx:pet", (event) => {
    try {
      const message = JSON.parse(event.detail);
      if (message.type === "state") {
        pet = { ...message, seen: performance.now() };
      } else if (!petIsLive()) {
        return;
      } else if (message.type === "command") {
        handlePetCommand(message);
      } else if (message.type === "shake") {
        spawnParticles(pet.x, pet.feet - pet.h, 14, 0, -70, 3);
      }
    } catch (error) {
      // Ignore malformed messages.
    }
  });

  function stepThrownBalls() {
    state.balls.slice().forEach((ball) => {
      if (!ball.thrown) {
        return;
      }
      if (ball.onBox || ball.onFloor || (state.grabDrag && state.grabDrag.ball === ball)) {
        ball.thrown = false;
        return;
      }
      for (const snowman of state.snowmen) {
        const hit = getSnowmanMetrics(snowman).some(
          (seg) => Math.hypot(ball.posX - seg.centerX, ball.posY - seg.centerY) < seg.radius + ball.radius,
        );
        if (hit) {
          snowman.wobbleVel += ball.velX >= 0 ? 2 : -2;
          shatterBall(ball, 500, "hit a snowman with a snowball");
          return;
        }
      }
    });
  }

  function stepPet(deltaTime) {
    stepThrownBalls();
    if (!petIsLive()) {
      petPrev = null;
      return;
    }
    const surface = petSurface(pet.x, pet.feet);
    const flying = pet.mode === "parachute" || pet.mode === "rocket";
    const moveX = petPrev ? pet.x - petPrev.x : 0;
    const direction = moveX >= 0 ? 1 : -1;

    if (surface && !flying) {
      if (petPrev && (petPrev.flying || !petPrev.surface)) {
        spawnParticles(pet.x, pet.feet, 14, 0, -90, 3.4);
      }
      petTravel += Math.abs(moveX);
      if (petTravel > (pet.drag ? 6 : 14)) {
        petTravel = 0;
        pushSnowWithCursor(surface, pet.x, moveX, pet.drag ? 500 : 130);
        spawnParticles(pet.x - direction * pet.w * 0.3, pet.feet, 1, -direction * 40, -50, 2.4);
      }
    }

    const bodyY = pet.feet - pet.h / 2;
    state.balls.slice().forEach((ball) => {
      if (ball.thrown || (state.grabDrag && state.grabDrag.ball === ball)) {
        return;
      }
      const reach = ball.radius + pet.w * 0.34;
      const offsetX = ball.posX - pet.x;
      if (Math.abs(offsetX) >= reach || Math.abs(ball.posY - bodyY) >= ball.radius + pet.h * 0.45) {
        return;
      }
      const speed = Math.hypot(ball.velX, ball.velY);
      const side = offsetX >= 0 ? 1 : -1;
      if (speed > 330 && !pet.drag) {
        shatterBall(ball, speed, "hit the pet with a snowball");
        tellPet({ type: "hit", speed });
        return;
      }
      ball.velX = side * Math.max(60, (Math.abs(moveX) / deltaTime) * 1.3);
      ball.posX = pet.x + side * reach;
      ball.rotation += moveX / Math.max(4, ball.radius);
      if (surface && Math.abs(moveX) > 0.3) {
        const scooped = scoopSnowFromDrift(surface, ball.posX, ball.radius);
        ball.radius = Math.min(
          getMaxBallRadius(),
          Math.sqrt(ball.radius * ball.radius + scooped * 1.8 * getCollectFactor() + Math.abs(moveX)),
        );
      }
    });

    state.snowmen.forEach((snowman) => {
      const touching =
        Math.abs(snowman.posX - pet.x) < snowman.segments[0].radius + pet.w * 0.3 &&
        Math.abs(snowman.baseY - pet.feet) < 50;
      if (touching && Math.abs(moveX) > 0.3 && Math.abs(snowman.wobbleVel) < 0.3) {
        snowman.wobbleVel += direction * 1.4;
      }
    });

    let depth = 0;
    if (surface === "box") {
      depth = getBoxDriftAt(pet.x);
    } else if (surface === "floor") {
      depth = getFloorDriftAt(pet.x);
    }
    petPrev = { x: pet.x, surface, flying };
    tellPet({ type: "tick", depth, snowing: settings.snowfallEnabled });
  }

  function mainLoop(nowMs) {
    const rawDelta = (nowMs - state.lastFrameTime) / 1000;
    const deltaTime = clamp(rawDelta, 0.001, 0.05);
    state.lastFrameTime = nowMs;
    state.elapsedTime += deltaTime;

    syncPromptBox(nowMs, false);
    updateFlakes(deltaTime);
    relaxDrift(state.boxDrift, MAX_SLOPE);
    relaxDrift(state.floorDrift, MAX_SLOPE);
    stepPet(deltaTime);
    stepBallsAndSnowmen(deltaTime);
    updateParticles(deltaTime);
    renderScene();

    state.animationFrameId = requestAnimationFrame(mainLoop);
  }

  function makeSvgIcon(pathData, viewBoxSize) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${viewBoxSize || 24} ${viewBoxSize || 24}`);
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    for (let index = 0; index < pathData.length; index += 1) {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", pathData[index]);
      svg.appendChild(path);
    }
    return svg;
  }

  function updateUndoButtonStates() {
    if (!undoBtn || !redoBtn) {
      return;
    }
    undoBtn.disabled = state.undoStack.length === 0;
    redoBtn.disabled = state.redoStack.length === 0;
  }

  function createHolidayLayer() {
    const LIGHT_COLORS = ["#ff4d5a", "#ffd23f", "#3ddc84", "#4aa8ff", "#d77bff"];
    const GIFT_PALETTES = [
      { box: "#c93b47", ribbon: "#ffd966" },
      { box: "#2e7d5b", ribbon: "#f4606c" },
      { box: "#3568a8", ribbon: "#f5f7fb" },
      { box: "#7c4789", ribbon: "#ffd166" }
    ];
    const GIFT_MESSAGES = [
      "Ho ho ho!",
      "A tiny sleigh bell!",
      "Warm cocoa!",
      "A candy cane!",
      "Happy New Year!",
      "Cozy winter socks!"
    ];

    const gifts = [];
    const sparks = [];
    const notes = [];
    const prefersCalmMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let festiveCanvas = null;
    let festiveCtx = null;
    let santaSleigh = null;
    let audioCtx = null;
    let nextSantaDelay = 8;
    let animClock = 0;
    let lastFrameMs = 0;

    function pickRandom(items) {
      return items[Math.floor(Math.random() * items.length)];
    }

    function drawRoundedBox(targetCtx, posX, posY, width, height, radius) {
      const safeRadius = Math.min(radius, width * 0.5, height * 0.5);
      targetCtx.beginPath();
      targetCtx.moveTo(posX + safeRadius, posY);
      targetCtx.lineTo(posX + width - safeRadius, posY);
      targetCtx.quadraticCurveTo(posX + width, posY, posX + width, posY + safeRadius);
      targetCtx.lineTo(posX + width, posY + height - safeRadius);
      targetCtx.quadraticCurveTo(posX + width, posY + height, posX + width - safeRadius, posY + height);
      targetCtx.lineTo(posX + safeRadius, posY + height);
      targetCtx.quadraticCurveTo(posX, posY + height, posX, posY + height - safeRadius);
      targetCtx.lineTo(posX, posY + safeRadius);
      targetCtx.quadraticCurveTo(posX, posY, posX + safeRadius, posY);
      targetCtx.closePath();
    }

    function playChimeSequence(frequencies) {
      if (!settings.holidaySounds) {
        return;
      }
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) {
          return;
        }
        audioCtx = audioCtx || new AudioCtor();
        frequencies.forEach((hz, idx) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          const startTime = audioCtx.currentTime + idx * 0.11;
          osc.frequency.value = hz;
          gain.gain.setValueAtTime(0.055, startTime);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.48);
          osc.connect(gain).connect(audioCtx.destination);
          osc.start(startTime);
          osc.stop(startTime + 0.5);
        });
      } catch (error) {
        // Audio playback blocked or unavailable.
      }
    }

    function spawnSparkBurst(centerX, centerY, sparkCount) {
      const baseColor = pickRandom(LIGHT_COLORS);
      for (let index = 0; index < sparkCount && sparks.length < 500; index += 1) {
        const angle = randomRange(0, Math.PI * 2);
        const speed = randomRange(40, 260);
        sparks.push({
          posX: centerX,
          posY: centerY,
          velX: Math.cos(angle) * speed,
          velY: Math.sin(angle) * speed,
          life: randomRange(0.7, 1.5),
          color: Math.random() < 0.7 ? baseColor : pickRandom(LIGHT_COLORS)
        });
      }
    }

    function launchFireworks() {
      for (let volley = 0; volley < 5; volley += 1) {
        window.setTimeout(() => {
          spawnSparkBurst(
            randomRange(0.15, 0.85) * window.innerWidth,
            randomRange(0.12, 0.45) * window.innerHeight,
            70
          );
          playChimeSequence([pickRandom([523, 659, 784])]);
        }, volley * 380);
      }
    }

    function callSantaSleigh() {
      if (santaSleigh) {
        return;
      }
      santaSleigh = {
        posX: -140,
        baseY: randomRange(96, 172),
        nextDropX: randomRange(0.2, 0.4) * window.innerWidth
      };
      playChimeSequence([784, 784, 784, 784, 784, 784, 784, 932, 622, 698, 784]);
    }

    function drawReindeerVector(targetCtx, centerX, centerY, stridePhase, isLead) {
      targetCtx.save();
      targetCtx.translate(centerX, centerY);

      const legSwing = Math.sin(stridePhase) * 5;
      targetCtx.strokeStyle = "#6e472c";
      targetCtx.lineWidth = 2.4;
      targetCtx.lineCap = "round";

      // Legs
      targetCtx.beginPath();
      targetCtx.moveTo(-7, 4);
      targetCtx.lineTo(-10 - legSwing, 13);
      targetCtx.moveTo(-4, 4);
      targetCtx.lineTo(-3 + legSwing * 0.6, 12);
      targetCtx.moveTo(6, 4);
      targetCtx.lineTo(10 + legSwing, 12);
      targetCtx.moveTo(8, 4);
      targetCtx.lineTo(13 - legSwing * 0.5, 11);
      targetCtx.stroke();

      // Body and neck
      targetCtx.fillStyle = "#8a5a38";
      targetCtx.beginPath();
      targetCtx.ellipse(0, 1, 11, 5.5, -0.06, 0, Math.PI * 2);
      targetCtx.fill();

      // Tail
      targetCtx.fillStyle = "#f2ebe1";
      targetCtx.beginPath();
      targetCtx.arc(-11, -1, 2.2, 0, Math.PI * 2);
      targetCtx.fill();

      // Neck and head
      targetCtx.strokeStyle = "#8a5a38";
      targetCtx.lineWidth = 4.6;
      targetCtx.beginPath();
      targetCtx.moveTo(7, -1);
      targetCtx.lineTo(12, -9);
      targetCtx.stroke();

      targetCtx.fillStyle = "#8a5a38";
      targetCtx.beginPath();
      targetCtx.ellipse(14.5, -10.5, 5.2, 3.3, 0.12, 0, Math.PI * 2);
      targetCtx.fill();

      // Antlers
      targetCtx.strokeStyle = "#d9c4a3";
      targetCtx.lineWidth = 1.5;
      targetCtx.beginPath();
      targetCtx.moveTo(11, -13);
      targetCtx.lineTo(8, -21);
      targetCtx.moveTo(9.5, -17);
      targetCtx.lineTo(13, -19.5);
      targetCtx.moveTo(13, -13);
      targetCtx.lineTo(15, -20);
      targetCtx.stroke();

      // Collar and nose
      targetCtx.strokeStyle = "#c93b47";
      targetCtx.lineWidth = 2;
      targetCtx.beginPath();
      targetCtx.moveTo(7.5, -4);
      targetCtx.lineTo(12, -5.5);
      targetCtx.stroke();

      targetCtx.fillStyle = isLead ? "#ff4252" : "#2b2220";
      targetCtx.beginPath();
      targetCtx.arc(19.6, -10.5, isLead ? 2.1 : 1.5, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.restore();
    }

    function drawSantaSleighVector(targetCtx, posX, posY, timeSec) {
      targetCtx.save();
      targetCtx.translate(posX, posY);

      // Reins linking sleigh front to both reindeer
      targetCtx.strokeStyle = "rgba(235, 198, 120, 0.85)";
      targetCtx.lineWidth = 1.4;
      targetCtx.beginPath();
      targetCtx.moveTo(18, -4);
      targetCtx.quadraticCurveTo(38, -2, 56, -7);
      targetCtx.lineTo(100, -10);
      targetCtx.stroke();

      // Reindeer team facing right
      drawReindeerVector(targetCtx, 50, -3, timeSec * 10, false);
      drawReindeerVector(targetCtx, 92, -6, timeSec * 10 + 1.3, true);

      // Sleigh gold runner
      targetCtx.strokeStyle = "#f2c14e";
      targetCtx.lineWidth = 2.6;
      targetCtx.lineCap = "round";
      targetCtx.beginPath();
      targetCtx.moveTo(-24, 14);
      targetCtx.lineTo(16, 14);
      targetCtx.quadraticCurveTo(26, 14, 28, 5);
      targetCtx.stroke();

      targetCtx.lineWidth = 2;
      targetCtx.beginPath();
      targetCtx.moveTo(-14, 8);
      targetCtx.lineTo(-14, 14);
      targetCtx.moveTo(8, 8);
      targetCtx.lineTo(8, 14);
      targetCtx.stroke();

      // Toy sack behind Santa
      targetCtx.fillStyle = "#8d5b3e";
      targetCtx.beginPath();
      targetCtx.ellipse(-15, -5, 9, 8.5, -0.25, 0, Math.PI * 2);
      targetCtx.fill();

      // Santa torso
      targetCtx.fillStyle = "#c9333e";
      targetCtx.beginPath();
      targetCtx.ellipse(0, -5, 9, 10, -0.1, 0, Math.PI * 2);
      targetCtx.fill();

      // White coat trim and beard
      targetCtx.fillStyle = "#f5f7fa";
      targetCtx.beginPath();
      targetCtx.arc(2, -16, 5.2, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.fillStyle = "#f3cfb3";
      targetCtx.beginPath();
      targetCtx.arc(3.5, -18, 4.1, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.fillStyle = "#ffffff";
      targetCtx.beginPath();
      targetCtx.ellipse(5, -14.5, 4.4, 3.2, 0.15, 0, Math.PI * 2);
      targetCtx.fill();

      // Santa hat
      targetCtx.fillStyle = "#c9333e";
      targetCtx.beginPath();
      targetCtx.moveTo(-2, -20.5);
      targetCtx.lineTo(7.5, -20.5);
      targetCtx.lineTo(-5, -26.5);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.fillStyle = "#ffffff";
      targetCtx.beginPath();
      targetCtx.arc(-5.5, -26.5, 2.2, 0, Math.PI * 2);
      targetCtx.fill();
      drawRoundedBox(targetCtx, -2.5, -22, 10.5, 2.6, 1.3);
      targetCtx.fill();

      // Sleigh body
      targetCtx.fillStyle = "#b82935";
      targetCtx.beginPath();
      targetCtx.moveTo(-24, -2);
      targetCtx.lineTo(-6, -2);
      targetCtx.quadraticCurveTo(4, -2, 8, 2);
      targetCtx.lineTo(20, -4);
      targetCtx.quadraticCurveTo(22, 9, 10, 10);
      targetCtx.lineTo(-18, 10);
      targetCtx.quadraticCurveTo(-26, 9, -24, -2);
      targetCtx.closePath();
      targetCtx.fill();

      // Gold top rail on sleigh
      targetCtx.strokeStyle = "#f2c14e";
      targetCtx.lineWidth = 1.8;
      targetCtx.beginPath();
      targetCtx.moveTo(-24, -2);
      targetCtx.lineTo(-6, -2);
      targetCtx.quadraticCurveTo(4, -2, 8, 2);
      targetCtx.lineTo(20, -4);
      targetCtx.stroke();

      targetCtx.restore();
    }

    function drawGiftBoxVector(targetCtx, gift) {
      const palette = GIFT_PALETTES[gift.paletteIndex % GIFT_PALETTES.length];
      const size = 24;
      const half = size * 0.5;

      targetCtx.save();
      targetCtx.translate(gift.posX, gift.posY);

      targetCtx.fillStyle = palette.box;
      drawRoundedBox(targetCtx, -half, -half + 2, size, size - 2, 4);
      targetCtx.fill();

      // Lid
      targetCtx.fillStyle = palette.box;
      drawRoundedBox(targetCtx, -half - 1.5, -half, size + 3, 6.5, 2.5);
      targetCtx.fill();

      // Ribbons
      targetCtx.fillStyle = palette.ribbon;
      targetCtx.fillRect(-2.5, -half, 5, size);
      targetCtx.fillRect(-half, -1, size, 4);

      // Bow loops
      targetCtx.strokeStyle = palette.ribbon;
      targetCtx.lineWidth = 2.2;
      targetCtx.beginPath();
      targetCtx.ellipse(-4.5, -half - 2.2, 4.5, 2.8, -0.35, 0, Math.PI * 2);
      targetCtx.ellipse(4.5, -half - 2.2, 4.5, 2.8, 0.35, 0, Math.PI * 2);
      targetCtx.stroke();

      targetCtx.restore();
    }

    function handleGiftPointerDown(event) {
      if (event.button !== 0) {
        return;
      }
      if (event.target instanceof Element && event.target.closest("[data-snow-ui='true']")) {
        return;
      }
      const hitIndex = gifts.findIndex((gift) => Math.hypot(event.clientX - gift.posX, event.clientY - gift.posY) < 20);
      if (hitIndex === -1) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const [pickedGift] = gifts.splice(hitIndex, 1);
      spawnSparkBurst(pickedGift.posX, pickedGift.posY, 45);
      playChimeSequence([659, 784, 988, 1319]);
      notes.push({
        posX: pickedGift.posX,
        posY: pickedGift.posY - 22,
        life: 2.2,
        text: pickRandom(GIFT_MESSAGES)
      });
    }

    function drawFestiveFrame(nowMs) {
      const deltaTime = Math.min(0.05, (nowMs - lastFrameMs) / 1000 || 0.016);
      lastFrameMs = nowMs;
      animClock += deltaTime;

      const width = window.innerWidth;
      const height = window.innerHeight;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const targetWidth = Math.round(width * ratio);
      const targetHeight = Math.round(height * ratio);
      if (festiveCanvas.width !== targetWidth || festiveCanvas.height !== targetHeight) {
        festiveCanvas.width = targetWidth;
        festiveCanvas.height = targetHeight;
      }

      festiveCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
      festiveCtx.clearRect(0, 0, width, height);

      if (settings.holidayLights) {
        // String lights along top edge
        const lightSpan = 64;
        festiveCtx.strokeStyle = "#2f6b45";
        festiveCtx.lineWidth = 2;
        for (let posX = 0, idx = 0; posX < width; posX += lightSpan, idx += 1) {
          festiveCtx.beginPath();
          festiveCtx.moveTo(posX, 0);
          festiveCtx.quadraticCurveTo(posX + lightSpan * 0.5, 18, posX + lightSpan, 0);
          festiveCtx.stroke();

          const isLit = prefersCalmMotion || Math.sin(animClock * 3 + idx * 1.7) > -0.3;
          const bulbColor = LIGHT_COLORS[idx % LIGHT_COLORS.length];
          festiveCtx.fillStyle = bulbColor;
          festiveCtx.shadowColor = bulbColor;
          festiveCtx.shadowBlur = isLit ? 12 : 0;
          festiveCtx.globalAlpha = isLit ? 1 : 0.45;
          festiveCtx.beginPath();
          festiveCtx.ellipse(posX + lightSpan * 0.5, 15, 4, 6, 0, 0, Math.PI * 2);
          festiveCtx.fill();
          festiveCtx.globalAlpha = 1;
          festiveCtx.shadowBlur = 0;
        }
      }

      // Periodic Santa flyover
      nextSantaDelay -= deltaTime;
      if (nextSantaDelay <= 0 && settings.secretUnlocked && !prefersCalmMotion && !document.hidden) {
        callSantaSleigh();
        nextSantaDelay = randomRange(60, 120);
      }

      if (santaSleigh) {
        santaSleigh.posX += 170 * deltaTime;
        const currentY = santaSleigh.baseY + Math.sin(animClock * 4) * 6;
        drawSantaSleighVector(festiveCtx, santaSleigh.posX, currentY, animClock);

        if (santaSleigh.posX > santaSleigh.nextDropX && gifts.length < 8) {
          gifts.push({
            posX: santaSleigh.posX,
            posY: currentY + 12,
            velY: 0,
            paletteIndex: Math.floor(Math.random() * GIFT_PALETTES.length)
          });
          santaSleigh.nextDropX += randomRange(0.2, 0.35) * width;
        }
        if (santaSleigh.posX > width + 180) {
          santaSleigh = null;
        }
      }

      // Gifts
      for (let index = 0; index < gifts.length; index += 1) {
        const gift = gifts[index];
        gift.velY += 500 * deltaTime;
        gift.posY += gift.velY * deltaTime;
        gift.posX = Math.min(width - 18, Math.max(18, gift.posX));
        if (gift.posY > height - 26) {
          gift.posY = height - 26;
          gift.velY = gift.velY > 90 ? -gift.velY * 0.35 : 0;
        }
        drawGiftBoxVector(festiveCtx, gift);
      }

      // Fireworks sparks
      for (let index = sparks.length - 1; index >= 0; index -= 1) {
        const spark = sparks[index];
        spark.life -= deltaTime;
        if (spark.life <= 0) {
          sparks.splice(index, 1);
          continue;
        }
        spark.velY += 140 * deltaTime;
        spark.posX += spark.velX * deltaTime;
        spark.posY += spark.velY * deltaTime;
        festiveCtx.globalAlpha = Math.min(1, spark.life);
        festiveCtx.fillStyle = spark.color;
        festiveCtx.fillRect(spark.posX, spark.posY, 3, 3);
      }
      festiveCtx.globalAlpha = 1;

      // Floating notes when gifts open
      festiveCtx.textAlign = "center";
      festiveCtx.textBaseline = "middle";
      festiveCtx.font = "600 14px system-ui, -apple-system, sans-serif";
      festiveCtx.lineWidth = 4;
      festiveCtx.strokeStyle = "#17324d";
      festiveCtx.fillStyle = "#ffffff";
      for (let index = notes.length - 1; index >= 0; index -= 1) {
        const note = notes[index];
        note.life -= deltaTime;
        note.posY -= 18 * deltaTime;
        if (note.life <= 0) {
          notes.splice(index, 1);
          continue;
        }
        festiveCtx.strokeText(note.text, note.posX, note.posY);
        festiveCtx.fillText(note.text, note.posX, note.posY);
      }

      requestAnimationFrame(drawFestiveFrame);
    }

    festiveCanvas = document.createElement("canvas");
    festiveCanvas.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000";
    festiveCtx = festiveCanvas.getContext("2d");
    window.addEventListener("pointerdown", handleGiftPointerDown, true);
    document.documentElement.appendChild(festiveCanvas);
    lastFrameMs = performance.now();
    requestAnimationFrame(drawFestiveFrame);
    return { callSanta: callSantaSleigh, fireworks: launchFireworks };
  }

  const PANEL_CSS = `
    :host { all: initial; }
    .root { --bg: #171c26f2; --raise: #ffffff0f; --text: #eef4fb; --muted: #9fb0c6; --line: #ffffff1a; --accent: #6db7ff;
      position: fixed; top: 68px; right: 16px; font: 13px/1.4 system-ui, sans-serif; color: var(--text); }
    .root.light { --bg: #fffffff5; --raise: #0f172a0d; --text: #142033; --muted: #596b84; --line: #0f172a1a; --accent: #1d6fd6; }
    button { font: inherit; color: inherit; border: 0; background: none; cursor: pointer; transition: transform .15s, background .2s, opacity .2s; }
    button:active { transform: scale(.93); }
    button:disabled { opacity: .35; cursor: default; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .fab { display: grid; place-items: center; margin-left: auto; width: 38px; height: 38px; border-radius: 50%; background: var(--bg); box-shadow: 0 6px 18px #0004; }
    .fab svg { transition: transform .6s cubic-bezier(.34,1.56,.64,1); }
    .fab:hover svg { transform: rotate(60deg); }
    .open .fab svg { transform: rotate(180deg) scale(1.15); }
    .panel { width: 290px; max-height: calc(100vh - 130px); overflow: auto; margin-top: 10px; padding: 14px; border-radius: 18px; background: var(--bg);
      border: 1px solid var(--line); box-shadow: 0 18px 44px #0005; transform-origin: top right; opacity: 0; visibility: hidden;
      transform: translateY(-10px) scale(.9); transition: opacity .2s, transform .35s cubic-bezier(.34,1.4,.64,1), visibility 0s .35s; }
    .open .panel { opacity: 1; visibility: visible; transform: none; transition-delay: 0s; }
    h2 { margin: 0 0 10px; font-size: 16px; user-select: none; }
    .tabs { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); background: var(--raise); border-radius: 10px; padding: 3px; }
    .tabs i { position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 3); border-radius: 8px; background: var(--raise); transition: transform .35s cubic-bezier(.34,1.3,.64,1); }
    .tabs button { position: relative; padding: 5px; }
    .page { display: none; }
    .page.active { display: block; }
    .page.active > *, .secret.shown > * { animation: rise .35s both; }
    .page > :nth-child(2), .secret > :nth-child(2) { animation-delay: .04s; }
    .page > :nth-child(3), .secret > :nth-child(3) { animation-delay: .08s; }
    .page > :nth-child(n+4), .secret > :nth-child(n+4) { animation-delay: .12s; }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--line); cursor: pointer; }
    small { display: block; color: var(--muted); font-size: 11.5px; }
    .switch { appearance: none; flex: none; width: 36px; height: 21px; margin: 0; border-radius: 20px; background: var(--line); position: relative; cursor: pointer; transition: background .25s; }
    .switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 15px; height: 15px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px #0006; transition: transform .3s cubic-bezier(.34,1.7,.64,1); }
    .switch:checked { background: var(--accent); }
    .switch:checked::after { transform: translateX(15px); }
    .slider { padding: 9px 0; }
    .slider div { display: flex; justify-content: space-between; }
    .slider input { width: 100%; accent-color: var(--accent); cursor: pointer; }
    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 12px; }
    .actions button { padding: 7px; border-radius: 9px; background: var(--raise); }
    .actions button:hover:enabled { transform: translateY(-2px); }
    .actions .wide { grid-column: 1 / -1; }
    .status { margin-top: 8px; text-align: right; }
    .secret { display: none; margin-top: 12px; padding: 4px 12px 12px; border-radius: 12px; border: 1px dashed #e8b64c; }
    .secret.shown { display: block; animation: glow 1.4s ease-out; }
    @keyframes glow { from { box-shadow: 0 0 0 0 #e8b64ccc; } to { box-shadow: 0 0 0 14px #e8b64c00; } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
  `;

  const PAGES = [
    {
      title: "Snow",
      items: [
        ["snowfallEnabled", "Falling snow", "Flakes drifting down the page"],
        ["boxSnowVisible", "Snow on the prompt box", "Lets it pile up where you type"],
        ["floorEnabled", "Snow on the floor", "A drift along the bottom"],
        ["flakeAmountPct", "Snowfall", "%", 20, 250, 10],
        ["pileHeightPct", "Drift height", "%", 40, 300, 10],
      ],
    },
    {
      title: "Snowballs",
      hint: "Drag slowly across snow to roll a ball. Drop a small one on a big one to build a snowman. Double-click a snowman to unstack it.",
      items: [
        ["crumbleAtMax", "Crumble when too big", "Oversized balls fall apart"],
        ["autoMelt", "Melt idle balls", "Untouched balls slowly shrink"],
        ["collectRatePct", "Rolling speed", "%", 20, 200, 10],
        ["maxBallDiameter", "Biggest ball", "px", 36, 150, 2],
      ],
    },
    {
      title: "AI",
      items: [
        ["aiAwarenessEnabled", "Tell the AI about my snow", "Adds a hidden note to your message"],
        ["aiSmartTriggerOnly", "Only when I mention snow", "Other messages stay untouched"],
        ["boxInject", "Type the note into the box", "For this site only"],
      ],
    },
  ];

  function makeNode(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className || "";
    node.textContent = text || "";
    return node;
  }

  function makeButton(label, onClick, className) {
    const button = makeNode("button", className, label);
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
  }

  function makeSwitch(key, label, description) {
    const row = makeNode("label", "row");
    const text = makeNode("span", "", label);
    const input = makeNode("input", "switch");
    const isBoxInject = key === "boxInject";
    const read = () => (isBoxInject ? isBoxInjectEnabledForHost() : Boolean(settings[key]));
    text.append(makeNode("small", "", description));
    input.type = "checkbox";
    input.checked = read();
    input.addEventListener("change", () => {
      if (isBoxInject) {
        setBoxInjectEnabledForHost(input.checked);
      } else {
        settings[key] = input.checked;
        saveSettings(settings);
      }
    });
    controlSyncCallbacks.push(() => (input.checked = read()));
    row.append(text, input);
    return row;
  }

  function makeSlider(key, label, unit, min, max, step) {
    const wrapper = makeNode("label", "slider");
    const head = makeNode("div", "", "");
    const value = makeNode("small");
    const input = makeNode("input");
    Object.assign(input, { type: "range", min, max, step });
    const sync = () => {
      input.value = settings[key];
      value.textContent = `${settings[key]}${unit}`;
    };
    input.addEventListener("input", () => {
      settings[key] = Number(input.value);
      saveSettings(settings);
      sync();
    });
    controlSyncCallbacks.push(sync);
    sync();
    head.append(makeNode("span", "", label), value);
    wrapper.append(head, input);
    return wrapper;
  }

  function addFlurry() {
    pushUndoSnapshot();
    const fill = (drift, limit) =>
      drift.forEach((depth, i) => (drift[i] = Math.min(limit, depth + randomRange(6, 12))));
    if (state.boxRect && settings.boxSnowVisible) fill(state.boxDrift, getMaxBoxPileHeight());
    if (settings.floorEnabled) fill(state.floorDrift, getMaxFloorPileHeight());
    logSnowAction("added a fresh snow flurry");
  }

  function clearSnow() {
    pushUndoSnapshot();
    state.boxDrift.fill(0);
    state.floorDrift.fill(0);
    state.balls.length = 0;
    state.snowmen.length = 0;
    logSnowAction("cleared all snow drifts, snowballs, and snowmen");
  }

  function buildControlPanel() {
    const holiday = createHolidayLayer();
    uiContainer = document.createElement("div");
    uiContainer.dataset.snowUi = "true";
    uiContainer.style.cssText = "position:fixed;top:0;right:0;z-index:2147483001";
    const shadow = uiContainer.attachShadow({ mode: "open" });
    const root = makeNode("div", "root");
    const panel = makeNode("section", "panel");
    const fab = makeButton(
      "",
      () => {
        root.classList.toggle("light", !state.isDarkTheme);
        state.panelOpen = root.classList.toggle("open");
        fab.setAttribute("aria-expanded", String(state.panelOpen));
      },
      "fab",
    );
    fab.setAttribute("aria-label", "Snow settings");
    fab.appendChild(makeSvgIcon(["M12 2v20", "M4 7l16 10", "M20 7L4 17", "M9 4l3 3 3-3", "M9 20l3-3 3 3"]));

    const tabs = makeNode("div", "tabs");
    const marker = makeNode("i");
    tabs.append(marker);
    const pages = PAGES.map((page, index) => {
      const view = makeNode("div", index ? "page" : "page active");
      if (page.hint) view.append(makeNode("small", "row", page.hint));
      page.items.forEach((item) => view.append(item.length > 3 ? makeSlider(...item) : makeSwitch(...item)));
      tabs.append(
        makeButton(page.title, () => {
          marker.style.transform = `translateX(${index * 100}%)`;
          pages.forEach((other) => other.classList.toggle("active", other === view));
        }),
      );
      return view;
    });

    const actions = makeNode("div", "actions");
    undoBtn = makeButton("Undo", performUndo);
    redoBtn = makeButton("Redo", performRedo);
    let confirmTimer = 0;
    const reset = makeButton(
      "Reset to defaults",
      () => {
        if (!confirmTimer) {
          reset.textContent = "Click again to reset";
          confirmTimer = window.setTimeout(() => {
            confirmTimer = 0;
            reset.textContent = "Reset to defaults";
          }, 2500);
          return;
        }
        window.clearTimeout(confirmTimer);
        confirmTimer = 0;
        reset.textContent = "Reset to defaults";
        resetAllToDefaults();
      },
      "wide",
    );
    actions.append(
      undoBtn,
      redoBtn,
      makeButton("Add snow", addFlurry),
      makeButton("Clear snow", clearSnow),
      reset,
    );
    aiStatusSpan = makeNode("small", "status", state.lastAiSyncLabel);

    // Nothing in the panel hints at this until it is unlocked.
    const secret = makeNode("div", "secret");
    const secretButtons = makeNode("div", "actions");
    secretButtons.append(
      makeButton("Send Santa", holiday.callSanta),
      makeButton("Fireworks", holiday.fireworks),
    );
    secret.append(
      makeSwitch("holidayLights", "Festive lights", "A string along the top"),
      makeSwitch("holidaySounds", "Holiday sounds", "Chimes for Santa and gifts"),
      secretButtons,
    );
    const showSecret = () => secret.classList.toggle("shown", Boolean(settings.secretUnlocked));
    controlSyncCallbacks.push(showSecret);
    showSecret();

    const unlock = () => {
      settings.secretUnlocked = true;
      saveSettings(settings);
      root.classList.add("open");
      state.panelOpen = true;
      showSecret();
      holiday.fireworks();
    };
    let clicks = [];
    const title = makeNode("h2", "", "Snow settings");
    title.addEventListener("click", () => {
      clicks = [...clicks.filter((time) => Date.now() - time < 2500), Date.now()];
      if (clicks.length >= 5) unlock();
    });
    let typed = "";
    window.addEventListener("keydown", (event) => {
      if (event.key.length !== 1 || isTextInputElement(event.target)) return;
      typed = (typed + event.key.toLowerCase()).slice(-6);
      if (typed === "hohoho") unlock();
    });

    panel.append(title, tabs, ...pages, actions, aiStatusSpan, secret);
    root.append(fab, panel);
    shadow.append(makeNode("style", "", PANEL_CSS), root);
    document.documentElement.appendChild(uiContainer);
    updateUndoButtonStates();
  }

  function initializeOverlay() {
    if (canvas || !document.documentElement) {
      return;
    }

    canvas = document.createElement("canvas");
    applyStyles(canvas, {
      position: "fixed",
      inset: "0",
      width: "100vw",
      height: "100vh",
      pointerEvents: "none",
      zIndex: "2147483000",
      userSelect: "none",
      webkitUserSelect: "none",
      webkitTapHighlightColor: "transparent",
    });
    document.documentElement.appendChild(canvas);
    ctx = canvas.getContext("2d");

    state.floorDrift = new Float32Array(Math.max(2, Math.ceil(window.innerWidth / COLUMN_WIDTH) + 1));
    seedStarterDrift(state.floorDrift, 20 * (settings.pileHeightPct / 100), false);
    resizeCanvas();

    window.addEventListener("resize", resizeCanvas, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { capture: true, passive: false });
    window.addEventListener("pointermove", handlePointerMove, { capture: true, passive: true });
    window.addEventListener("pointerup", releaseAllDrags, { capture: true, passive: true });
    window.addEventListener("pointercancel", releaseAllDrags, { capture: true, passive: true });
    window.addEventListener("blur", releaseAllDrags, { passive: true });
    window.addEventListener("dblclick", handleDoubleClick, { capture: true, passive: false });
    window.addEventListener("contextmenu", handleContextMenu, { capture: true, passive: false });
    window.addEventListener("keydown", handleKeyDown, { capture: true, passive: false });

    buildControlPanel();

    syncPromptBox(performance.now(), true);
    state.lastFrameTime = performance.now();
    state.animationFrameId = requestAnimationFrame(mainLoop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeOverlay, { once: true });
  } else {
    initializeOverlay();
  }

  function installContextHiding() {
    const SCRUB_SKIP = "textarea, input, [contenteditable='true'], script, style, pre, code";
    // ---- Hiding: runs before paint, and handles markers split across elements ----
    function scrubContextBlocks() {
      if (!document.body) return;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let all = "";
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.parentElement && n.parentElement.closest(SCRUB_SKIP)) continue;
        nodes.push({ n, start: all.length, len: n.nodeValue.length });
        all += n.nodeValue;
      }
      const cuts = [];
      for (let a = all.indexOf(CTX_OPEN); a !== -1; a = all.indexOf(CTX_OPEN, a + 1)) {
        let b = all.indexOf(CTX_CLOSE, a);
        const nextOpen = all.indexOf(CTX_OPEN, a + 1);
        if (b === -1 || b - a > 6000 || (nextOpen !== -1 && nextOpen < b)) {
          // Truncated (e.pen. a chat title): cut only to the end of this text node.
          const host = nodes.find((x) => a >= x.start && a < x.start + x.len);
          b = host.start + host.len;
        } else {
          b += CTX_CLOSE.length;
        }
        cuts.push([a, b]);
      }
      if (!cuts.length) return;
      for (const { n, start, len } of nodes) {
        let text = n.nodeValue,
          changed = false;
        for (let i = cuts.length - 1; i >= 0; i -= 1) {
          const from = Math.max(0, cuts[i][0] - start);
          const to = Math.min(len, cuts[i][1] - start);
          if (from < to) {
            text = text.slice(0, from) + text.slice(to);
            changed = true;
          }
        }
        if (!changed) continue;
        n.nodeValue = text.trimEnd();
        const block = n.parentElement && n.parentElement.closest("p, li");
        if (block && !block.textContent.trim() && !block.querySelector("img, svg, canvas")) {
          block.style.display = "none";
        }
      }
    }

    new MutationObserver((list) => {
      const hit = list.some((m) =>
        m.type === "characterData"
          ? (m.target.nodeValue || "").includes("SNOW_CTX")
          : Array.from(m.addedNodes).some((n) => (n.textContent || "").includes("SNOW_CTX")),
      );
      if (hit) scrubContextBlocks();
    }).observe(document, { childList: true, subtree: true, characterData: true });

    // Keep the block out of the site's "Copy" button too.
    try {
      const page = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
      const clip = page.navigator.clipboard;
      const nativeWrite = clip.writeText.bind(clip);
      clip.writeText = (text) => nativeWrite(String(text).replace(CTX_STRIP_REGEX, ""));
    } catch (error) {
      /* clipboard not patchable */
    }
  }

  installContextHiding();
})();
