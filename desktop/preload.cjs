const { contextBridge, ipcRenderer } = require("electron");
const bridge = { platform: process.platform };
for (const channel of [
  "version",
  "checkUpdate",
  "downloadUpdate",
  "load",
  "save",
  "run",
  "status",
  "login",
  "open",
  "shareEvent",
  "copyEvent",
  "mail",
  "cancel",
  "orcid",
  "profile",
  "photo",
  "rankEvents",
  "eventFacts",
  "exchange",
  "refreshTrip",
  "refreshEvents",
  "theme",
  "export",
])
  bridge[channel] = (...args) => ipcRenderer.invoke(channel, ...args);
bridge.progress = (cb) =>
  ipcRenderer.on("progress", (_, message) => cb(message));
contextBridge.exposeInMainWorld("atlas", bridge);
