/**
 * Minimal reader for OLE2 / Compound File Binary containers (the wrapper of legacy .xls files).
 * Supports the FAT (with DIFAT), the directory and the mini stream.
 */
export const OLE2_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

export function isOle2(bytes: Uint8Array): boolean {
  return bytes.length >= 512 && OLE2_SIGNATURE.every((b, i) => bytes[i] === b);
}

const ENDOFCHAIN = -2;

export function readStream(bytes: Uint8Array, names: string[]): Uint8Array | null {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o: number) => dv.getUint16(o, true);
  const i32 = (o: number) => dv.getInt32(o, true);
  const secSize = 1 << u16(30);
  const miniSize = 1 << u16(32);
  const cutoff = dv.getUint32(56, true);
  const sec = (n: number) => 512 + n * secSize;
  const inFile = (n: number) => n >= 0 && sec(n) + secSize <= bytes.length;

  const fatSecs: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = i32(76 + i * 4);
    if (s >= 0) fatSecs.push(s);
  }
  for (let d = i32(68), guard = 0; d >= 0 && inFile(d) && guard < 10_000; guard++) {
    for (let i = 0; i < secSize / 4 - 1; i++) {
      const s = i32(sec(d) + i * 4);
      if (s >= 0) fatSecs.push(s);
    }
    d = i32(sec(d) + secSize - 4);
  }
  const fat: number[] = [];
  for (const s of fatSecs) {
    if (!inFile(s)) continue;
    for (let i = 0; i < secSize / 4; i++) fat.push(i32(sec(s) + i * 4));
  }

  const chain = (start: number, table: number[]) => {
    const out: number[] = [];
    const seen = new Set<number>();
    for (let s = start; s >= 0 && !seen.has(s) && s < table.length + 1; s = table[s] ?? ENDOFCHAIN) {
      seen.add(s);
      out.push(s);
    }
    return out;
  };
  const readChain = (start: number) => {
    const secs = chain(start, fat).filter(inFile);
    const out = new Uint8Array(secs.length * secSize);
    secs.forEach((s, i) => out.set(bytes.subarray(sec(s), sec(s) + secSize), i * secSize));
    return out;
  };

  const dir = readChain(i32(48));
  const ddv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  let rootStart = ENDOFCHAIN;
  let found: { start: number; size: number } | null = null;
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const nameLen = ddv.getUint16(o + 64, true);
    const type = dir[o + 66];
    const name = new TextDecoder('utf-16le').decode(dir.subarray(o, o + Math.max(0, Math.min(64, nameLen) - 2)));
    if (type === 5) rootStart = ddv.getInt32(o + 116, true);
    if (type === 2 && names.includes(name)) found = { start: ddv.getInt32(o + 116, true), size: ddv.getUint32(o + 120, true) };
  }
  if (!found) return null;
  if (found.size >= cutoff) return readChain(found.start).subarray(0, found.size);

  // Small stream: lives in the mini stream (inside the root entry's chain), indexed by the mini FAT.
  const miniFatBytes = readChain(i32(60));
  const mdv = new DataView(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.byteLength);
  const miniFat: number[] = [];
  for (let o = 0; o + 4 <= miniFatBytes.length; o += 4) miniFat.push(mdv.getInt32(o, true));
  const container = readChain(rootStart);
  const secs = chain(found.start, miniFat);
  const out = new Uint8Array(secs.length * miniSize);
  secs.forEach((s, i) => out.set(container.subarray(s * miniSize, (s + 1) * miniSize), i * miniSize));
  return out.subarray(0, found.size);
}
