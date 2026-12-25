const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("engine", {
  on(channel, handler) {
    const allowed = ["record:start", "record:stop", "record:cancel", "speak", "speak:stop", "voices:get"];
    if (!allowed.includes(channel)) return;
    ipcRenderer.on(channel, (_event, payload) => handler(payload));
  },
  send(channel, payload) {
    const allowed = ["record:done", "record:error", "level", "speak:start", "speak:end", "voices"];
    if (allowed.includes(channel)) ipcRenderer.send(`engine:${channel}`, payload);
  },
});
