// The journal: watches what you're doing, writes it down encrypted, and
// summarises your day. Screenshots stay in memory only: each one becomes a
// one-line note and is then dropped.
const path = require("node:path");
const { app, desktopCapturer, powerMonitor, screen, Notification } = require("electron");
const ai = require("../ai");
const { ActivityTracker } = require("./tracker");
const { JournalStore, localDate } = require("./store");
const { activeWindow } = require("./active-window");
const { dayAsText, dayToMarkdown } = require("./markdown");

const MIN_DESCRIBE_GAP_MS = 45 * 1000; // at most one screenshot description every 45 s
const SETTLE_MS = 3000; // let a newly focused window finish drawing before looking

const DEFAULT_PRIVATE = [
  "password", "sign in", "log in", "login", "bank", "netbanking", "upi", "paytm", "phonepe", "gpay",
  "incognito", "inprivate", "private browsing", "1password", "bitwarden", "keepass", "otp",
];

// Tiny 8x8 "difference hash": two screenshots of the same thing hash alike.
function imageHash(image) {
  const bitmap = image.resize({ width: 9, height: 8, quality: "good" }).toBitmap(); // BGRA
  const gray = [];
  for (let index = 0; index < 72; index += 1) {
    const offset = index * 4;
    gray.push(bitmap[offset] * 0.11 + bitmap[offset + 1] * 0.59 + bitmap[offset + 2] * 0.3);
  }
  let bits = "";
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) bits += gray[row * 9 + column] < gray[row * 9 + column + 1] ? "1" : "0";
  }
  return bits;
}

function hashDistance(a, b) {
  if (!a || !b) return 64;
  let distance = 0;
  for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) distance += 1;
  return distance;
}

class Journal {
  constructor(getSettings) {
    this.getSettings = getSettings;
    this.store = new JournalStore(this.directory());
    this.tracker = null;
    this.notes = new Map(); // segment id -> [notes]
    this.hashes = new Map(); // segment id -> last screenshot hash
    this.today = []; // today's entries, in memory, for quick answers and the evening summary
    this.todayDate = localDate();
    this.lastDescribeAt = 0;
    this.describing = false;
    this.describedToday = 0;
    this.summaryTimer = 0;
    this.lastSummaryDate = "";
  }

  directory() {
    return this.getSettings().journalDir || path.join(app.getPath("documents"), "Compass Journal");
  }

  status() {
    const settings = this.getSettings();
    return {
      enabled: Boolean(settings.journalEnabled),
      hasVault: this.store.hasVault(),
      unlocked: this.store.isUnlocked(),
      running: Boolean(this.tracker?.timer),
      paused: Boolean(this.tracker?.isPaused()),
      directory: this.store.directory,
      describedToday: this.describedToday,
    };
  }

  canRecord() {
    return Boolean(this.getSettings().journalEnabled) && this.store.hasVault();
  }

  // Starts or stops recording to match the settings.
  sync() {
    const settings = this.getSettings();
    if (this.store.directory !== this.directory()) {
      this.stop();
      this.store = new JournalStore(this.directory());
    }
    if (!this.canRecord()) {
      this.stop();
      return;
    }
    const patterns = [...DEFAULT_PRIVATE, ...String(settings.journalPrivate || "").split(/[\n,]/).map((item) => item.trim()).filter(Boolean)];
    if (this.tracker) {
      this.tracker.privatePatterns = patterns;
      return;
    }
    this.tracker = new ActivityTracker({
      getActiveWindow: activeWindow,
      getIdleSeconds: () => powerMonitor.getSystemIdleTime(),
      privatePatterns: patterns,
    });
    this.tracker.on("start", (segment) => this.onStart(segment));
    this.tracker.on("recheck", (segment) => this.look(segment, true));
    this.tracker.on("end", (segment) => this.onEnd(segment));
    this.tracker.start();
    powerMonitor.on("lock-screen", this.onLock = () => this.tracker?.stop());
    powerMonitor.on("unlock-screen", this.onUnlock = () => this.tracker?.start());
    this.scheduleSummary();
  }

  stop() {
    if (!this.tracker) return;
    this.tracker.stop();
    this.tracker.removeAllListeners();
    this.tracker = null;
    powerMonitor.removeListener("lock-screen", this.onLock);
    powerMonitor.removeListener("unlock-screen", this.onUnlock);
    clearTimeout(this.summaryTimer);
  }

  pause(minutes) {
    this.tracker?.pause(minutes);
  }

  resume() {
    this.tracker?.resume();
  }

  rollDay() {
    const today = localDate();
    if (today !== this.todayDate) {
      this.todayDate = today;
      this.today = [];
      this.describedToday = 0;
    }
  }

  write(entry) {
    this.rollDay();
    this.store.append(entry);
    this.today.push(entry);
  }

  onStart(segment) {
    if (segment.private) return;
    setTimeout(() => this.look(segment, false), SETTLE_MS);
  }

  // Screenshot -> one line of text -> screenshot dropped.
  async look(segment, onlyIfChanged) {
    const settings = this.getSettings();
    if (!settings.journalDescribe || !settings.chatKey || this.describing) return;
    if (Date.now() - this.lastDescribeAt < MIN_DESCRIBE_GAP_MS) return;
    if (this.describedToday >= (settings.journalMaxPerDay || 150)) return;
    if (this.tracker?.current?.from !== segment.from) return; // already moved on
    this.describing = true;
    try {
      const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1024, height: 1024 } });
      const source = sources.find((item) => item.display_id === String(display.id)) || sources[0];
      if (!source || source.thumbnail.isEmpty()) return;
      let image = source.thumbnail;
      const hash = imageHash(image);
      if (onlyIfChanged && hashDistance(hash, this.hashes.get(segment.id)) < 10) return;
      this.hashes.set(segment.id, hash);
      let jpegBase64 = image.toJPEG(70).toString("base64");
      image = null;
      this.lastDescribeAt = Date.now();
      this.describedToday += 1;
      const note = await ai.describeScreen(jpegBase64, segment, settings, AbortSignal.timeout(30000));
      jpegBase64 = null; // the screenshot is gone from here on
      const line = note.split("\n")[0].replace(/[."]+$/g, "").trim().slice(0, 160);
      if (line) {
        const list = this.notes.get(segment.id) || [];
        list.push(line);
        this.notes.set(segment.id, list.slice(-5));
      }
    } catch (error) {
      console.warn("Journal: couldn't describe the screen:", error.message);
    } finally {
      this.describing = false;
    }
  }

  onEnd(segment) {
    const notes = this.notes.get(segment.id) || [];
    this.notes.delete(segment.id);
    this.hashes.delete(segment.id);
    this.write({
      type: "activity", at: segment.from, from: segment.from, to: segment.to,
      app: segment.app, title: segment.private ? "" : String(segment.title).slice(0, 200),
      notes, private: segment.private,
    });
  }

  addNote(text) {
    if (!this.canRecord()) return false;
    this.write({ type: "note", at: Date.now(), text: String(text).trim().slice(0, 2000) });
    return true;
  }

  // Today so far, from memory (no password needed: it never left this run).
  todayText() {
    this.rollDay();
    const live = this.tracker?.current;
    const entries = [...this.today];
    if (live && !live.private) {
      entries.push({ type: "activity", from: live.from, to: Date.now(), app: live.app, title: live.title, notes: this.notes.get(`${live.from}-${live.key}`) || [] });
    }
    return dayAsText(entries);
  }

  answerToday(question) {
    return ai.answerAboutDay(question, this.todayText(), this.getSettings(), AbortSignal.timeout(30000));
  }

  scheduleSummary() {
    clearTimeout(this.summaryTimer);
    const [hours, minutes] = String(this.getSettings().journalSummaryTime || "22:00").split(":").map(Number);
    const next = new Date();
    next.setHours(hours || 22, minutes || 0, 0, 0);
    if (next <= new Date()) next.setDate(next.getDate() + 1);
    this.summaryTimer = setTimeout(() => this.autoSummary(), next - new Date());
    this.summaryTimer.unref?.();
  }

  async autoSummary() {
    this.scheduleSummary();
    const day = localDate();
    if (this.lastSummaryDate === day || !this.canRecord() || !this.getSettings().chatKey) return;
    const text = this.todayText();
    if (!text.trim()) return;
    try {
      const summary = await ai.summarizeDay(text, day, this.getSettings(), AbortSignal.timeout(60000));
      this.write({ type: "summary", at: Date.now(), day, text: summary });
      this.lastSummaryDate = day;
      if (Notification.isSupported()) {
        new Notification({ title: "Your day is written up", body: "Open Journal from the Compass Buddy tray icon to read it." }).show();
      }
    } catch (error) {
      console.warn("Journal: couldn't write the daily summary:", error.message);
    }
  }

  // ---- used by the Journal window (needs the password) ------------------------
  create(password) {
    if (String(password).length < 8) throw new Error("Use at least 8 characters.");
    this.store.create(password);
    this.store.unlock(password);
    this.sync();
  }

  unlock(password) {
    this.store.unlock(password);
  }

  lock() {
    this.store.lock();
  }

  days() {
    return this.store.listDays();
  }

  day(day) {
    this.store.touch();
    const entries = this.store.readDay(day);
    return { day, markdown: dayToMarkdown(day, entries), count: entries.length };
  }

  async summarize(day) {
    this.store.touch();
    const entries = this.store.readDay(day);
    const text = dayAsText(entries);
    if (!text.trim()) throw new Error("Nothing recorded on this day yet.");
    const summary = await ai.summarizeDay(text, day, this.getSettings(), AbortSignal.timeout(60000));
    const at = day === localDate() ? Date.now() : new Date(`${day}T23:59:00`).getTime();
    this.store.append({ type: "summary", at, day, text: summary });
    if (day === localDate()) this.today.push({ type: "summary", at, day, text: summary });
    return this.day(day);
  }

  changePassword(oldPassword, newPassword) {
    if (String(newPassword).length < 8) throw new Error("Use at least 8 characters.");
    this.store.changePassword(oldPassword, newPassword);
  }
}

module.exports = { Journal, imageHash, hashDistance };
