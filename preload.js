const { contextBridge, ipcRenderer } = require("electron");
const call = name => (...args) => ipcRenderer.invoke(name, ...args);
contextBridge.exposeInMainWorld("api", Object.fromEntries(["settings", "choose", "setup", "now", "refresh", "signIn", "signOut"].map(n => [n, call(n)])));
