const { parentPort, workerData } = require("node:worker_threads");
const fs = require("node:fs");
const crypto = require("node:crypto");

function blockSize(size) {
  let block = 0x40000;
  while (size / block > 0x200 && block < 0x200000) block <<= 1;
  return block;
}

function finish(gcid) {
  parentPort.postMessage({ gcid });
}

const filePath = String(workerData.filePath || "");
const stat = fs.statSync(filePath);
if (!stat.isFile()) throw new Error("不是檔案。");
const size = stat.size;
if (!size) {
  finish(crypto.createHash("sha1").update(Buffer.alloc(0)).digest("hex"));
  return;
}
const block = blockSize(size);
const parts = [];
const fd = fs.openSync(filePath, "r");
const buf = Buffer.allocUnsafe(block);
let offset = 0;
let last = 0;
try {
  while (offset < size) {
    const n = fs.readSync(fd, buf, 0, Math.min(block, size - offset), offset);
    if (!n) break;
    parts.push(crypto.createHash("sha1").update(buf.subarray(0, n)).digest());
    offset += n;
    const ratio = Math.min(1, offset / size);
    if (ratio - last >= 0.02 || ratio === 1) {
      last = ratio;
      parentPort.postMessage({ progress: ratio });
    }
  }
} finally {
  fs.closeSync(fd);
}
finish(crypto.createHash("sha1").update(Buffer.concat(parts)).digest("hex"));
