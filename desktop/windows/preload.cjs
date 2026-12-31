const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pianxia", {
  desktop: true,
  play: (body) => ipcRenderer.invoke("pianxia:play", body),
  playMore: (body) => ipcRenderer.invoke("pianxia:play-more", body),
  warm: (body) => ipcRenderer.invoke("pianxia:warm", body),
  setVolume: (value) => ipcRenderer.invoke("pianxia:volume", value),
  playEmbed: (body) => ipcRenderer.invoke("pianxia:play-embed", body),
  placeEmbed: (rect) => ipcRenderer.invoke("pianxia:embed-rect", rect),
  closeEmbed: () => ipcRenderer.invoke("pianxia:embed-close"),
  embedStatus: () => ipcRenderer.invoke("pianxia:embed-status"),
  embedKey: (key) => ipcRenderer.invoke("pianxia:embed-key", key),
  embedSeek: (seconds) => ipcRenderer.invoke("pianxia:embed-seek", seconds),
  onEmbedEnd: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = () => callback();
    ipcRenderer.on("pianxia:embed-end", listener);
    return () => ipcRenderer.removeListener("pianxia:embed-end", listener);
  },
  playFile: (body) => ipcRenderer.invoke("pianxia:play-file", body),
  playLocalStart: (body) => ipcRenderer.invoke("pianxia:play-local-start", body),
  playLocalChunk: (body) => ipcRenderer.invoke("pianxia:play-local-chunk", body),
  playLocalFinish: (body) => ipcRenderer.invoke("pianxia:play-local-finish", body),
  setHome: (url) => ipcRenderer.invoke("pianxia:home", url),
  link: () => ipcRenderer.invoke("pianxia:link"),
  useLocal: () => ipcRenderer.invoke("pianxia:use-local"),
  openGrokTunnel: () => ipcRenderer.invoke("pianxia:grok-tunnel"),
  mobileStatus: () => ipcRenderer.invoke("pianxia:mobile-status"),
  mobileSet: (patch) => ipcRenderer.invoke("pianxia:mobile-set", patch),
  mobilePairTicket: () => ipcRenderer.invoke("pianxia:mobile-pair-ticket"),
  mobileRevoke: (body) => ipcRenderer.invoke("pianxia:mobile-revoke", body),
  mobileSyncPush: (patch) => ipcRenderer.invoke("pianxia:mobile-sync-push", patch),
  mobileFirewallAllow: () => ipcRenderer.invoke("pianxia:mobile-firewall"),
  mobileTunnelReconnect: () => ipcRenderer.invoke("pianxia:mobile-tunnel-reconnect"),
  mediaFallback: (url) => ipcRenderer.invoke("pianxia:media-fallback", url),
  localPlayUrl: (filePath) => ipcRenderer.invoke("pianxia:local-play", filePath),
  saveQueue: (cards) => ipcRenderer.invoke("pianxia:queue-save", cards),
  loadQueue: () => ipcRenderer.invoke("pianxia:queue-load"),
  update: (body) => ipcRenderer.invoke("pianxia:update", body),
  browserState: () => ipcRenderer.invoke("browser:state"),
  browserChrome: (height, dock) => ipcRenderer.invoke("browser:chrome", height, dock),
  browserNew: (url) => ipcRenderer.invoke("browser:new", url || ""),
  browserApp: (realm) => ipcRenderer.invoke("browser:app", realm),
  browserSelect: (id) => ipcRenderer.invoke("browser:select", id),
  browserClose: (id) => ipcRenderer.invoke("browser:close", id),
  browserReorder: (ids) => ipcRenderer.invoke("browser:reorder", ids),
  browserGo: (url) => ipcRenderer.invoke("browser:navigate", url),
  browserOpen: (url) => ipcRenderer.invoke("browser:open", url),
  browserBack: () => ipcRenderer.invoke("browser:back"),
  browserForward: () => ipcRenderer.invoke("browser:forward"),
  browserReload: () => ipcRenderer.invoke("browser:reload"),
  browserSave: () => ipcRenderer.invoke("browser:save"),
  browserSaveMagnet: (url) => ipcRenderer.invoke("browser:saveMagnet", url),
  browserDismissMagnet: (url) => ipcRenderer.invoke("browser:dismissMagnet", url),
  browserSettings: (tab) => ipcRenderer.invoke("browser:settings", tab),
  browserExtensions: () => ipcRenderer.invoke("browser:extensions"),
  browserExtensionsOpen: () => ipcRenderer.invoke("browser:extensionsOpen"),
  browserExtensionSet: (id, enabled) => ipcRenderer.invoke("browser:extensionSet", id, enabled),
  browserExtensionAdd: () => ipcRenderer.invoke("browser:extensionAdd"),
  browserExtensionPopup: (id) => ipcRenderer.invoke("browser:extensionPopup", id),
  closeSettings: () => ipcRenderer.invoke("browser:settingsClose"),
  search: () => ipcRenderer.invoke("browser:searchGet"),
  setSearch: (engine) => ipcRenderer.invoke("browser:search", engine),
  reportDock: (cards) => ipcRenderer.send("browser:dock-report", cards),
  dockCancel: (id) => ipcRenderer.invoke("browser:cancelDock", id),
  onDock: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("browser:dock", listener);
    return () => ipcRenderer.removeListener("browser:dock", listener);
  },
  onMagnetAsk: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("browser:magnet-ask", listener);
    return () => ipcRenderer.removeListener("browser:magnet-ask", listener);
  },
  onExtensions: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("browser:extensions", listener);
    return () => ipcRenderer.removeListener("browser:extensions", listener);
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
  gcid: (body) => ipcRenderer.invoke("pianxia:gcid", body),
  cancelGcid: (id) => ipcRenderer.invoke("pianxia:gcid-cancel", id),
  onlineCatalog: () => ipcRenderer.invoke("pianxia:online"),
  onlineMore: () => ipcRenderer.invoke("pianxia:online-more"),
  onlineResolve: (href) => ipcRenderer.invoke("pianxia:online-resolve", href),
  discoverPage: (body) => ipcRenderer.invoke("pianxia:discover-page", body),
  ltxLinks: (code) => ipcRenderer.invoke("pianxia:ltx", code),
  onOnline: (callback) => {
    const listener = (_event, files) => callback(files);
    ipcRenderer.on("pianxia:online-update", listener);
    return () => ipcRenderer.removeListener("pianxia:online-update", listener);
  },
  image: (body) => ipcRenderer.invoke("pianxia:image", body),
  mkdir: (body) => ipcRenderer.invoke("pianxia:mkdir", body),
  thumbs: (body) => ipcRenderer.invoke("pianxia:thumbs", body),
  frame: (body) => ipcRenderer.invoke("pianxia:frame", body),
  preview: (body) => ipcRenderer.invoke("pianxia:preview", body),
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
  onGcid: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("pianxia:gcid-progress", listener);
    return () => ipcRenderer.removeListener("pianxia:gcid-progress", listener);
  },
});
