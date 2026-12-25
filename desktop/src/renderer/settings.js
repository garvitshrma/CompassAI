const form = document.getElementById("form");
const status = document.getElementById("status");
const provider = document.getElementById("chatProvider");
let current = null;
let pickedJournalDir = null;

function setStatus(text, kind = "") {
  status.textContent = text;
  status.className = kind;
}

function fill(view) {
  current = view;
  provider.replaceChildren(...Object.entries(view.providers).map(([id, item]) => new Option(item.label, id)));
  provider.value = view.chatProvider;
  for (const name of ["chatModel", "chatBaseUrl", "sttModel", "sttBaseUrl", "hotkeyMode"]) form[name].value = view[name] || "";
  form.speak.checked = view.speak;
  form.journalEnabled.checked = view.journalEnabled;
  form.journalDescribe.checked = view.journalDescribe;
  form.journalPrivate.value = view.journalPrivate || "";
  form.journalSummaryTime.value = view.journalSummaryTime || "22:00";
  document.getElementById("journalDir").value = view.journalDir || view.defaultJournalDir || "";
  form.showBuddy.checked = view.showBuddy;
  form.chatKey.value = "";
  form.sttKey.value = "";
  form.chatKey.placeholder = view.hasChatKey ? "Saved. Type to replace it." : "Paste your key";
  form.sttKey.placeholder = view.hasSttKey ? "Saved. Type to replace it." : "Paste your key";
  updateProviderLink();
  document.getElementById("chatAdvanced").open = view.chatProvider === "custom";
}

function updateProviderLink() {
  const item = current.providers[provider.value];
  const link = document.getElementById("chatKeyLink");
  link.hidden = !item.keyUrl;
  link.dataset.open = item.keyUrl;
}

provider.addEventListener("change", () => {
  const item = current.providers[provider.value];
  form.chatModel.value = item.model;
  form.chatBaseUrl.value = item.baseUrl;
  document.getElementById("chatAdvanced").open = provider.value === "custom";
  updateProviderLink();
});

document.addEventListener("click", (event) => {
  const url = event.target.closest("[data-open]")?.dataset.open;
  if (url) window.settingsApi.open(url);
});

async function loadVoices() {
  const voices = await window.settingsApi.voices();
  const select = form.voiceName;
  select.replaceChildren(new Option("Automatic (best English voice)", ""),
    ...voices.map((voice) => new Option(`${voice.name}${voice.local ? "" : " (online)"}`, voice.name)));
  select.value = current?.voiceName || "";
}

document.getElementById("preview").addEventListener("click", () => window.settingsApi.preview(form.voiceName.value));

function changes() {
  return {
    chatProvider: provider.value,
    chatModel: form.chatModel.value.trim(),
    chatBaseUrl: form.chatBaseUrl.value.trim(),
    chatKey: form.chatKey.value,
    sttModel: form.sttModel.value.trim(),
    sttBaseUrl: form.sttBaseUrl.value.trim(),
    sttKey: form.sttKey.value,
    speak: form.speak.checked,
    voiceName: form.voiceName.value,
    hotkeyMode: form.hotkeyMode.value,
    showBuddy: form.showBuddy.checked,
    journalEnabled: form.journalEnabled.checked,
    journalDescribe: form.journalDescribe.checked,
    journalPrivate: form.journalPrivate.value,
    journalSummaryTime: form.journalSummaryTime.value || "22:00",
    journalDir: pickedJournalDir ?? current.journalDir ?? "",
  };
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const view = await window.settingsApi.save(changes());
  fill(view);
  form.voiceName.value = view.voiceName || "";
  const ready = view.hasChatKey && view.hasSttKey;
  setStatus(ready ? "Saved. Hold Ctrl + Alt and ask something." : "Saved. Add both API keys to start.", ready ? "ok" : "");
});

document.getElementById("test").addEventListener("click", async () => {
  await window.settingsApi.save(changes());
  setStatus("Testing…");
  const results = await window.settingsApi.test();
  const problems = [results.stt, results.chat].filter((result) => result !== "ok");
  setStatus(problems.length ? problems.join(" ") : "Both services work.", problems.length ? "error" : "ok");
});

document.getElementById("journalDirPick").addEventListener("click", async () => {
  const folder = await window.settingsApi.pickJournalDir();
  if (folder) {
    pickedJournalDir = folder;
    document.getElementById("journalDir").value = folder;
  }
});
document.getElementById("openJournal").addEventListener("click", () => window.settingsApi.openJournal());

window.settingsApi.load().then(async (view) => {
  fill(view);
  await loadVoices();
  if (!view.hasChatKey || !view.hasSttKey) setStatus("Add your two API keys to get started.");
});
