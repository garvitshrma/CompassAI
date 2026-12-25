// Turns "which window is in front" into activity segments:
// "VS Code — main.js, 11:30 to 12:10". Electron-free so it can be tested
// with fake windows and a fake clock (see test/tracker.test.js).
const { EventEmitter } = require("node:events");

const TICK_MS = 2000;
const STABLE_MS = 4000; // a switch must last this long to count (ignores alt-tab flicks)
const MIN_SEGMENT_MS = 20000; // shorter segments aren't worth a line in the journal
const IDLE_SECONDS = 120; // no keyboard/mouse for this long = away
const RECHECK_MS = 5 * 60 * 1000; // same window for a while: look again for changes

// Unread counters and similar noise shouldn't count as a new window.
function windowKey(app, title) {
  const cleanTitle = String(title || "")
    .replace(/^\(\d+\+?\)\s*/, "") // "(3) WhatsApp"
    .replace(/\s*[•●]\s*$/, "") // unsaved-file dots
    .trim();
  return `${app}|${cleanTitle}`;
}

function isPrivate(app, title, patterns) {
  const haystack = `${app} ${title}`;
  return patterns.some((pattern) => {
    try {
      return new RegExp(pattern, "i").test(haystack);
    } catch {
      return haystack.toLowerCase().includes(String(pattern).toLowerCase());
    }
  });
}

class ActivityTracker extends EventEmitter {
  constructor({ getActiveWindow, getIdleSeconds, now = Date.now, privatePatterns = [] }) {
    super();
    this.getActiveWindow = getActiveWindow;
    this.getIdleSeconds = getIdleSeconds;
    this.now = now;
    this.privatePatterns = privatePatterns;
    this.current = null; // { key, app, title, from, lastSeen, lastCheck, private }
    this.pending = null; // { key, app, title, since }
    this.timer = 0;
    this.pausedUntil = 0;
  }

  start() {
    this.stop();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = 0;
    this.closeCurrent(this.current?.lastSeen ?? this.now());
  }

  pause(minutes) {
    this.pausedUntil = this.now() + minutes * 60 * 1000;
    this.closeCurrent(this.now());
  }

  resume() {
    this.pausedUntil = 0;
  }

  isPaused() {
    return this.now() < this.pausedUntil;
  }

  tick() {
    const now = this.now();
    if (this.isPaused() || this.getIdleSeconds() >= IDLE_SECONDS) {
      // Away or paused: end the current segment at the last moment we saw activity.
      if (this.current) this.closeCurrent(this.current.lastSeen);
      this.pending = null;
      return;
    }
    const win = this.getActiveWindow() || { app: "unknown", title: "" };
    const key = windowKey(win.app, win.title);

    if (!this.current) {
      this.open(win, key, now);
      return;
    }
    if (key === this.current.key) {
      this.pending = null;
      this.current.lastSeen = now;
      if (!this.current.private && now - this.current.lastCheck >= RECHECK_MS) {
        this.current.lastCheck = now;
        this.emit("recheck", this.segmentInfo(this.current));
      }
      return;
    }
    if (!this.pending || this.pending.key !== key) {
      this.pending = { key, app: win.app, title: win.title, since: now };
      return;
    }
    if (now - this.pending.since >= STABLE_MS) {
      const { since } = this.pending;
      this.closeCurrent(since);
      this.open({ app: this.pending.app, title: this.pending.title }, key, since);
      this.current.lastSeen = now;
      this.pending = null;
    }
  }

  open(win, key, at) {
    this.current = {
      key, app: win.app, title: win.title, from: at, lastSeen: at, lastCheck: at,
      private: isPrivate(win.app, win.title, this.privatePatterns),
    };
    this.emit("start", this.segmentInfo(this.current));
  }

  closeCurrent(end) {
    const segment = this.current;
    this.current = null;
    if (!segment) return;
    const to = Math.max(end, segment.from);
    if (to - segment.from >= MIN_SEGMENT_MS) this.emit("end", { ...this.segmentInfo(segment), to });
  }

  segmentInfo(segment) {
    return { id: `${segment.from}-${segment.key}`, app: segment.app, title: segment.private ? "" : segment.title, from: segment.from, private: segment.private };
  }
}

module.exports = { ActivityTracker, windowKey, isPrivate, TICK_MS, STABLE_MS, MIN_SEGMENT_MS };
