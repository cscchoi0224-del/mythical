const path = require("node:path");
const { Worker } = require("node:worker_threads");

function gcidFile(filePath, { signal, onProgress } = {}) {
  const resolved = path.resolve(String(filePath || ""));
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, "gcid-worker.cjs"), { workerData: { filePath: resolved } });
    let settled = false;
    const done = (error, gcid) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", cancel);
      if (error) reject(error);
      else resolve(gcid);
    };
    const cancel = () => {
      worker.terminate().catch(() => undefined);
      done(new Error("canceled"));
    };
    if (signal?.aborted) {
      cancel();
      return;
    }
    signal?.addEventListener("abort", cancel, { once: true });
    worker.on("message", (msg) => {
      if (typeof msg?.progress === "number") onProgress?.(msg.progress);
      if (msg?.gcid) done(null, msg.gcid);
    });
    worker.on("error", (error) => done(error));
    worker.on("exit", (code) => {
      if (!settled) done(new Error(code ? "canceled" : "GCID 沒有完成。"));
    });
  });
}

module.exports = { gcidFile };
