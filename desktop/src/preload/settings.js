const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("settingsApi", {
  load: () => ipcRenderer.invoke("settings:load"),
  save: (changes) => ipcRenderer.invoke("settings:save", changes),
  test: () => ipcRenderer.invoke("settings:test"),
  voices: () => ipcRenderer.invoke("settings:voices"),
  preview: (voiceName) => ipcRenderer.invoke("settings:preview", voiceName),
  open: (url) => ipcRenderer.invoke("settings:open", url),
  pickJournalDir: () => ipcRenderer.invoke("settings:journalDir"),
  openJournal: () => ipcRenderer.invoke("settings:openJournal"),
});
