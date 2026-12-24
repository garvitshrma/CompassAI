/* ===========================================================================
 *  compass-widget.js — the Compass widget. One file, no dependencies, no build.
 * ===========================================================================
 *
 *  THE IDEA: A DEPTH SOUNDER
 *  -------------------------
 *  Closed, it is a sounding disc: concentric depth rings with a live core.
 *  Asking drops a ping — one ripple leaves the core — and the answer surfaces
 *  from below. Question and answer, call and echo.
 *
 *  It is not decoration chosen at random. A sonar reading is the one everyday
 *  object whose whole purpose is "send a question into something you cannot
 *  see, and get back a location" — which is literally what this does: you ask,
 *  and it tells you WHERE on the site the answer lives. On openlake.in it also
 *  happens to rhyme with the name, which is a bonus rather than the reason.
 *
 *  Everything else is kept quiet so the ping is the only thing that moves.
 *
 *  IT WEARS THE HOST SITE'S COLOURS
 *  --------------------------------
 *  Every value below is `var(--token, fallback)`. CSS CUSTOM PROPERTIES
 *  INHERIT THROUGH A SHADOW BOUNDARY — unlike ordinary styles, which cannot
 *  reach in — so a site that defines --background, --surface, --brand-sky and
 *  the rest gets a widget in its own palette with no configuration, and one
 *  that FOLLOWS A LIGHT/DARK TOGGLE automatically, because the site redefines
 *  those variables and the widget simply inherits the new values.
 *
 *  The fallback after each comma is what a site WITHOUT those tokens gets: a
 *  deep slate panel with a cyan accent. Legible anywhere, and `data-accent`
 *  overrides the one colour that carries the brand.
 *
 *  WHY VANILLA JS AND A SHADOW ROOT
 *  --------------------------------
 *  It is a <script> on someone else's page. No bundle, no build step, no React
 *  version to clash with. A shadow root is a separate style scope, so the host
 *  page's resets cannot touch the widget and the widget cannot leak onto them.
 *
 *  USAGE
 *      <script src="compass-widget.js" data-api="https://your-api.example"></script>
 *
 *  ATTRIBUTES
 *      data-compass      dashboard embed ID
 *      data-api          API base URL
 *      data-site         site_id to query  (default location.hostname)
 *      data-name         title in the header
 *      data-accent       the one brand colour
 *      data-suggestions  pipe-separated starter questions
 *      data-side         "left" or "right"  (default "right")
 *
 *  A dashboard widget (data-compass) also reads these from /config, set in
 *  Compass Studio > Appearance: theme (auto | light | dark), launcher
 *  (sonar | chat | label), label, radius (sharp | rounded | round),
 *  placeholder, offset (px from the edge), auto_open (seconds, 0 = never)
 *  and hide_mobile.
 *
 *  The host element carries id="compass-bot" so the page can hide or move the
 *  whole widget with one CSS rule without reaching into the shadow root.
 * ======================================================================== */

(async function () {
  "use strict";

  // document.currentScript is the <script> executing right now — how we read
  // our own data- attributes without needing an id. Valid ONLY during initial
  // synchronous execution; read it in a callback and it is null.
  const me = document.currentScript;
  const d = (k, fb) => (me && me.dataset[k]) || fb;

  const managedId = d("compass", "");
  if (managedId && !/^[0-9a-f-]{36}$/i.test(managedId)) return;
  const API = d("api", managedId ? new URL(me.src).origin : "https://compassai-fm0k.onrender.com");
  const endpoint = managedId ? API + "/embed/" + managedId : API;
  let config = {};
  if (managedId) {
    try {
      const response = await fetch(endpoint + "/config", { credentials: "omit", signal: AbortSignal.timeout?.(6000) });
      if (response.ok) config = await response.json();
    } catch {
      // The launcher can still open with defaults when configuration is unavailable.
    }
  }
  if (!document.body || document.getElementById("compass-bot")) return;
  if (config.hide_mobile && matchMedia("(max-width: 640px)").matches) return;
  // location.hostname is what makes one script tag work on any site: the
  // server normalises it (strips www, port, case) into a site_id.
  const SITE = d("site", location.hostname);
  const NAME = config.name || d("name", "Ask this site");
  const GREETING = config.greeting || "Ask about this site and I'll point you to the right place.";
  const ACCENT = d("accent", "var(--brand-sky, var(--accent-ink, #28a9e2))");
  const LEFT = (config.side || d("side", "right")) === "left";
  const siteStyle = getComputedStyle(document.body);
  const rootStyle = getComputedStyle(document.documentElement);
  const computedBackground = siteStyle.backgroundColor === "rgba(0, 0, 0, 0)"
    ? rootStyle.backgroundColor : siteStyle.backgroundColor;
  const defaultSuggestions = Array.isArray(config.suggestions)
    ? config.suggestions.join("|")
    : managedId ? "" : "How do I join?|What projects are there?|Who do I contact?";
  const SUGGESTIONS = d("suggestions", defaultSuggestions)
    .split("|").map(s => s.trim()).filter(Boolean).slice(0, 4);
  const THEME = config.theme || "auto";
  const LAUNCHER = config.launcher || "sonar";
  const LABEL = config.label || "Ask us";
  const PLACEHOLDER = config.placeholder || "Ask a question";
  const OFFSET = Number.isInteger(config.offset) ? Math.min(64, Math.max(8, config.offset)) : 22;
  const AUTO_OPEN = Number.isInteger(config.auto_open) ? config.auto_open : 0;
  const LINK_URL = /^https?:\/\//i.test(config.link_url || "") ? config.link_url : "";
  const LINK_LABEL = LINK_URL ? (config.link_label || "Learn more") : "";
  // Outer radius for the panel and launcher, inner radius for bubbles,
  // inputs and buttons.
  const RADII = { sharp: [4, 3], rounded: [16, 9], round: [24, 18] };
  const [RADIUS, INNER] = RADII[config.radius] || RADII.rounded;
  // A fixed theme overrides both the host site's tokens and the colours read
  // from the page. "auto" keeps the original behaviour.
  const THEMES = {
    light: "--w-bg:#ffffff;--w-deep:#f4f5f7;--w-page:#ffffff;--w-fg:#14171c;--w-muted:#5d6672;" +
           "--w-line:#dde1e6;--w-grid:transparent;--w-accent-2:var(--w-accent);--w-shadow:0 10px 32px #10182833;",
    dark:  "--w-bg:#15181d;--w-deep:#101317;--w-page:#0b0d10;--w-fg:#f2f4f7;--w-muted:#a1a9b4;" +
           "--w-line:#2b3139;--w-grid:#ffffff0a;--w-accent-2:color-mix(in srgb, var(--w-accent) 70%, #fff);" +
           "--w-shadow:0 10px 32px #0009;",
  };

  // ---- mount -------------------------------------------------------------
  const host = document.createElement("div");
  host.id = "compass-bot";
  // 2147483647 is the max 32-bit signed int — the conventional "above the host
  // page's sticky headers and modals" value. Only the anchored side is set, so
  // a page overriding the position in CSS has nothing to fight.
  host.style.cssText =
    "position:fixed;z-index:2147483647;bottom:" + OFFSET + "px;" +
    (LEFT ? "left:" : "right:") + OFFSET + "px;";
  if (managedId) {
    host.style.setProperty("--compass-font", siteStyle.fontFamily);
    if (computedBackground !== "rgba(0, 0, 0, 0)") {
      host.style.setProperty("--compass-surface", computedBackground);
      host.style.setProperty("--compass-text", siteStyle.color);
    }
    const link = document.querySelector("main a[href], a[href]");
    const detectedAccent = link ? getComputedStyle(link).color : "#6348e5";
    host.style.setProperty("--compass-accent", config.accent || detectedAccent);
  }
  document.body.appendChild(host);
  const root = host.attachShadow({ mode: "open" });

  const CHAT_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5.1A8 8 0 1 1 21 12z"/></svg>`;

  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; }

      /* ---- tokens -----------------------------------------------------
         Read once here, used everywhere below, so the mapping from the host
         site's names to this widget's roles is in ONE place. Re-point these
         and the whole widget re-skins. */
      :host {
        --w-bg:      var(--surface, var(--compass-surface, #0d141a));
        --w-deep:    var(--deep-950, var(--compass-surface, #0c1c2b));
        --w-page:    var(--background, var(--compass-surface, #05080b));
        --w-fg:      var(--foreground, var(--compass-text, #ffffff));
        --w-muted:   var(--muted, var(--compass-text, #ffffffb8));
        --w-line:    var(--border, color-mix(in srgb, var(--w-fg) 25%, transparent));
        --w-grid:    var(--grid-line, #ffffff1a);
        --w-accent:  ${managedId ? "var(--compass-accent)" : ACCENT};
        --w-accent-2: var(--sky-300, var(--compass-accent, #7cc9ee));
        --w-ui:      var(--font-phantom, var(--compass-font, ui-sans-serif, system-ui, sans-serif));
        --w-display: var(--font-zarathustra, var(--font-phantom, Georgia, serif));
        --w-shadow:  var(--shadow-dd, 0 8px 32px #0009);
        --w-r: ${RADIUS}px;
        --w-r2: ${INNER}px;
      }
      ${THEMES[THEME] ? `:host { ${THEMES[THEME]} }` : ""}

      /* ================= CLOSED: the sounding disc ===================== */
      .fab {
        position: relative; display: grid; place-items: center;
        width: 60px; height: 60px; padding: 0;
        border: 1px solid var(--w-line);
        border-radius: 999px;
        background:
          radial-gradient(circle at 50% 50%,
            color-mix(in srgb, var(--w-accent) 18%, transparent) 0%,
            transparent 62%),
          var(--w-deep);
        box-shadow: var(--w-shadow);
        cursor: pointer;
        transition: transform .18s cubic-bezier(.2,.8,.3,1), border-color .18s;
      }
      .fab:hover { transform: translateY(-3px); border-color: var(--w-accent); }
      .fab:focus-visible { outline: 2px solid var(--w-accent); outline-offset: 4px; }
      .fab svg { display: block; width: 34px; height: 34px; }
      .fab.chat { background: var(--w-accent); border-color: transparent; color: var(--w-page); }
      .fab.chat svg { width: 26px; height: 26px; }
      .fab.chat:hover { border-color: transparent; }
      .fab.label {
        display: inline-flex; gap: 9px; width: auto; height: 48px; padding: 0 18px 0 15px;
        border-radius: max(var(--w-r), 14px); background: var(--w-accent); border-color: transparent;
        color: var(--w-page); font: 600 14.5px/1 var(--w-ui); letter-spacing: -.005em;
      }
      .fab.label svg { width: 19px; height: 19px; }
      .fab.label:hover { border-color: transparent; }

      /* The ping. ONE ripple, on hover and while thinking — never idle. A
         widget that pulses forever on someone else's page is a distraction
         they did not ask for. */
      .ring { transform-origin: 50% 50%; opacity: 0; }
      @media (prefers-reduced-motion: no-preference) {
        .fab:hover .ring { animation: ping 1.6s ease-out infinite; }
        .fab:hover .ring:nth-child(2) { animation-delay: .5s; }
      }
      @keyframes ping {
        0%   { transform: scale(.35); opacity: .9; }
        100% { transform: scale(1.25); opacity: 0; }
      }

      /* ================= OPEN: the panel =============================== */
      .panel {
        display: none; width: 352px; max-width: calc(100vw - 32px);
        border: 1px solid var(--w-line);
        border-radius: var(--w-r);
        background: var(--w-bg);
        box-shadow: var(--w-shadow);
        overflow: hidden;
        font-family: var(--w-ui);
        color: var(--w-fg);
      }
      .panel.open { display: block; }
      .managed .body { height: min(290px, 43dvh); overflow-y: auto; overscroll-behavior: contain; }
      .managed .message { display: grid; margin-bottom: 10px; }
      .managed .bubble { padding: 9px 12px; border-radius: var(--w-r2); margin: 0; white-space: pre-wrap;
        overflow-wrap: anywhere; background: color-mix(in srgb, var(--w-fg) 8%, var(--w-bg)); }
      .managed .visitor .bubble { justify-self: end; max-width: 90%;
        background: color-mix(in srgb, var(--w-accent) 16%, var(--w-bg)); }
      .managed .go { justify-self: start; margin-top: 5px; max-width: 100%; overflow-wrap: anywhere; }
      .managed .reset { margin-left: auto; border: 0; background: transparent; color: var(--w-fg);
        font: inherit; font-size: 12px; cursor: pointer; }
      .managed .reset:disabled { opacity: .5; cursor: default; }
      @media (prefers-reduced-motion: no-preference) {
        .panel.open { animation: surface .22s cubic-bezier(.2,.8,.3,1) both; }
      }
      /* It rises, because the answer comes from below. */
      @keyframes surface {
        from { transform: translateY(10px); opacity: 0; }
        to   { transform: translateY(0);    opacity: 1; }
      }

      header {
        display: flex; align-items: center; gap: 10px;
        padding: 13px 14px 12px;
        background: linear-gradient(to bottom,
          color-mix(in srgb, var(--w-accent) 9%, var(--w-deep)), var(--w-deep));
      }
      .core {
        position: relative; width: 9px; height: 9px; border-radius: 999px;
        background: var(--w-accent); flex: none;
        box-shadow: 0 0 10px color-mix(in srgb, var(--w-accent) 70%, transparent);
      }
      /* The core pings while a question is in flight — motion that reports
         state, which is the only kind worth having here. */
      .core::after {
        content: ""; position: absolute; inset: -4px;
        border: 1px solid var(--w-accent); border-radius: 999px; opacity: 0;
      }
      .thinking .core::after { animation: ping 1.1s ease-out infinite; }

      /* The site's own face. An earlier draft set this in --font-zarathustra,
         the serif openlake.in loads — but a look at the live page showed
         phantomSans on every one of its 34 visible text elements and the serif
         on none. A second family the site never shows is not "matching the
         site", it is a guest rearranging the furniture. */
      .title {
        font-family: var(--w-ui); font-size: 15.5px; font-weight: 600;
        letter-spacing: -.01em; flex: 1;
      }
      .shut {
        background: none; border: 0; cursor: pointer; padding: 2px 4px;
        color: var(--w-muted); font-size: 18px; line-height: 1;
        border-radius: 6px;
      }
      .shut:hover { color: var(--w-fg); background: var(--w-line); }
      .shut:focus-visible { outline: 2px solid var(--w-accent); outline-offset: 1px; }

      /* The waterline: the surface you are asking through. */
      .line {
        height: 1px;
        background: linear-gradient(to right,
          transparent, var(--w-accent), var(--w-accent-2), transparent);
        opacity: .65;
      }

      /* ---- the body ---------------------------------------------------
         A faint grid, the way a depth chart is ruled. Low enough that it
         reads as texture and never competes with the text on top of it. */
      .body {
        position: relative;
        padding: 15px 15px 6px;
        min-height: 92px;
        font-size: 14.5px; line-height: 1.6;
        background-image:
          linear-gradient(var(--w-grid) 1px, transparent 1px),
          linear-gradient(90deg, var(--w-grid) 1px, transparent 1px);
        background-size: 26px 26px;
        background-position: -1px -1px;
      }
      .body > * { position: relative; }
      @media (prefers-reduced-motion: no-preference) {
        .answer { animation: surface .26s cubic-bezier(.2,.8,.3,1) both; }
      }

      .muted { color: var(--w-muted); }
      /* WHICH TOPIC MATCHED. It was a tracked-out uppercase label above the
         answer, which is the single most generic treatment available and also
         shouts louder than the answer it introduces. It is now a contact
         marker: a lit dot and the heading as written. Same information, and it
         belongs to the sounding idea rather than to every landing page ever. */
      .heading {
        display: flex; align-items: center; gap: 8px;
        font-size: 13px; color: var(--w-accent-2);
        margin-bottom: 7px;
      }
      .heading::before {
        content: ""; flex: none;
        width: 5px; height: 5px; border-radius: 999px;
        background: var(--w-accent);
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--w-accent) 20%, transparent);
      }
      .text a {
        color: var(--w-accent-2); font-weight: 600;
        text-underline-offset: 3px;
      }
      .go {
        display: inline-block; margin-top: 10px;
        padding: 7px 12px; border-radius: var(--w-r2);
        border: 1px solid color-mix(in srgb, var(--w-accent) 55%, transparent);
        color: var(--w-accent-2); font-size: 13.5px; font-weight: 600;
        text-decoration: none;
      }
      .go:hover { background: color-mix(in srgb, var(--w-accent) 14%, transparent); }
      .greet-link { margin-bottom: 4px; }

      /* ---- starter questions -----------------------------------------
         An empty chat box asks the visitor to guess what it knows. Three real
         questions answer that, and they are the ones most people want anyway —
         so this is navigation, not decoration. They vanish once used. */
      .chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 2px 15px 12px; }
      .chip {
        font-family: var(--w-ui); font-size: 12.5px;
        padding: 6px 11px; border-radius: 999px; cursor: pointer;
        color: var(--w-muted); background: transparent;
        border: 1px solid var(--w-line);
        transition: color .15s, border-color .15s;
      }
      .chip:hover { color: var(--w-fg); border-color: var(--w-accent); }
      .chip:focus-visible { outline: 2px solid var(--w-accent); outline-offset: 1px; }

      /* ---- the ask row ------------------------------------------------ */
      form {
        display: flex; gap: 8px; align-items: center;
        padding: 11px 12px 12px;
        border-top: 1px solid var(--w-line);
        background: var(--w-deep);
      }
      input {
        flex: 1; min-width: 0;
        font-family: var(--w-ui); font-size: 14px;
        padding: 9px 12px; border-radius: var(--w-r2);
        color: var(--w-fg);
        background: var(--w-page);
        border: 1px solid var(--w-line);
      }
      input::placeholder { color: var(--w-muted); opacity: .75; }
      input:focus { outline: none; border-color: var(--w-accent); }

      .send {
        display: grid; place-items: center; flex: none;
        width: 38px; height: 38px; padding: 0;
        border: 0; border-radius: var(--w-r2); cursor: pointer;
        background: var(--w-accent);
        color: var(--w-page);
        transition: transform .14s, opacity .14s;
      }
      .send:hover { transform: translateY(-1px); }
      .send:disabled { opacity: .45; cursor: default; transform: none; }
      .send:focus-visible { outline: 2px solid var(--w-accent-2); outline-offset: 2px; }
      .send svg { width: 17px; height: 17px; }

      ::selection { background: var(--w-accent); color: var(--w-page); }

      @media (prefers-reduced-motion: reduce) {
        .fab, .send, .chip { transition: none; }
      }
    </style>

    <div class="panel ${managedId ? "managed" : ""}" part="panel">
      <header>
        <span class="core" aria-hidden="true"></span>
        <span class="title">${escapeHtml(NAME)}</span>
        ${managedId ? '<button type="button" class="reset">New chat</button>' : ""}
        <button class="shut" type="button" aria-label="Close">&times;</button>
      </header>
      <div class="line" aria-hidden="true"></div>
      <div class="body" ${managedId ? 'role="log" aria-live="polite" aria-label="Conversation"' : ""}>
        <div class="answer muted">${escapeHtml(GREETING)}${LINK_URL
          ? `<br><a class="go greet-link" href="${escapeHtml(LINK_URL)}" target="_blank" rel="noopener noreferrer">${escapeHtml(LINK_LABEL)}&nbsp;&#8599;</a>`
          : ""}</div>
      </div>
      <div class="chips" ${SUGGESTIONS.length ? "" : 'style="display:none"'}>
        ${SUGGESTIONS.map(s => `<button class="chip" type="button">${escapeHtml(s)}</button>`).join("")}
      </div>
      <form>
        <input type="text" placeholder="${escapeHtml(PLACEHOLDER)}" autocomplete="off" maxlength="500" aria-label="Your question" />
        <button class="send" type="submit" aria-label="Send">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"
               stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12h13M12 5l7 7-7 7"/>
          </svg>
        </button>
      </form>
    </div>

    ${LAUNCHER === "chat" ? `
    <button class="fab chat" type="button" aria-label="${escapeHtml(NAME)}">${CHAT_ICON}</button>`
    : LAUNCHER === "label" ? `
    <button class="fab label" type="button" aria-label="${escapeHtml(NAME)}">${CHAT_ICON}<span>${escapeHtml(LABEL)}</span></button>`
    : `
    <button class="fab" type="button" aria-label="${escapeHtml(NAME)}">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <!-- depth rings: the chart you read a sounding off -->
        <circle cx="20" cy="20" r="15" fill="none" stroke="var(--w-line)" stroke-width="1"/>
        <circle cx="20" cy="20" r="10" fill="none" stroke="var(--w-line)" stroke-width="1"/>
        <!-- the ping, on hover only -->
        <circle class="ring" cx="20" cy="20" r="12" fill="none"
                stroke="var(--w-accent)" stroke-width="1.5"/>
        <circle class="ring" cx="20" cy="20" r="12" fill="none"
                stroke="var(--w-accent)" stroke-width="1.5"/>
        <!-- the return: one contact, off-centre, the way a real reading sits -->
        <circle cx="26" cy="15" r="2.8" fill="var(--w-accent-2)"/>
        <circle cx="20" cy="20" r="3.6" fill="var(--w-accent)"/>
      </svg>
    </button>`}
  `;

  const fab = root.querySelector(".fab");
  const panel = root.querySelector(".panel");
  const body = root.querySelector(".body");
  const answer = root.querySelector(".answer");
  const chips = root.querySelector(".chips");
  const form = root.querySelector("form");
  const input = root.querySelector("input");
  const sendBtn = root.querySelector(".send");

  const openedKey = "compass_opened:" + endpoint;
  function open(on, focus = true) {
    panel.classList.toggle("open", on);
    fab.style.display = on ? "none" : "";
    if (on) {
      if (focus) input.focus();
      if (managedId) scrollConversation();
      try { sessionStorage.setItem(openedKey, "1"); } catch { /* Optional state. */ }
    }
  }
  // Auto-open once per visit, and never steal keyboard focus from the page.
  let openedBefore = false;
  try { openedBefore = Boolean(sessionStorage.getItem(openedKey)); } catch { /* Optional state. */ }
  if (AUTO_OPEN > 0 && !openedBefore) {
    setTimeout(() => { if (!panel.classList.contains("open")) open(true, false); }, AUTO_OPEN * 1000);
  }
  fab.addEventListener("click", () => open(true));
  root.querySelector(".shut").addEventListener("click", () => { open(false); fab.focus(); });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && panel.classList.contains("open")) { open(false); fab.focus(); }
  });

  chips.addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    input.value = b.textContent;
    ask(b.textContent);
  });

  // escapeHtml IS NOT OPTIONAL. The explanation comes from an LLM reading text
  // from a web page, and it goes into innerHTML. Without escaping, a stray
  // "<img onerror=...>" in the indexed content would execute as script on the
  // host's page. Always escape anything you did not author into innerHTML.
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function say(html, muted) {
    answer.className = "answer" + (muted ? " muted" : "");
    answer.innerHTML = html;
  }

  // ======================================================================
  //  highlight() — THE PAYOFF FUNCTION. Unchanged in behaviour; only the
  //  outline colour now follows the accent instead of being hardcoded.
  // ======================================================================
  function highlight(selector) {
    let el;
    try {
      el = document.querySelector(selector);
    } catch (e) {
      // querySelector THROWS a SyntaxError on a malformed selector — it does
      // not return null. An empty string, or an id starting with a digit, will
      // throw. Without this catch one odd chunk takes down the whole widget.
      return false;
    }
    // A valid selector matching nothing is the EXPECTED outcome when the site
    // was redesigned after indexing, which is why the caller checks the return
    // value and shows a softer message instead of pretending it scrolled.
    if (!el) return false;

    // block:"center" rather than the default "start", which would tuck the
    // target under a sticky header where nobody would notice it.
    el.scrollIntoView({ behavior: "smooth", block: "center" });

    // LEAVE NO TRACE: save every property before touching it and put it all
    // back, or we permanently strip an outline the site's own design needed.
    const prevOutline = el.style.outline;
    const prevOffset = el.style.outlineOffset;
    const prevTransition = el.style.transition;

    // Transition set FIRST so the colour change animates rather than snapping.
    el.style.transition = "outline-color .3s";
    // outline, not border: a border occupies space in the box model and would
    // shift the page as it appears.
    el.style.outline = "3px solid " + getComputedStyle(host).getPropertyValue("--w-accent").trim();
    el.style.outlineOffset = "4px";
    setTimeout(() => { el.style.outline = "3px solid transparent"; }, 1800);
    setTimeout(() => {
      el.style.outline = prevOutline;
      el.style.outlineOffset = prevOffset;
      el.style.transition = prevTransition;
    }, 2200);
    return true;
  }

  const storageKey = "compass_chat:" + endpoint;
  const targetKey = managedId ? storageKey + ":target" : "compass_target";
  let turns = [];
  if (managedId) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
      if (Array.isArray(saved)) turns = saved.slice(-30);
    } catch { /* The chat also works with storage disabled. */ }
  }

  function scrollConversation() {
    body.scrollTop = body.scrollHeight;
  }

  function addTurn(turn) {
    const row = document.createElement("div");
    row.className = "message" + (turn.role === "user" ? " visitor" : "");
    const bubble = document.createElement("p");
    bubble.className = "bubble";
    bubble.textContent = turn.text;
    row.append(bubble);
    if (typeof turn.url === "string" && /^https?:\/\//i.test(turn.url)) {
      const link = document.createElement("a");
      link.className = "go";
      link.href = turn.url;
      link.textContent = turn.heading || "Open source page";
      link.addEventListener("click", (event) => {
        if (!turn.selector) return;
        const destination = new URL(link.href);
        const here = new URL(location.href);
        if (destination.origin === here.origin &&
            destination.pathname.replace(/\/$/, "") === here.pathname.replace(/\/$/, "") &&
            destination.search === here.search && highlight(turn.selector)) {
          event.preventDefault();
          open(false);
          fab.focus({ preventScroll: true });
        } else if (destination.origin === here.origin) {
          try { sessionStorage.setItem(targetKey, turn.selector); } catch { /* Navigation can proceed. */ }
        }
      });
      row.append(link);
    }
    body.append(row);
    scrollConversation();
    return row;
  }

  function remember(turn) {
    turns.push(turn);
    turns = turns.slice(-30);
    try { sessionStorage.setItem(storageKey, JSON.stringify(turns)); } catch { /* Optional state. */ }
    return addTurn(turn);
  }

  if (managedId) {
    for (const turn of turns) addTurn(turn);
    if (turns.length) chips.style.display = "none";
    root.querySelector(".reset").addEventListener("click", () => {
      turns = [];
      try { sessionStorage.removeItem(storageKey); } catch { /* Optional state. */ }
      body.replaceChildren(answer);
      chips.style.display = SUGGESTIONS.length ? "" : "none";
      input.value = "";
      input.focus();
    });
  }

  async function managedAsk(question) {
    const history = turns.filter((turn) => turn.role === "user").slice(-6).map((turn) => turn.text);
    const reset = root.querySelector(".reset");
    sendBtn.disabled = true;
    reset.disabled = true;
    chips.style.display = "none";
    panel.classList.add("thinking");
    input.value = "";
    remember({ role: "user", text: question });
    const pending = addTurn({ role: "assistant", text: "Looking that up…" });
    try {
      const response = await fetch(endpoint + "/query", {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: question, history }),
        signal: AbortSignal.timeout?.(25000),
      });
      const data = await response.json();
      if (!response.ok) {
        const failure = new Error(data.error);
        failure.fromServer = Boolean(data.error);
        throw failure;
      }
      pending.remove();
      remember({ role: "assistant", text: data.found ? data.explanation : data.reason,
        url: data.url, heading: data.heading, selector: data.selector });
    } catch (failure) {
      pending.querySelector(".bubble").textContent = failure.fromServer
        ? failure.message : "Compass couldn’t connect. Please try again.";
      if (!input.value) input.value = question;
    } finally {
      panel.classList.remove("thinking");
      sendBtn.disabled = false;
      reset.disabled = false;
      if (panel.classList.contains("open")) input.focus();
    }
  }

  async function ask(q) {
    if (managedId) {
      if (!sendBtn.disabled) await managedAsk(q);
      return;
    }
    if (sendBtn.disabled) return;
    chips.style.display = "none";          // they have served their purpose
    panel.classList.add("thinking");        // the core starts pinging
    say("Sounding…", true);
    sendBtn.disabled = true;
    try {
      const res = await fetch(endpoint + "/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, site_id: SITE }),
      });
      const data = await res.json();

      if (!data.found) {
        say(escapeHtml(data.reason || data.error || "I don't have anything on that."), true);
        return;
      }

      const head = `<div class="heading">${escapeHtml(data.heading)}</div>`;
      const text = `<div class="text">${escapeHtml(data.explanation)}</div>`;

      // Normalise both sides before comparing: strip a trailing slash and drop
      // any fragment, so "/about/" and "/about#team" both equal "/about".
      // Without this a same-page answer reads as a different page and the
      // visitor gets a pointless link to where they already are.
      const samePage = !data.url ||
        data.url.replace(/\/$/, "") === location.href.split("#")[0].replace(/\/$/, "");

      if (samePage) {
        // ANSWER-ONLY CHUNKS: a fact typed by a human has no selector, because
        // it was never on a page. There is nothing to scroll to and nothing
        // wrong, so say nothing about locating anything. Without this branch
        // querySelector(null) coerces to the string "null", matches nothing,
        // and a correct answer ends up apologising.
        if (!data.selector) { say(head + text, false); return; }

        const ok = highlight(data.selector);
        say(head + text + (ok
          ? `<div class="muted" style="margin-top:8px">Taking you there</div>`
          : `<div class="muted" style="margin-top:8px">Couldn't find it on this page</div>`), false);
      } else {
        // CROSS-PAGE: clicking through destroys this script and runs it fresh
        // on the new page with no memory. sessionStorage survives navigation
        // within the tab; the block at the bottom of this file picks it up.
        // Scoped to the tab, not localStorage, so a stale target cannot make a
        // random future visit scroll somewhere unexpected days later.
        if (data.selector) sessionStorage.setItem("compass_target", data.selector);
        say(head + text +
          `<a class="go" href="${escapeHtml(data.url)}">Take me there</a>`, false);
      }
    } catch (e) {
      // Network failure, CORS rejection, invalid JSON, or the server asleep.
      // Says what happened and what to do, in the interface's voice.
      say("Can't reach the assistant right now. Try again in a moment.", true);
    } finally {
      // `finally` runs on every path including the early returns, so the
      // button is never left permanently disabled.
      panel.classList.remove("thinking");
      sendBtn.disabled = false;
      input.select();
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();                     // never reload the host page
    const q = input.value.trim();
    if (q) ask(q);
  });

  // ---- the second half of the cross-page handoff -------------------------
  let pending;
  try {
    pending = sessionStorage.getItem(targetKey);
    if (pending) sessionStorage.removeItem(targetKey);
  } catch { /* Navigation also works without storage. */ }
  if (pending && pending !== "null") {
    // After load, so the target element exists and images have settled enough
    // for scrollIntoView to land in the right place.
    if (document.readyState === "complete") setTimeout(() => highlight(pending), 450);
    else addEventListener("load", () => setTimeout(() => highlight(pending), 450), { once: true });
  }
})();
