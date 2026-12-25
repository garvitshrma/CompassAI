// Compass Buddy: a Windows port of Clicky (https://github.com/farzaa/clicky,
// MIT licence, by Farza). Lives in the system tray. Hold Ctrl+Alt, ask out
// loud, and it reads your screen, answers by voice, and flies a blue cursor
// to the thing you need.
//
// Flow: push-to-talk -> record mic (engine window) -> Whisper transcript ->
// screenshots of every display -> vision model reply with [POINT:x,y:label]
// -> speak the reply + fly the cursor (overlay windows).

const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, screen, session, shell } = require("electron");
const settingsStore = require("./settings");
const ai = require("./ai");
const { captureAllScreens } = require("./capture");
const { parsePointTag, pickCapture, screenshotPointToScreen } = require("./pointing");
const { PushToTalk } = require("./hotkey");
const { Journal } = require("./journal");

const ROOT = path.join(__dirname, "..", "..");
const asset = (name) => path.join(ROOT, "assets", name);
const page = (name) => path.join(ROOT, "src", "renderer", name);
const preload = (name) => path.join(ROOT, "src", "preload", name);

const MAX_RECORDING_MS = 60000;
const MIN_RECORDING_MS = 350;
const HISTORY_TURNS = 10;

let tray = null;
let engine = null;
let settingsWindow = null;
let journalWindow = null;
let journal = null;
let overlays = new Map(); // display id -> BrowserWindow
let cursorTimer = 0;
let settings = null;
const pushToTalk = new PushToTalk();

const session_ = {
  voice: "idle", // idle | listening | processing | responding
  interaction: 0, // increases on every push-to-talk; stale results are ignored
  abort: null,
  history: [],
  pointingDisplayId: null,
  recordingTimer: 0,
  idleTimer: 0,
};

// ---- windows ---------------------------------------------------------------
function createEngine() {
  engine = new BrowserWindow({
    show: false,
    webPreferences: { preload: preload("engine.js"), backgroundThrottling: false, contextIsolation: true, sandbox: true },
  });
  engine.loadFile(page("engine.html"));
}

function createOverlay(display) {
  const { x, y, width, height } = display.bounds;
  const win = new BrowserWindow({
    x, y, width, height,
    transparent: true, frame: false, resizable: false, movable: false, focusable: false,
    skipTaskbar: true, hasShadow: false, alwaysOnTop: true, fullscreenable: false, show: false,
    backgroundColor: "#00000000",
    webPreferences: { preload: preload("overlay.js"), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, "screen-saver");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Keep the buddy out of its own screenshots (Windows 10 2004 and later).
  win.setContentProtection(true);
  win.loadFile(page("overlay.html"));
  win.once("ready-to-show", () => {
    win.setBounds(display.bounds);
    win.showInactive();
    win.webContents.send("visible", buddyVisible());
  });
  return win;
}

function syncOverlays() {
  const displays = screen.getAllDisplays();
  const ids = new Set(displays.map((display) => display.id));
  for (const [id, win] of overlays) {
    if (!ids.has(id)) { win.destroy(); overlays.delete(id); }
  }
  for (const display of displays) {
    const existing = overlays.get(display.id);
    if (existing) existing.setBounds(display.bounds);
    else overlays.set(display.id, createOverlay(display));
  }
}

function toOverlays(channel, payload) {
  for (const win of overlays.values()) if (!win.isDestroyed()) win.webContents.send(channel, payload);
}

function buddyVisible() {
  return Boolean(settings?.showBuddy) || session_.voice !== "idle" || session_.pointingDisplayId !== null;
}

// Sends the mouse position to each overlay in its own coordinates.
function startCursorTracking() {
  let last = "";
  cursorTimer = setInterval(() => {
    const point = screen.getCursorScreenPoint();
    const key = `${point.x},${point.y}`;
    if (key === last) return;
    last = key;
    for (const display of screen.getAllDisplays()) {
      const win = overlays.get(display.id);
      if (!win || win.isDestroyed()) continue;
      const { x, y, width, height } = display.bounds;
      const inside = point.x >= x && point.x < x + width && point.y >= y && point.y < y + height;
      win.webContents.send("cursor", { x: point.x - x, y: point.y - y, inside });
    }
  }, 16);
}

function openSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 520, height: 760, minWidth: 440, title: "Compass Buddy settings",
    icon: asset("icon-256.png"), autoHideMenuBar: true,
    webPreferences: { preload: preload("settings.js"), contextIsolation: true, sandbox: true },
  });
  settingsWindow.loadFile(page("settings.html"));
}

function openJournal() {
  if (journalWindow && !journalWindow.isDestroyed()) {
    journalWindow.show();
    journalWindow.focus();
    return;
  }
  journalWindow = new BrowserWindow({
    width: 900, height: 680, minWidth: 640, title: "Compass Journal",
    icon: asset("icon-256.png"), autoHideMenuBar: true,
    webPreferences: { preload: preload("journal.js"), contextIsolation: true, sandbox: true },
  });
  journalWindow.loadFile(page("journal.html"));
  // Closing the window locks the journal.
  journalWindow.on("closed", () => { journal.lock(); journalWindow = null; });
}

// ---- state ------------------------------------------------------------------
function setVoice(voice, extra = {}) {
  session_.voice = voice;
  toOverlays("state", { voice, ...extra });
  toOverlays("visible", buddyVisible());
  updateTray();
}

function showError(message) {
  console.warn(message);
  setVoice("idle", { text: message, error: true, holdMs: 7000 });
}

function cancelCurrent() {
  session_.interaction += 1;
  session_.abort?.abort();
  session_.abort = null;
  clearTimeout(session_.recordingTimer);
  clearTimeout(session_.idleTimer);
  engine?.webContents.send("speak:stop");
}

function flyHome() {
  if (session_.pointingDisplayId === null) return;
  session_.pointingDisplayId = null;
  toOverlays("fly", { home: true });
  toOverlays("visible", buddyVisible());
}

// ---- push-to-talk -----------------------------------------------------------
function onPress() {
  if (!settingsStore.isReady(settings)) {
    openSettings();
    return;
  }
  cancelCurrent();
  flyHome();
  setVoice("listening", { text: "" });
  engine.webContents.send("record:start");
  const interaction = session_.interaction;
  session_.recordingTimer = setTimeout(() => {
    if (session_.interaction === interaction && session_.voice === "listening") onRelease();
  }, MAX_RECORDING_MS);
}

function onRelease() {
  if (session_.voice !== "listening") return;
  clearTimeout(session_.recordingTimer);
  setVoice("processing");
  engine.webContents.send("record:stop");
}

function onCancel() {
  if (session_.voice !== "listening") return;
  cancelCurrent();
  engine.webContents.send("record:cancel");
  setVoice("idle");
}

async function onRecording({ audio, durationMs }) {
  const interaction = session_.interaction;
  if (durationMs < MIN_RECORDING_MS) {
    setVoice("idle", { text: "" });
    return;
  }
  const controller = new AbortController();
  session_.abort = controller;
  const stale = () => interaction !== session_.interaction;
  try {
    const transcript = await ai.transcribe(Buffer.from(audio), settings, controller.signal);
    if (stale()) return;
    if (!transcript) {
      setVoice("idle", { text: "i didn't catch that. hold ctrl + alt and try again.", holdMs: 3500 });
      return;
    }
    console.log("You said:", transcript);
    if (await handleJournalVoice(transcript, interaction)) return;
    const captures = await captureAllScreens();
    if (stale()) return;
    const reply = await ai.chat(captures, session_.history, transcript, settings, controller.signal);
    if (stale()) return;
    const parsed = parsePointTag(reply);
    session_.history.push({ user: transcript, assistant: parsed.spokenText });
    session_.history = session_.history.slice(-HISTORY_TURNS);
    if (parsed.point) pointAt(parsed, captures);
    respond(parsed.spokenText || "done.", interaction);
  } catch (error) {
    if (stale() || error.name === "AbortError") return;
    showError(error instanceof ai.ProviderError ? error.message : `Something went wrong: ${error.message}`);
  } finally {
    if (session_.abort === controller) session_.abort = null;
  }
}

// "note: ..." saves to the journal; "what did I do today?" answers from it.
const NOTE_PHRASE = /^(?:note|journal|log|remember(?: that)?)\b[\s,:.-]*(.+)$/i;
const TODAY_PHRASE = /\b(what (?:did|have) i (?:do|done|been doing|work(?:ed)? on)|summar(?:y|ise|ize) (?:of )?(?:my|today)|how (?:was|did) my day)\b/i;

async function handleJournalVoice(transcript, interaction) {
  if (!journal?.canRecord()) return false;
  const note = transcript.match(NOTE_PHRASE);
  if (note && note[1].trim().length > 2) {
    journal.addNote(note[1].trim());
    respond("noted. it's in your journal.", interaction);
    return true;
  }
  if (TODAY_PHRASE.test(transcript)) {
    const answer = await journal.answerToday(transcript);
    if (interaction !== session_.interaction) return true;
    respond(answer || "i don't have anything for today yet.", interaction);
    return true;
  }
  return false;
}

function pointAt(parsed, captures) {
  const capture = pickCapture(captures, parsed.screenNumber);
  if (!capture) return;
  const target = screenshotPointToScreen(parsed.point, capture);
  const cursor = screen.getCursorScreenPoint();
  session_.pointingDisplayId = capture.display.id;
  for (const display of screen.getAllDisplays()) {
    const win = overlays.get(display.id);
    if (!win || win.isDestroyed()) continue;
    if (display.id !== capture.display.id) {
      win.webContents.send("fly", { away: true });
      continue;
    }
    const { x, y, width, height } = display.bounds;
    // If the mouse is on another screen, start from the nearest edge.
    const from = { x: Math.min(Math.max(cursor.x - x, 0), width), y: Math.min(Math.max(cursor.y - y, 0), height) };
    win.webContents.send("fly", { x: target.x - x, y: target.y - y, label: parsed.label, from });
  }
  console.log(`Pointing at ${parsed.label || "element"} (${target.x}, ${target.y})`);
}

// Shows the reply, speaks it if enabled, then returns to idle.
function respond(text, interaction) {
  const readingMs = Math.min(15000, 2500 + text.length * 55);
  if (!settings.speak) {
    setVoice("idle", { text, holdMs: readingMs });
    session_.idleTimer = setTimeout(flyHome, readingMs);
    return;
  }
  setVoice("responding", { text });
  engine.webContents.send("speak", { text, voiceName: settings.voiceName });
  // If speech never reports back, don't get stuck.
  session_.idleTimer = setTimeout(() => finishSpeaking(interaction), readingMs + 8000);
}

function finishSpeaking(interaction) {
  if (interaction !== session_.interaction || session_.voice !== "responding") return;
  clearTimeout(session_.idleTimer);
  setVoice("idle");
  session_.idleTimer = setTimeout(() => {
    if (interaction !== session_.interaction) return;
    toOverlays("state", { voice: "idle", text: "" });
    flyHome();
  }, 2500);
}

// ---- tray -------------------------------------------------------------------
function updateTray() {
  if (!tray) return;
  const busy = { listening: "Listening…", processing: "Thinking…", responding: "Talking…" }[session_.voice];
  const journalState = journal?.canRecord() ? (journal.status().paused ? " · journal paused" : " · journal on") : "";
  tray.setToolTip(busy ? `Compass Buddy: ${busy}` : `Compass Buddy${journalState}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: settingsStore.isReady(settings) ? pushToTalk.label() : "Add your API keys to start", enabled: false },
    { type: "separator" },
    {
      label: "Keep buddy next to cursor", type: "checkbox", checked: Boolean(settings.showBuddy),
      click: async (item) => {
        await settingsStore.save({ showBuddy: item.checked });
        settings = settingsStore.load();
        toOverlays("visible", buddyVisible());
      },
    },
    { type: "separator" },
    { label: "Journal…", click: openJournal },
    ...(journal?.canRecord() ? [
      journal.status().paused
        ? { label: "Resume journal", click: () => { journal.resume(); updateTray(); } }
        : { label: "Pause journal for 1 hour", click: () => { journal.pause(60); updateTray(); } },
    ] : []),
    { type: "separator" },
    { label: "Start a new conversation", click: () => { session_.history = []; } },
    { label: "Settings…", click: openSettings },
    { type: "separator" },
    { label: "Quit Compass Buddy", click: () => app.quit() },
  ]));
}

// ---- IPC ----------------------------------------------------------------------
function wireIpc() {
  ipcMain.on("engine:record:done", (_event, payload) => onRecording(payload));
  ipcMain.on("engine:record:error", (_event, message) => showError(message));
  ipcMain.on("engine:level", (_event, level) => toOverlays("level", level));
  ipcMain.on("engine:speak:end", () => finishSpeaking(session_.interaction));
  ipcMain.on("engine:speak:start", () => {});

  ipcMain.handle("settings:load", () => ({ ...settingsStore.publicView(), defaultJournalDir: journal.directory() }));
  ipcMain.handle("settings:openJournal", () => openJournal());
  ipcMain.handle("settings:save", async (_event, changes) => {
    const view = await settingsStore.save(changes || {});
    settings = settingsStore.load();
    pushToTalk.start(settings.hotkeyMode);
    journal.sync();
    if (settings.journalEnabled && !journal.store.hasVault()) openJournal(); // needs a password first
    toOverlays("visible", buddyVisible());
    updateTray();
    return view;
  });
  ipcMain.handle("settings:test", () => ai.testSetup(settingsStore.load()));
  ipcMain.handle("settings:voices", () => new Promise((resolve) => {
    const done = (_event, voices) => { clearTimeout(timer); resolve(voices || []); };
    const timer = setTimeout(() => { ipcMain.removeListener("engine:voices", done); resolve([]); }, 3000);
    ipcMain.once("engine:voices", done);
    engine.webContents.send("voices:get");
  }));
  ipcMain.handle("settings:preview", (_event, voiceName) => {
    engine.webContents.send("speak", { text: "hi! hold control and alt, ask me anything, and i'll show you where to click.", voiceName });
  });
  ipcMain.handle("journal:status", () => journal.status());
  ipcMain.handle("journal:create", (_event, password) => { journal.create(password); updateTray(); });
  ipcMain.handle("journal:enable", async () => {
    await settingsStore.save({ journalEnabled: true });
    settings = settingsStore.load();
    journal.sync();
    updateTray();
  });
  ipcMain.handle("journal:unlock", (_event, password) => journal.unlock(password));
  ipcMain.handle("journal:lock", () => journal.lock());
  ipcMain.handle("journal:days", () => journal.days());
  ipcMain.handle("journal:day", (_event, day) => journal.day(day));
  ipcMain.handle("journal:summarize", (_event, day) => journal.summarize(day));
  ipcMain.handle("journal:password", (_event, oldPassword, newPassword) => journal.changePassword(oldPassword, newPassword));
  ipcMain.handle("journal:export", async (event, day) => {
    const { markdown } = journal.day(day);
    const owner = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showSaveDialog(owner, {
      title: "Export journal day (unencrypted)",
      defaultPath: path.join(app.getPath("documents"), `journal-${day}.md`),
      filters: [{ name: "Markdown", extensions: ["md"] }],
    });
    if (result.canceled || !result.filePath) return "";
    fs.writeFileSync(result.filePath, markdown);
    return result.filePath;
  });
  ipcMain.handle("settings:journalDir", async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(owner, { title: "Choose the journal folder", properties: ["openDirectory", "createDirectory"] });
    return result.canceled ? "" : result.filePaths[0];
  });
  ipcMain.handle("settings:open", (_event, url) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
}

// ---- app lifecycle --------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", openSettings);
  app.setAppUserModelId("in.openlake.compass.buddy");

  app.whenReady().then(async () => {
    await settingsStore.init();
    settings = settingsStore.load();
    // Allow the hidden engine window to use the microphone.
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === "media"));
    session.defaultSession.setPermissionCheckHandler((_contents, permission) => permission === "media");

    journal = new Journal(() => settings);
    wireIpc();
    createEngine();
    syncOverlays();
    screen.on("display-added", syncOverlays);
    screen.on("display-removed", syncOverlays);
    screen.on("display-metrics-changed", syncOverlays);
    startCursorTracking();

    pushToTalk.on("press", onPress);
    pushToTalk.on("release", onRelease);
    pushToTalk.on("cancel", onCancel);
    pushToTalk.start(settings.hotkeyMode);

    tray = new Tray(nativeImage.createFromPath(asset("icon-32.png")).resize({ width: 16, height: 16 }));
    tray.on("click", openSettings);
    journal.sync();
    updateTray();

    if (!settingsStore.isReady(settings)) {
      openSettings();
    } else {
      // No window opens on a normal start, so say hello next to the cursor.
      setTimeout(() => {
        toOverlays("state", { voice: "idle", text: `compass buddy is running. ${pushToTalk.label().toLowerCase()}.`, holdMs: 4500 });
      }, 1200);
      tray.displayBalloon?.({ title: "Compass Buddy is running", content: `${pushToTalk.label()}. It lives here in the tray.`, iconType: "info" });
    }
  });

  // A tray app keeps running with no windows open.
  app.on("window-all-closed", () => {});
  app.on("will-quit", () => {
    clearInterval(cursorTimer);
    pushToTalk.stop();
    journal?.stop(); // writes the segment that was in progress
  });
}
