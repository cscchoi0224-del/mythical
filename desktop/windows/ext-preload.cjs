(function () {
  const { ipcRenderer } = require("electron");

  function install() {
    const chromeApi = window.chrome;
    if (!chromeApi || !chromeApi.tabs || chromeApi.tabs.__myth) return false;
    const query = chromeApi.tabs.query.bind(chromeApi.tabs);
    chromeApi.tabs.query = (info, callback) => {
      const wantsActive = !info || info.active || info.currentWindow || info.lastFocusedWindow;
      const pending = (async () => {
        if (!wantsActive) return await new Promise((resolve) => query(info, resolve));
        const tab = await ipcRenderer.invoke("browser:activeTab");
        if (tab && tab.url) return [tab];
        return await new Promise((resolve) => query(info, resolve));
      })();
      if (typeof callback === "function") pending.then(callback).catch(() => callback([]));
      return pending;
    };
    chromeApi.tabs.__myth = true;
    return true;
  }

  if (!install()) {
    const timer = setInterval(() => {
      if (install()) clearInterval(timer);
    }, 10);
    window.addEventListener("DOMContentLoaded", () => {
      install();
      clearInterval(timer);
    });
    setTimeout(() => clearInterval(timer), 1500);
  }
})();
