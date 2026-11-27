const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pianxia", {
  desktop: true,
  play: (body) => ipcRenderer.invoke("pianxia:play", body),
  playFile: (body) => ipcRenderer.invoke("pianxia:play-file", body),
  playLocalStart: (body) => ipcRenderer.invoke("pianxia:play-local-start", body),
  playLocalChunk: (body) => ipcRenderer.invoke("pianxia:play-local-chunk", body),
  playLocalFinish: (body) => ipcRenderer.invoke("pianxia:play-local-finish", body),
  setHome: (url) => ipcRenderer.invoke("pianxia:home", url),
  update: (body) => ipcRenderer.invoke("pianxia:update", body),
  browserState: () => ipcRenderer.invoke("browser:state"),
  browserChrome: (height, dock) => ipcRenderer.invoke("browser:chrome", height, dock),
  browserNew: (url) => ipcRenderer.invoke("browser:new", url || ""),
  browserApp: (realm) => ipcRenderer.invoke("browser:app", realm),
  browserSelect: (id) => ipcRenderer.invoke("browser:select", id),
  browserClose: (id) => ipcRenderer.invoke("browser:close", id),
  browserGo: (url) => ipcRenderer.invoke("browser:navigate", url),
  browserOpen: (url) => ipcRenderer.invoke("browser:open", url),
  browserBack: () => ipcRenderer.invoke("browser:back"),
  browserForward: () => ipcRenderer.invoke("browser:forward"),
  browserReload: () => ipcRenderer.invoke("browser:reload"),
  browserSave: () => ipcRenderer.invoke("browser:save"),
  browserSettings: () => ipcRenderer.invoke("browser:settings"),
  closeSettings: () => ipcRenderer.invoke("browser:settingsClose"),
  search: () => ipcRenderer.invoke("browser:searchGet"),
  setSearch: (engine) => ipcRenderer.invoke("browser:search", engine),
  browserAdblock: (enabled) => ipcRenderer.invoke("browser:adblock", enabled),
  reportDock: (cards) => ipcRenderer.send("browser:dock-report", cards),
  dockCancel: (id) => ipcRenderer.invoke("browser:cancelDock", id),
  grabChunk: (id, offset, length) => ipcRenderer.invoke("pianxia:grab-chunk", id, offset, length),
  grabDrop: (id) => ipcRenderer.invoke("pianxia:grab-drop", id),
  onDock: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("browser:dock", listener);
    return () => ipcRenderer.removeListener("browser:dock", listener);
  },
  onBrowserState: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("browser:state", listener);
    return () => ipcRenderer.removeListener("browser:state", listener);
  },
  pickFolder: () => ipcRenderer.invoke("pianxia:pick-folder"),
  download: (body) => ipcRenderer.invoke("pianxia:download", body),
  cancelDownload: (id) => ipcRenderer.invoke("pianxia:download-cancel", id),
  listDir: (body) => ipcRenderer.invoke("pianxia:list-dir", body),
  mkdir: (body) => ipcRenderer.invoke("pianxia:mkdir", body),
  thumbs: (body) => ipcRenderer.invoke("pianxia:thumbs", body),
  onThumb: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("pianxia:thumb", listener);
    return () => ipcRenderer.removeListener("pianxia:thumb", listener);
  },
  onDownload: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("pianxia:download-progress", listener);
    return () => ipcRenderer.removeListener("pianxia:download-progress", listener);
  },
});
