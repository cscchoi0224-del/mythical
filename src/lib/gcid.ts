export function gcidBlockSize(size: number) {
  let block = 0x40000;
  while (size / block > 0x200 && block < 0x200000) block <<= 1;
  return block;
}

async function sha1(bytes: BufferSource) {
  return new Uint8Array(await crypto.subtle.digest("SHA-1", bytes));
}

function hex(bytes: Uint8Array) {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

export async function gcidOf(file: Blob, onProgress?: (ratio: number) => void) {
  const size = file.size;
  if (!size) return hex(await sha1(new Uint8Array()));
  const block = gcidBlockSize(size);
  const parts: Uint8Array[] = [];
  for (let offset = 0; offset < size; offset += block) {
    const slice = await file.slice(offset, Math.min(size, offset + block)).arrayBuffer();
    parts.push(await sha1(slice));
    onProgress?.(Math.min(1, (offset + slice.byteLength) / size));
  }
  const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return hex(await sha1(joined));
}
