function decode(buf: Uint8Array, at: number): [unknown, number] {
  const b = buf[at];
  if (b === 0x69) {
    let i = at + 1;
    let sign = 1;
    if (buf[i] === 0x2d) {
      sign = -1;
      i += 1;
    }
    let n = 0;
    while (buf[i] !== 0x65) {
      const digit = buf[i] - 48;
      if (digit < 0 || digit > 9) throw new Error("整數不正確");
      n = n * 10 + digit;
      i += 1;
    }
    return [sign * n, i + 1];
  }
  if (b === 0x6c) {
    const list: unknown[] = [];
    let i = at + 1;
    while (buf[i] !== 0x65) {
      const [value, next] = decode(buf, i);
      list.push(value);
      i = next;
    }
    return [list, i + 1];
  }
  if (b === 0x64) {
    const dict = new Map<string, unknown>();
    let i = at + 1;
    while (buf[i] !== 0x65) {
      const [key, keyEnd] = decode(buf, i);
      if (!(key instanceof Uint8Array)) throw new Error("鍵不正確");
      const [value, valueEnd] = decode(buf, keyEnd);
      dict.set(new TextDecoder().decode(key), value);
      i = valueEnd;
    }
    return [dict, i + 1];
  }
  if (b === undefined || b < 0x30 || b > 0x39) throw new Error("不是 torrent");
  let i = at;
  let len = 0;
  while (buf[i] !== 0x3a) {
    const digit = buf[i] - 48;
    if (digit < 0 || digit > 9) throw new Error("長度不正確");
    len = len * 10 + digit;
    i += 1;
  }
  const start = i + 1;
  return [buf.subarray(start, start + len), start + len];
}

function textOf(value: unknown) {
  return value instanceof Uint8Array ? new TextDecoder().decode(value) : "";
}

export async function magnetFromTorrent(bytes: Uint8Array) {
  if (bytes[0] !== 0x64) return null;
  let info: Uint8Array | null = null;
  let name = "";
  const trackers: string[] = [];
  let i = 1;
  while (i < bytes.length && bytes[i] !== 0x65) {
    const [key, keyEnd] = decode(bytes, i);
    if (!(key instanceof Uint8Array)) return null;
    const label = new TextDecoder().decode(key);
    const [value, valueEnd] = decode(bytes, keyEnd);
    if (label === "info") {
      info = bytes.subarray(keyEnd, valueEnd);
      if (value instanceof Map) name = textOf(value.get("name"));
    } else if (label === "announce") {
      const tracker = textOf(value);
      if (tracker) trackers.push(tracker);
    } else if (label === "announce-list" && Array.isArray(value)) {
      for (const row of value) {
        const list = Array.isArray(row) ? row : [row];
        for (const item of list) {
          const tracker = textOf(item);
          if (tracker) trackers.push(tracker);
        }
      }
    }
    i = valueEnd;
  }
  if (!info?.byteLength) return null;
  const copy = new Uint8Array(info.byteLength);
  copy.set(info);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", copy));
  const hash = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const title = name || "torrent";
  const extra = [...new Set(trackers)].slice(0, 8).map((tracker) => `&tr=${encodeURIComponent(tracker)}`).join("");
  return { name: title, magnet: `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(title)}${extra}` };
}
