// Settings live in %APPDATA%\Compass Buddy\settings.json. API keys are
// encrypted with Electron's safeStorage (Windows DPAPI: only your Windows
// account can decrypt them) and never sent to the renderer windows.
const fs = require("node:fs");
const path = require("node:path");
const { app, safeStorage } = require("electron");

const PROVIDERS = {
  gemini: {
    label: "Google Gemini (free API key)",
    kind: "openai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.6-flash",
    keyUrl: "https://aistudio.google.com/apikey",
  },
  anthropic: {
    label: "Anthropic Claude",
    kind: "anthropic",
    baseUrl: "https://api.anthropic.com",
    model: "claude-sonnet-5-6",
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
  custom: {
    label: "Other OpenAI-compatible API (needs a vision model)",
    kind: "openai",
    baseUrl: "",
    model: "",
    keyUrl: "",
  },
};

const DEFAULTS = {
  chatProvider: "gemini",
  chatBaseUrl: PROVIDERS.gemini.baseUrl,
  chatModel: PROVIDERS.gemini.model,
  sttBaseUrl: "https://api.groq.com/openai/v1",
  sttModel: "whisper-large-v3-turbo",
  speak: true,
  voiceName: "",
  hotkeyMode: "hold", // "hold" = hold Ctrl+Alt; "toggle" = press Ctrl+Alt+Space to start/stop
  showBuddy: true,
  // Journal: off until you set a password in the Journal window.
  journalEnabled: false,
  journalDescribe: true, // describe screenshots with the AI model (off = window titles only, nothing sent)
  journalPrivate: "", // extra apps or words to never record, one per line
  journalSummaryTime: "22:00",
  journalMaxPerDay: 150,
  journalDir: "",
};

const SECRET_FIELDS = ["chatKey", "sttKey"];

function file() {
  return path.join(app.getPath("userData"), "settings.json");
}

function readRaw() {
  try {
    return JSON.parse(fs.readFileSync(file(), "utf8"));
  } catch {
    return {};
  }
}

// Decrypted keys are kept in memory after init(), so load() can stay sync.
const secretCache = { chatKey: "", sttKey: "" };

async function encrypt(value) {
  if (!value) return "";
  if (await safeStorage.isAsyncEncryptionAvailable()) {
    return "enc:" + (await safeStorage.encryptStringAsync(value)).toString("base64");
  }
  return "plain:" + value;
}

async function decrypt(value) {
  if (!value) return { text: "", reEncrypt: false };
  try {
    if (value.startsWith("enc:")) {
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(Buffer.from(value.slice(4), "base64"));
      return { text: result, reEncrypt: shouldReEncrypt };
    }
    if (value.startsWith("plain:")) return { text: value.slice(6), reEncrypt: false };
  } catch {
    // Unreadable (for example, settings copied from another Windows account).
  }
  return { text: "", reEncrypt: false };
}

// Call once after app.whenReady().
async function init() {
  const raw = readRaw();
  let changed = false;
  for (const field of SECRET_FIELDS) {
    const { text, reEncrypt } = await decrypt(raw[field]);
    secretCache[field] = text;
    if (reEncrypt && text) { raw[field] = await encrypt(text); changed = true; }
  }
  if (changed) writeRaw(raw);
}

function writeRaw(raw) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(raw, null, 2));
}

// Full settings with decrypted keys, for the main process only.
function load() {
  return { ...DEFAULTS, ...readRaw(), ...secretCache };
}

// What the settings window may see: everything except the keys themselves.
function publicView() {
  const settings = load();
  const view = { ...settings, providers: PROVIDERS };
  for (const field of SECRET_FIELDS) {
    view[`has${field[0].toUpperCase()}${field.slice(1)}`] = Boolean(settings[field]);
    delete view[field];
  }
  return view;
}

// Saves allowed fields. A key left blank keeps the saved key.
async function save(changes) {
  const raw = readRaw();
  const next = { ...raw };
  for (const key of Object.keys(DEFAULTS)) {
    if (changes[key] !== undefined) next[key] = changes[key];
  }
  if (next.chatProvider && !PROVIDERS[next.chatProvider]) next.chatProvider = "gemini";
  for (const field of SECRET_FIELDS) {
    if (typeof changes[field] === "string" && changes[field].trim()) {
      secretCache[field] = changes[field].trim();
      next[field] = await encrypt(secretCache[field]);
    }
    if (changes[`clear_${field}`]) { secretCache[field] = ""; next[field] = ""; }
  }
  writeRaw(next);
  return publicView();
}

function isReady(settings = load()) {
  return Boolean(settings.chatKey && settings.sttKey && settings.chatBaseUrl && settings.chatModel);
}

module.exports = { PROVIDERS, init, load, publicView, save, isReady };
