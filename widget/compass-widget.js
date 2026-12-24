/* ===========================================================================
 *  compass-widget.js — the Compass messenger. One file, no dependencies.
 * ===========================================================================
 *
 *  USAGE
 *      <script src="https://<compass-host>/compass-widget.js" data-compass="<widget id>" defer></script>
 *
 *  A closed launcher sits in the corner. Opened, it becomes a messenger with
 *  three views: Home (greeting, "Ask a question", popular questions, an
 *  optional link), Chat (the conversation) and Messages (the conversation in
 *  a list, so a visitor can get back to it).
 *
 *  Answers can carry a page and a CSS selector. "Take me there" scrolls to
 *  and highlights the exact section, even on another page of the site.
 *
 *  Settings come from /embed/<id>/config (Compass Studio > Appearance).
 *  The page can also mount it by hand, which the dashboard preview does:
 *      window.CompassWidget.mount(container, { api, id, config, startOpen })
 *
 *  LEGACY ATTRIBUTES (script tags without data-compass)
 *      data-api, data-site, data-name, data-accent, data-suggestions, data-side
 * ======================================================================== */

(function () {
  "use strict";

  const script = document.currentScript;
  const REPO = "https://github.com/garvitshrma/compassai";
  const RADII = { sharp: [6, 4, 3], rounded: [20, 14, 10], round: [28, 20, 18] };

  const ICON = {
    glyph: '<svg viewBox="0 0 128 128" aria-hidden="true"><g transform="rotate(45 60 68)"><path d="M60 26 L77 68 L43 68 Z" fill="currentColor"/><path d="M43 68 L77 68 L60 110 Z" fill="currentColor" fill-opacity=".45"/></g><path d="M86 24 H104 V42" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5.1A8 8 0 1 1 21 12z"/><path d="M8.5 12.5c1.9 1.8 5.1 1.8 7 0"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>',
    go: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 4.5 20 12 5 19.5l2.3-7.5z"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
    sonar: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" stroke-opacity=".35"/><circle cx="20" cy="20" r="10" fill="none" stroke="currentColor" stroke-opacity=".35"/><circle class="ring" cx="20" cy="20" r="12" fill="none" stroke="var(--w-accent)" stroke-width="1.5"/><circle cx="26" cy="15" r="2.8" fill="var(--w-accent)" opacity=".7"/><circle cx="20" cy="20" r="3.6" fill="var(--w-accent)"/></svg>',
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* Resolve any CSS colour to [r, g, b]. */
  function rgb(color) {
    const probe = document.createElement("span");
    probe.style.color = color;
    probe.style.display = "none";
    document.body.appendChild(probe);
    const match = getComputedStyle(probe).color.match(/[\d.]+/g) || [0, 0, 0];
    probe.remove();
    return match.slice(0, 3).map(Number);
  }
  function luminance([r, g, b]) {
    const channel = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  }

  function ago(time) {
    if (!time) return "Just now";
    const seconds = Math.max(0, (Date.now() - time) / 1000);
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  }

  // ==========================================================================
  //  highlight() — scroll to a section of the host page and flash an outline,
  //  leaving every style exactly as it was.
  // ==========================================================================
  function highlight(selector, color) {
    let el;
    try { el = document.querySelector(selector); } catch { return false; }
    if (!el) return false;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const previous = [el.style.outline, el.style.outlineOffset, el.style.transition];
    el.style.transition = "outline-color .3s";
    el.style.outline = `3px solid ${color}`;
    el.style.outlineOffset = "4px";
    setTimeout(() => { el.style.outline = "3px solid transparent"; }, 1800);
    setTimeout(() => { [el.style.outline, el.style.outlineOffset, el.style.transition] = previous; }, 2200);
    return true;
  }

  function styles({ RADIUS, palette, contained }) {
    const [R, R2, R3] = RADIUS;
    return `
    :host { all: initial; }
    * { box-sizing: border-box; }
    button { font: inherit; color: inherit; }
    .root {
      ${palette}
      --w-r: ${R}px; --w-r2: ${R2}px; --w-r3: ${R3}px;
      position: relative; font-family: var(--w-font); color: var(--w-fg);
      font-size: 14.5px; line-height: 1.5; -webkit-font-smoothing: antialiased;
    }

    /* ---- launcher ------------------------------------------------------ */
    .launcher {
      position: relative; display: grid; place-items: center; height: 58px; min-width: 58px; padding: 0;
      border: 0; border-radius: 999px; cursor: pointer; color: var(--w-on-accent); background: var(--w-accent);
      box-shadow: 0 10px 28px -6px rgb(0 0 0 / .35), 0 2px 6px rgb(0 0 0 / .12);
      transition: transform .25s cubic-bezier(.3,1.5,.5,1), min-width .3s ease, padding .3s ease;
      margin-left: auto;
    }
    .side-left .launcher { margin-left: 0; margin-right: auto; }
    .launcher:hover { transform: scale(1.06); }
    .launcher:active { transform: scale(.95); }
    .launcher:focus-visible { outline: 3px solid var(--w-accent); outline-offset: 3px; }
    .launcher > span { grid-area: 1 / 1; display: inline-flex; align-items: center; gap: 9px; transition: opacity .2s ease, transform .3s cubic-bezier(.3,1.4,.5,1); }
    .launcher svg { width: 28px; height: 28px; }
    .launcher .l-open { opacity: 0; transform: rotate(-90deg) scale(.6); }
    .launcher .l-open svg { width: 26px; height: 26px; }
    .launcher.sonar { background: var(--w-launcher-dark); color: #e9edf2; }
    .launcher.sonar svg { width: 36px; height: 36px; }
    .launcher.label { padding: 0 22px 0 18px; border-radius: max(var(--w-r2), 16px); font-weight: 650; font-size: 15px; }
    .launcher.label svg { width: 21px; height: 21px; }
    .open .launcher { min-width: 58px; padding: 0; border-radius: 999px; }
    .open .launcher.sonar { background: var(--w-accent); color: var(--w-on-accent); }
    .open .launcher .l-closed { opacity: 0; transform: rotate(90deg) scale(.6); }
    .open .launcher .l-open { opacity: 1; transform: none; }
    .open .launcher .l-closed span { display: none; }
    .ring { transform-origin: 50% 50%; opacity: 0; }
    @media (prefers-reduced-motion: no-preference) {
      .launcher.sonar:hover .ring { animation: ping 1.6s ease-out infinite; }
    }
    @keyframes ping { 0% { transform: scale(.35); opacity: .9; } 100% { transform: scale(1.25); opacity: 0; } }
    .badge-dot { position: absolute; top: 2px; right: 2px; width: 13px; height: 13px; border-radius: 50%; background: #f0483e; border: 2px solid var(--w-bg); display: none; }
    .unread .badge-dot { display: block; }
    .open .badge-dot { display: none; }

    /* ---- panel --------------------------------------------------------- */
    .panel {
      position: absolute; bottom: calc(100% + 16px); right: 0; width: 392px; max-width: var(--w-max-w, calc(100vw - 28px));
      height: min(680px, var(--w-max-h, calc(100vh - 120px))); display: flex; flex-direction: column;
      background: var(--w-bg); border-radius: var(--w-r); overflow: hidden;
      box-shadow: 0 24px 64px -12px rgb(0 0 0 / .32), 0 0 0 1px var(--w-edge);
      transform-origin: bottom right; opacity: 0; transform: translateY(14px) scale(.96); pointer-events: none; visibility: hidden;
      transition: opacity .2s ease, transform .3s cubic-bezier(.2,.9,.3,1.1), visibility 0s linear .3s;
    }
    .side-left .panel { right: auto; left: 0; transform-origin: bottom left; }
    .open .panel { opacity: 1; transform: none; pointer-events: auto; visibility: visible; transition-delay: 0s; }
    .views { position: relative; flex: 1; min-height: 0; }
    .view { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--w-bg);
      transition: transform .32s cubic-bezier(.2,.8,.2,1), opacity .25s ease; }
    .view[aria-hidden="true"] { pointer-events: none; opacity: 0; }
    .view.home[aria-hidden="true"], .view.inbox[aria-hidden="true"] { transform: translateX(-8%); }
    .view.chat[aria-hidden="true"] { transform: translateX(14%); }

    .icon-btn { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border: 0; border-radius: 10px; background: transparent; color: var(--w-fg); cursor: pointer; }
    .icon-btn:hover { background: var(--w-hover); }
    .icon-btn svg { width: 22px; height: 22px; }
    .icon-btn:focus-visible, .card:focus-visible, .row:focus-visible, .tab:focus-visible { outline: 2px solid var(--w-accent); outline-offset: 2px; }

    /* home */
    .home { overflow-y: auto; overscroll-behavior: contain; background: var(--w-bg); }
    .hero { position: relative; padding: 26px 26px 76px; background: var(--w-hero); }
    .hero::after { content: ""; position: absolute; inset: auto 0 0; height: 70px; background: linear-gradient(transparent, var(--w-bg)); }
    .brandrow { display: flex; align-items: center; gap: 11px; margin-bottom: 44px; }
    .avatar { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border-radius: var(--w-r3); background: var(--w-accent); color: var(--w-on-accent); }
    .avatar svg { width: 23px; height: 23px; }
    .avatar.sm { width: 34px; height: 34px; }
    .avatar.sm svg { width: 20px; height: 20px; }
    .brandname { flex: 1; font-weight: 700; font-size: 17px; letter-spacing: -.01em; }
    .greet { position: relative; z-index: 1; font-size: 30px; line-height: 1.15; font-weight: 750; letter-spacing: -.025em; margin: 0; }
    .greet span { display: block; color: var(--w-muted-strong); }
    .wave { display: inline-block; transform-origin: 70% 80%; }
    @media (prefers-reduced-motion: no-preference) {
      .open .wave { animation: wave 1.6s ease-in-out .4s 2; }
    }
    @keyframes wave { 0%, 60%, 100% { transform: rotate(0); } 10%, 30% { transform: rotate(16deg); } 20%, 40% { transform: rotate(-8deg); } }
    .cards { position: relative; z-index: 1; display: grid; gap: 12px; padding: 0 16px 18px; margin-top: -48px; }
    .card { display: flex; align-items: center; gap: 12px; width: 100%; padding: 16px 18px; text-align: left; border: 0;
      border-radius: var(--w-r2); background: var(--w-card); box-shadow: 0 1px 2px rgb(0 0 0 / .06), 0 6px 22px -8px rgb(0 0 0 / .16), 0 0 0 1px var(--w-edge);
      cursor: pointer; color: var(--w-fg); text-decoration: none; transition: transform .2s ease, box-shadow .2s ease; }
    .card:hover { transform: translateY(-2px); box-shadow: 0 2px 4px rgb(0 0 0 / .06), 0 14px 30px -10px rgb(0 0 0 / .22), 0 0 0 1px var(--w-edge); }
    .card .grow { flex: 1; min-width: 0; }
    .card strong { display: block; font-weight: 650; font-size: 15px; }
    .card small { display: block; color: var(--w-muted); font-size: 13.5px; margin-top: 1px; }
    .card > svg { width: 20px; height: 20px; flex: none; color: var(--w-fg); }
    .card .go { width: 22px; height: 22px; color: var(--w-accent-ink); transition: transform .2s ease; }
    .card:hover .go { transform: translateX(3px); }
    .list { padding: 6px 0; display: block; cursor: default; }
    .list:hover { transform: none; }
    .list-title { display: block; padding: 10px 18px 4px; font-weight: 650; font-size: 15px; }
    .row { display: flex; align-items: center; gap: 10px; width: 100%; padding: 11px 18px; border: 0; background: none; text-align: left; cursor: pointer; color: var(--w-fg); font-size: 14px; }
    .row:hover { background: var(--w-hover); }
    .row .grow { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .row svg { width: 18px; height: 18px; flex: none; color: var(--w-muted); }
    .powered { display: flex; justify-content: center; align-items: center; gap: 6px; margin: auto 0 0; padding: 14px 0 18px; font-size: 12px; color: var(--w-muted); text-decoration: none; }
    .powered svg { width: 13px; height: 13px; }
    .powered:hover { color: var(--w-fg); }

    /* chat */
    .bar { display: flex; align-items: center; gap: 6px; padding: 12px 10px 12px 8px; border-bottom: 1px solid var(--w-line); }
    .bar .who { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; }
    .bar .who b { display: block; font-size: 15.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar .who small { display: block; font-size: 13px; color: var(--w-muted); }
    .bar.center { justify-content: center; position: relative; padding: 16px 10px; }
    .bar.center b { font-size: 16.5px; font-weight: 700; }
    .bar.center .icon-btn { position: absolute; right: 10px; }
    .menu { position: absolute; top: 58px; right: 52px; z-index: 5; min-width: 180px; padding: 6px; border-radius: 12px; background: var(--w-card);
      box-shadow: 0 14px 40px -10px rgb(0 0 0 / .3), 0 0 0 1px var(--w-edge); display: none; }
    .menu.show { display: block; animation: rise .18s ease; }
    .menu button { display: block; width: 100%; padding: 9px 12px; border: 0; border-radius: 8px; background: none; text-align: left; cursor: pointer; font-size: 14px; }
    .menu button:hover { background: var(--w-hover); }
    .log { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 18px 16px 8px; display: flex; flex-direction: column; gap: 4px; scroll-behavior: smooth; }
    .msg { display: flex; flex-direction: column; align-items: flex-start; max-width: 86%; }
    .msg.me { align-self: flex-end; align-items: flex-end; }
    .msg + .msg.me, .msg.me + .msg:not(.me) { margin-top: 10px; }
    .bubble { padding: 11px 15px; border-radius: var(--w-r2); background: var(--w-soft); white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14.5px; line-height: 1.5; }
    .me .bubble { background: var(--w-accent); color: var(--w-on-accent); }
    .msg.fresh { animation: rise .32s cubic-bezier(.2,.8,.2,1); }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
    .meta { margin: 6px 4px 10px; font-size: 12.5px; color: var(--w-muted); }
    .team .bubble { box-shadow: inset 0 0 0 1.5px var(--w-accent); }
    .bubble .re { display: block; margin-bottom: 6px; padding-left: 9px; border-left: 2px solid var(--w-accent); font-size: 12.5px; color: var(--w-muted); white-space: normal; }
    .take { display: inline-flex; align-items: center; gap: 8px; margin-top: 6px; max-width: 100%; padding: 10px 14px; border-radius: var(--w-r2);
      background: var(--w-card); color: var(--w-fg); text-decoration: none; font-weight: 600; font-size: 13.5px;
      box-shadow: 0 0 0 1px var(--w-line-strong); transition: box-shadow .15s ease, transform .15s ease; }
    .take:hover { box-shadow: 0 0 0 1.5px var(--w-accent); transform: translateY(-1px); }
    .take svg { width: 16px; height: 16px; flex: none; color: var(--w-accent-ink); }
    .take span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .typing { display: inline-flex; gap: 4px; padding: 14px 16px; }
    .typing i { width: 7px; height: 7px; border-radius: 50%; background: var(--w-muted); animation: dots 1.2s infinite ease-in-out; }
    .typing i:nth-child(2) { animation-delay: .15s; }
    .typing i:nth-child(3) { animation-delay: .3s; }
    @keyframes dots { 0%, 60%, 100% { transform: translateY(0); opacity: .45; } 30% { transform: translateY(-5px); opacity: 1; } }
    .chips { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 7px; padding: 4px 16px 10px; }
    .chip { padding: 8px 13px; border-radius: 999px; border: 1px solid var(--w-accent-line); background: var(--w-bg); color: var(--w-accent-ink); font-size: 13.5px; font-weight: 550; cursor: pointer; transition: background .15s ease; }
    .chip:hover { background: var(--w-accent-soft); }
    .composer { margin: 4px 14px 14px; padding: 12px 12px 10px 16px; border-radius: var(--w-r2); border: 1.5px solid var(--w-line-strong); background: var(--w-bg); display: flex; align-items: flex-end; gap: 10px; transition: border-color .15s ease, box-shadow .15s ease; }
    .composer:focus-within { border-color: var(--w-fg); box-shadow: 0 0 0 4px var(--w-hover); }
    textarea { flex: 1; min-width: 0; max-height: 120px; resize: none; border: 0; outline: 0; background: transparent; color: var(--w-fg); font: inherit; font-size: 15px; line-height: 1.45; padding: 6px 0; }
    textarea::placeholder { color: var(--w-muted); }
    .send { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border: 0; border-radius: 50%; cursor: pointer; background: var(--w-accent); color: var(--w-on-accent); transition: transform .15s ease, opacity .15s ease, background .2s ease; }
    .send:disabled { background: var(--w-soft); color: var(--w-muted); cursor: default; }
    .send:not(:disabled):hover { transform: scale(1.06); }
    .send svg { width: 19px; height: 19px; }

    /* inbox */
    .inbox-body { flex: 1; overflow-y: auto; display: flex; flex-direction: column; }
    .thread { display: flex; align-items: center; gap: 12px; padding: 16px 18px; border: 0; border-bottom: 1px solid var(--w-line); background: none; width: 100%; text-align: left; cursor: pointer; color: var(--w-fg); }
    .thread:hover { background: var(--w-hover); }
    .thread .grow { flex: 1; min-width: 0; }
    .thread > svg { width: 18px; height: 18px; flex: none; color: var(--w-muted); }
    .thread b { display: flex; justify-content: space-between; gap: 8px; font-size: 14.5px; }
    .thread b small { font-weight: 400; color: var(--w-muted); font-size: 12.5px; }
    .thread p { margin: 2px 0 0; color: var(--w-muted); font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 30px; gap: 8px; }
    .empty .big { width: 46px; height: 46px; color: var(--w-fg); }
    .empty b { font-size: 18px; font-weight: 700; }
    .empty p { margin: 0 0 18px; color: var(--w-muted); font-size: 14px; }
    .pill { display: inline-flex; align-items: center; gap: 10px; padding: 12px 20px; border: 0; border-radius: 12px; background: var(--w-fg); color: var(--w-bg); font-weight: 650; cursor: pointer; transition: transform .15s ease; }
    .pill:hover { transform: translateY(-2px); }
    .pill svg { width: 18px; height: 18px; }

    /* tabs */
    .tabs { display: flex; border-top: 1px solid var(--w-line); background: var(--w-bg); }
    .tabs.hidden { display: none; }
    .tab { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 12px 0 14px; border: 0; background: none; cursor: pointer; color: var(--w-muted); font-size: 13.5px; font-weight: 550; }
    .tab svg { width: 25px; height: 25px; transition: transform .2s cubic-bezier(.3,1.6,.5,1); }
    .tab[aria-selected="true"] { color: var(--w-fg); font-weight: 700; }
    .tab[aria-selected="true"] svg { transform: scale(1.08); }
    .tab:hover { color: var(--w-fg); }

    ${contained ? "" : `
    @media (max-width: 520px) {
      .panel { position: fixed; inset: 0; width: 100vw; max-width: none; height: 100dvh; border-radius: 0; }
      .open .launcher { display: none; }
    }`}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
    }`;
  }

  // ==========================================================================
  //  boot() — build one widget. Returns { destroy }.
  // ==========================================================================
  async function boot(options) {
    const { api, id, container, preview = false, startOpen = false, startView = "", onState } = options;
    const managed = Boolean(id);
    const endpoint = managed ? `${api}/embed/${id}` : api;
    let config = options.config || null;
    if (!config && managed) {
      try {
        const response = await fetch(`${endpoint}/config`, { credentials: "omit", signal: AbortSignal.timeout?.(6000) });
        if (response.ok) config = await response.json();
      } catch { /* Defaults below still give a usable widget. */ }
    }
    config = config || {};
    const legacy = options.legacy || {};
    if (!container && config.hide_mobile && matchMedia("(max-width: 640px)").matches) return null;

    const NAME = config.name || legacy.name || "Ask this site";
    const GREETING = config.greeting || "Hi! Ask me anything about this site and I’ll point you to the right place.";
    const TITLE = config.home_title || "How can we help?";
    const PLACEHOLDER = config.placeholder || "Ask a question…";
    const LEFT = (config.side || legacy.side) === "left";
    const LAUNCHER = config.launcher || "sonar";
    const LABEL = config.label || "Ask us";
    const OFFSET = Number.isInteger(config.offset) ? Math.min(64, Math.max(8, config.offset)) : 22;
    const AUTO_OPEN = Number.isInteger(config.auto_open) ? config.auto_open : 0;
    const LINK_URL = /^https?:\/\//i.test(config.link_url || "") ? config.link_url : "";
    const LINK_LABEL = LINK_URL ? (config.link_label || "Learn more") : "";
    const SUGGESTIONS = (Array.isArray(config.suggestions) ? config.suggestions : (legacy.suggestions || []))
      .map((item) => String(item).trim()).filter(Boolean).slice(0, 4);
    const RADIUS = RADII[config.radius] || RADII.rounded;

    // ---- colours ----------------------------------------------------------
    const bodyStyle = getComputedStyle(document.body);
    const rootStyle = getComputedStyle(document.documentElement);
    const siteBg = bodyStyle.backgroundColor === "rgba(0, 0, 0, 0)" ? rootStyle.backgroundColor : bodyStyle.backgroundColor;
    const link = document.querySelector("main a[href], a[href]");
    const accent = config.accent || legacy.accent || (link ? getComputedStyle(link).color : "#17160F");
    const accentRgb = rgb(accent);
    const accentLight = luminance(accentRgb) > 0.45;
    const siteDark = siteBg !== "rgba(0, 0, 0, 0)" && luminance(rgb(siteBg)) < 0.2;
    const theme = config.theme === "light" || config.theme === "dark" ? config.theme : siteDark ? "dark" : "light";
    const font = config.theme === "auto" || !config.theme ? bodyStyle.fontFamily : "";
    const a = `rgb(${accentRgb.join(" ")})`;
    const accentInk = theme === "dark"
      ? (luminance(accentRgb) < 0.12 ? "#f3f4f6" : a)
      : (accentLight ? `color-mix(in srgb, ${a} 45%, #15171c)` : a);
    const palette = [
      `--w-font: ${font || "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"};`,
      `--w-accent: ${a}; --w-on-accent: ${accentLight ? "#15171c" : "#ffffff"}; --w-accent-ink: ${accentInk};`,
      `--w-accent-soft: color-mix(in srgb, ${a} 12%, transparent); --w-accent-line: color-mix(in srgb, ${accentInk} 45%, transparent);`,
      theme === "dark"
        ? "--w-bg: #15171c; --w-card: #1e2128; --w-soft: #262a32; --w-fg: #f3f4f6; --w-muted: #9aa1ac; --w-muted-strong: #b8bec8; --w-line: #2a2e36; --w-line-strong: #3a3f49; --w-edge: rgb(255 255 255 / .06); --w-hover: rgb(255 255 255 / .06); --w-launcher-dark: #0c0e12;"
        : "--w-bg: #ffffff; --w-card: #ffffff; --w-soft: #f2f3f5; --w-fg: #15171c; --w-muted: #6b7280; --w-muted-strong: #2b2f36; --w-line: #eceef1; --w-line-strong: #d7dbe0; --w-edge: rgb(15 20 30 / .06); --w-hover: rgb(15 20 30 / .05); --w-launcher-dark: #10151a;",
      `--w-hero: linear-gradient(160deg, color-mix(in srgb, ${a} ${theme === "dark" ? 26 : 18}%, var(--w-bg)) 0%, color-mix(in srgb, ${a} 6%, var(--w-bg)) 60%, var(--w-bg) 100%);`,
    ].join("\n");

    // ---- mount ------------------------------------------------------------
    const host = document.createElement("div");
    host.id = container ? "compass-preview" : "compass-bot";
    const side = LEFT ? "left" : "right";
    host.style.cssText = container
      ? `position:absolute;z-index:5;bottom:${OFFSET}px;${side}:${OFFSET}px;`
      : `position:fixed;z-index:2147483647;bottom:${OFFSET}px;${side}:${OFFSET}px;`;
    (container || document.body).appendChild(host);
    if (container) {
      host.style.setProperty("--w-max-h", `${Math.max(360, container.clientHeight - OFFSET - 90)}px`);
      host.style.setProperty("--w-max-w", `${Math.max(260, container.clientWidth - OFFSET * 2)}px`);
    }
    const root = host.attachShadow({ mode: "open" });

    const launcherInner = LAUNCHER === "label"
      ? `${ICON.chat}<span>${escapeHtml(LABEL)}</span>`
      : LAUNCHER === "chat" ? ICON.chat : ICON.sonar;

    root.innerHTML = `
      <style>${styles({ RADIUS, palette, contained: Boolean(container) })}</style>
      <div class="root side-${side}">
        <section class="panel" role="dialog" aria-label="${escapeHtml(NAME)}" part="panel">
          <div class="views">
            <div class="view home" data-view="home">
              <div class="hero">
                <div class="brandrow">
                  <span class="avatar">${ICON.glyph}</span>
                  <span class="brandname">${escapeHtml(NAME)}</span>
                  <button class="icon-btn" data-action="close" type="button" aria-label="Close">${ICON.close}</button>
                </div>
                <h2 class="greet">Hi there <span class="wave" style="display:inline-block;color:inherit">👋</span><span>${escapeHtml(TITLE)}</span></h2>
              </div>
              <div class="cards">
                <button class="card" type="button" data-action="ask">
                  <span class="grow"><strong>Ask a question</strong><small>Get an answer from this site in seconds</small></span>
                  <span class="go">${ICON.go}</span>
                </button>
                ${SUGGESTIONS.length ? `<div class="card list"><span class="list-title">Popular questions</span>
                  ${SUGGESTIONS.map((q) => `<button class="row" type="button" data-question="${escapeHtml(q)}"><span class="grow">${escapeHtml(q)}</span>${ICON.chev}</button>`).join("")}
                </div>` : ""}
                ${LINK_URL ? `<a class="card" href="${escapeHtml(LINK_URL)}" target="_blank" rel="noopener noreferrer">
                  <span class="grow"><strong>${escapeHtml(LINK_LABEL)}</strong></span>${ICON.ext}</a>` : ""}
              </div>
              <a class="powered" href="${REPO}" target="_blank" rel="noopener noreferrer">${ICON.glyph}Powered by Compass</a>
            </div>

            <div class="view chat" data-view="chat" aria-hidden="true">
              <div class="bar">
                <button class="icon-btn" data-action="home" type="button" aria-label="Back">${ICON.back}</button>
                <div class="who"><span class="avatar sm">${ICON.glyph}</span><span><b>${escapeHtml(NAME)}</b><small>Answers from this site</small></span></div>
                <button class="icon-btn" data-action="menu" type="button" aria-label="More options" aria-haspopup="true">${ICON.more}</button>
                <button class="icon-btn" data-action="close" type="button" aria-label="Close">${ICON.close}</button>
              </div>
              <div class="menu" role="menu"><button type="button" role="menuitem" data-action="reset">Start a new chat</button></div>
              <div class="log" role="log" aria-live="polite" aria-label="Conversation"></div>
              <div class="chips"></div>
              <form class="composer">
                <textarea rows="1" maxlength="500" placeholder="${escapeHtml(PLACEHOLDER)}" aria-label="Your question"></textarea>
                <button class="send" type="submit" aria-label="Send" disabled>${ICON.send}</button>
              </form>
            </div>

            <div class="view inbox" data-view="inbox" aria-hidden="true">
              <div class="bar center"><b>Messages</b><button class="icon-btn" data-action="close" type="button" aria-label="Close">${ICON.close}</button></div>
              <div class="inbox-body"></div>
            </div>
          </div>
          <nav class="tabs" role="tablist" aria-label="Sections">
            <button class="tab" type="button" role="tab" data-tab="home" aria-selected="true">${ICON.home}Home</button>
            <button class="tab" type="button" role="tab" data-tab="inbox" aria-selected="false">${ICON.inbox}Messages</button>
          </nav>
        </section>
        <button class="launcher ${LAUNCHER}" type="button" aria-label="Open ${escapeHtml(NAME)}" aria-expanded="false">
          <span class="l-closed">${launcherInner}</span><span class="l-open">${ICON.down}</span><i class="badge-dot"></i>
        </button>
      </div>`;

    const $ = (selector) => root.querySelector(selector);
    const shell = $(".root");
    const launcher = $(".launcher");
    const views = [...root.querySelectorAll(".view")];
    const tabs = $(".tabs");
    const log = $(".log");
    const chips = $(".chips");
    const form = $(".composer");
    const input = $("textarea");
    const sendBtn = $(".send");
    const menu = $(".menu");
    const inboxBody = $(".inbox-body");

    // ---- state ------------------------------------------------------------
    const storageKey = `compass_chat:${endpoint}`;
    const targetKey = `${storageKey}:target`;
    const openedKey = `compass_opened:${endpoint}`;
    let turns = [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
      if (Array.isArray(saved)) turns = saved.slice(-40);
    } catch { /* Works without storage. */ }
    let busy = false;
    let current = "home";

    function save() {
      try { sessionStorage.setItem(storageKey, JSON.stringify(turns)); } catch { /* Optional. */ }
    }

    // ---- "ask the team" ---------------------------------------------------
    // A random id kept in this browser lets the team's reply (sent from Discord)
    // find its way back to the visitor who asked. Nothing else identifies them.
    let visitor = "";
    try {
      visitor = localStorage.getItem("compass_visitor") || "";
      if (!/^[a-f0-9]{32}$/.test(visitor)) {
        visitor = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
        localStorage.setItem("compass_visitor", visitor);
      }
    } catch { visitor = ""; }
    const waitingKey = `compass_waiting:${endpoint}`;
    const isWaiting = () => { try { return localStorage.getItem(waitingKey) === "1"; } catch { return false; } };
    const setWaiting = (on) => { try { on ? localStorage.setItem(waitingKey, "1") : localStorage.removeItem(waitingKey); } catch { /* Optional. */ } };
    let polling = false;

    async function collectReplies() {
      if (!managed || !visitor || polling || !isWaiting()) return;
      polling = true;
      try {
        const response = await fetch(`${endpoint}/inbox?visitor=${visitor}`, { credentials: "omit", signal: AbortSignal.timeout?.(8000) });
        if (response.ok) {
          const data = await response.json();
          const items = Array.isArray(data.items) ? data.items : [];
          for (const item of items) {
            const turn = { role: "team", re: String(item.question || ""), text: String(item.answer || ""), at: Date.parse(item.at) || Date.now() };
            turns.push(turn);
            log.append(bubble(turn, true));
          }
          if (items.length) {
            save();
            log.scrollTop = log.scrollHeight;
            chips.replaceChildren();
            if (current === "inbox") renderInbox();
            if (!shell.classList.contains("open")) shell.classList.add("unread");
          }
          setWaiting(Boolean(data.pending));
        }
      } catch { /* Try again on the next tick. */ }
      polling = false;
    }

    function show(name) {
      current = name;
      for (const view of views) view.setAttribute("aria-hidden", String(view.dataset.view !== name));
      tabs.classList.toggle("hidden", name === "chat");
      for (const tab of tabs.querySelectorAll(".tab")) tab.setAttribute("aria-selected", String(tab.dataset.tab === name));
      menu.classList.remove("show");
      onState?.({ open: shell.classList.contains("open"), view: name });
      if (name === "inbox") renderInbox();
      if (name === "chat") {
        renderChips();
        requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
        if (shell.classList.contains("open")) setTimeout(() => input.focus({ preventScroll: true }), 220);
      }
    }

    function setOpen(on, focus = true) {
      shell.classList.toggle("open", on);
      shell.classList.remove("unread");
      launcher.setAttribute("aria-expanded", String(on));
      launcher.setAttribute("aria-label", `${on ? "Close" : "Open"} ${NAME}`);
      onState?.({ open: on, view: current });
      if (on) {
        collectReplies();
        try { sessionStorage.setItem(openedKey, "1"); } catch { /* Optional. */ }
        if (focus && current === "chat") setTimeout(() => input.focus({ preventScroll: true }), 220);
      }
    }

    // ---- rendering --------------------------------------------------------
    function bubble(turn, fresh) {
      const row = document.createElement("div");
      row.className = `msg${turn.role === "user" ? " me" : ""}${turn.role === "team" ? " team" : ""}${fresh ? " fresh" : ""}`;
      const text = document.createElement("div");
      text.className = "bubble";
      if (turn.re) {
        const quote = document.createElement("span");
        quote.className = "re";
        quote.textContent = `You asked: “${turn.re}”`;
        text.append(quote);
      }
      text.append(document.createTextNode(turn.text));
      row.append(text);
      if (turn.role !== "user") {
        if (typeof turn.url === "string" && /^https?:\/\//i.test(turn.url)) row.append(takeLink(turn));
        if (turn.link) {
          const extra = document.createElement("a");
          extra.className = "take";
          extra.href = turn.link.url;
          extra.target = "_blank";
          extra.rel = "noopener noreferrer";
          extra.innerHTML = `${ICON.ext}<span>${escapeHtml(turn.link.label)}</span>`;
          row.append(extra);
        }
        const meta = document.createElement("div");
        meta.className = "meta";
        meta.textContent = metaLabel(turn);
        row.append(meta);
      }
      return row;
    }

    function metaLabel(turn) {
      return `${turn.role === "team" ? "Reply from the team" : NAME} · ${ago(turn.at)}`;
    }

    function takeLink(turn) {
      const anchor = document.createElement("a");
      anchor.className = "take";
      anchor.href = turn.url;
      anchor.innerHTML = `${ICON.pin}<span>${escapeHtml(turn.heading || "Take me there")}</span>`;
      if (preview) { anchor.target = "_blank"; anchor.rel = "noopener noreferrer"; return anchor; }
      anchor.addEventListener("click", (event) => {
        const destination = new URL(anchor.href);
        const here = new URL(location.href);
        const samePage = destination.origin === here.origin &&
          destination.pathname.replace(/\/$/, "") === here.pathname.replace(/\/$/, "") && destination.search === here.search;
        if (samePage && turn.selector && highlight(turn.selector, a)) {
          event.preventDefault();
          setOpen(false);
        } else if (destination.origin === here.origin && turn.selector) {
          try { sessionStorage.setItem(targetKey, turn.selector); } catch { /* Navigation still works. */ }
        }
      });
      return anchor;
    }

    function renderLog() {
      log.replaceChildren(bubble({ role: "assistant", text: GREETING, at: turns[0]?.at,
        link: LINK_URL ? { url: LINK_URL, label: LINK_LABEL } : null }));
      for (const turn of turns) log.append(bubble(turn));
    }

    function renderChips() {
      chips.replaceChildren();
      if (turns.length || !SUGGESTIONS.length) return;
      for (const question of SUGGESTIONS.slice(0, 3)) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip";
        chip.textContent = question;
        chip.addEventListener("click", () => ask(question));
        chips.append(chip);
      }
    }

    function renderInbox() {
      const last = [...turns].reverse().find((turn) => turn.role !== "user") || turns[turns.length - 1];
      if (!last) {
        inboxBody.innerHTML = `<div class="empty"><svg class="big" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 4h18v13H8l-5 4z"/><path d="M7 9h10M7 12.5h6" stroke="var(--w-bg)" stroke-width="2" stroke-linecap="round"/></svg>
          <b>No messages yet</b><p>Questions you ask will show up here.</p>
          <button class="pill" type="button" data-action="ask">Ask a question ${ICON.go}</button></div>`;
        return;
      }
      inboxBody.innerHTML = `<button class="thread" type="button" data-action="chat"><span class="avatar sm">${ICON.glyph}</span>
        <span class="grow"><b>${escapeHtml(NAME)}<small>${ago(last.at)}</small></b><p>${escapeHtml(last.text)}</p></span>${ICON.chev}</button>`;
    }

    // ---- asking -----------------------------------------------------------
    async function ask(raw) {
      const question = String(raw || "").trim();
      if (!question || busy) return;
      busy = true;
      if (current !== "chat") show("chat");
      const history = turns.filter((turn) => turn.role === "user").slice(-6).map((turn) => turn.text);
      const mine = { role: "user", text: question, at: Date.now() };
      turns.push(mine);
      save();
      log.append(bubble(mine, true));
      chips.replaceChildren();
      input.value = "";
      resize();
      const typing = document.createElement("div");
      typing.className = "msg fresh";
      typing.innerHTML = '<div class="bubble typing" aria-label="Typing"><i></i><i></i><i></i></div>';
      log.append(typing);
      log.scrollTop = log.scrollHeight;
      let reply;
      try {
        const response = await fetch(`${endpoint}/query`, {
          method: "POST",
          credentials: "omit",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(managed ? { query: question, history, visitor } : { query: question, site_id: options.site }),
          signal: AbortSignal.timeout?.(25000),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw Object.assign(new Error(data.error || data.detail || ""), { fromServer: Boolean(data.error || data.detail) });
        reply = { role: "assistant", text: data.found ? data.explanation : (data.reason || "I couldn’t find that on this site."),
          url: data.found ? data.url : null, heading: data.heading, selector: data.selector, at: Date.now() };
        if (!data.found && data.followup) {
          reply.text = "I couldn’t find that on this site, so I’ve passed your question to the team. Their reply will show up right here in this chat.";
          setWaiting(true);
        }
      } catch (failure) {
        reply = { role: "assistant", text: failure.fromServer ? failure.message : "Compass couldn’t connect. Please try again.", at: Date.now(), failed: true };
        input.value = question;
      }
      typing.remove();
      if (!reply.failed) { turns.push(reply); save(); }
      log.append(bubble(reply, true));
      log.scrollTop = log.scrollHeight;
      busy = false;
      resize();
      if (!shell.classList.contains("open")) shell.classList.add("unread");
    }

    function resize() {
      input.style.height = "auto";
      input.style.height = `${Math.min(120, input.scrollHeight)}px`;
      sendBtn.disabled = busy || !input.value.trim();
    }

    // ---- events -----------------------------------------------------------
    launcher.addEventListener("click", () => setOpen(!shell.classList.contains("open")));
    root.addEventListener("click", (event) => {
      const target = event.target.closest("[data-action], [data-tab], [data-question]");
      if (!target) { if (!event.target.closest(".menu, [data-action='menu']")) menu.classList.remove("show"); return; }
      if (target.dataset.tab) return show(target.dataset.tab);
      if (target.dataset.question) return ask(target.dataset.question);
      switch (target.dataset.action) {
        case "close": setOpen(false); launcher.focus({ preventScroll: true }); break;
        case "ask": case "chat": show("chat"); break;
        case "home": show("home"); break;
        case "menu": menu.classList.toggle("show"); break;
        case "reset":
          turns = []; save(); renderLog(); renderChips(); menu.classList.remove("show"); input.focus();
          break;
        default:
      }
    });
    root.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && shell.classList.contains("open")) {
        if (menu.classList.contains("show")) { menu.classList.remove("show"); return; }
        setOpen(false); launcher.focus({ preventScroll: true });
      }
    });
    input.addEventListener("input", resize);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); ask(input.value); }
    });
    form.addEventListener("submit", (event) => { event.preventDefault(); ask(input.value); });

    renderLog();
    show(startView || (turns.length && !container ? "chat" : "home"));

    // Ages in the chat ("2m ago") refresh while the panel is open.
    const ticker = setInterval(() => {
      if (!shell.classList.contains("open")) return;
      root.querySelectorAll(".msg:not(.me) .meta").forEach((meta, index) => {
        const turn = index === 0 ? { at: turns[0]?.at } : turns.filter((t) => t.role !== "user")[index - 1];
        if (turn) meta.textContent = metaLabel(turn);
      });
    }, 30000);

    // Team replies: check every 30 s while the panel is open, every 3 min
    // otherwise, and only while a question is still waiting for the team.
    let replyTicks = 0;
    collectReplies();
    const replyTimer = setInterval(() => {
      replyTicks += 1;
      if (shell.classList.contains("open") || replyTicks % 6 === 0) collectReplies();
    }, 30000);

    let openedBefore = false;
    try { openedBefore = Boolean(sessionStorage.getItem(openedKey)); } catch { /* Optional. */ }
    let autoTimer = 0;
    if (startOpen) requestAnimationFrame(() => setOpen(true, false));
    else if (!container && AUTO_OPEN > 0 && !openedBefore) {
      autoTimer = setTimeout(() => { if (!shell.classList.contains("open")) setOpen(true, false); }, AUTO_OPEN * 1000);
    }

    // The second half of a cross-page "Take me there".
    if (!container) {
      let pending;
      try { pending = sessionStorage.getItem(targetKey); if (pending) sessionStorage.removeItem(targetKey); } catch { /* Optional. */ }
      if (pending && pending !== "null") {
        const run = () => setTimeout(() => highlight(pending, a), 450);
        if (document.readyState === "complete") run(); else addEventListener("load", run, { once: true });
      }
    }

    return {
      open: () => setOpen(true),
      close: () => setOpen(false),
      destroy() { clearInterval(ticker); clearInterval(replyTimer); clearTimeout(autoTimer); host.remove(); },
    };
  }

  window.CompassWidget = {
    mount(container, options = {}) {
      const api = options.api || (script ? new URL(script.src, location.href).origin : location.origin);
      return boot({ ...options, api, container });
    },
  };

  // ---- auto start from the <script> tag -------------------------------------
  if (!script || script.dataset.manual !== undefined) return;
  const data = script.dataset;
  const id = data.compass || "";
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return;
  const start = () => {
    if (document.getElementById("compass-bot")) return;
    boot({
      id,
      api: data.api || (id ? new URL(script.src).origin : "https://compassai-fm0k.onrender.com"),
      site: data.site || location.hostname,
      legacy: {
        name: data.name, accent: data.accent, side: data.side,
        suggestions: data.suggestions ? data.suggestions.split("|") : (id ? [] : ["How do I join?", "What projects are there?", "Who do I contact?"]),
      },
    });
  };
  if (document.body) start(); else addEventListener("DOMContentLoaded", start, { once: true });
})();
