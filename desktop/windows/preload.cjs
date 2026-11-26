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
