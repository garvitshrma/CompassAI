const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("journalApi", {
  status: () => ipcRenderer.invoke("journal:status"),
  create: (password) => ipcRenderer.invoke("journal:create", password),
  unlock: (password) => ipcRenderer.invoke("journal:unlock", password),
  lock: () => ipcRenderer.invoke("journal:lock"),
  days: () => ipcRenderer.invoke("journal:days"),
  day: (day) => ipcRenderer.invoke("journal:day", day),
  summarize: (day) => ipcRenderer.invoke("journal:summarize", day),
  exportDay: (day) => ipcRenderer.invoke("journal:export", day),
  changePassword: (oldPassword, newPassword) => ipcRenderer.invoke("journal:password", oldPassword, newPassword),
  enable: () => ipcRenderer.invoke("journal:enable"),
});
