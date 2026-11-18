/**
 * Minimal BIFF8 (Excel 97-2003) reader: returns the first worksheet as a grid of strings.
 * Handles SST (+ CONTINUE, with the per-fragment compression flag), LABELSST, LABEL, NUMBER, RK and MULRK.
 */
const BOF = 0x0809;
const EOF = 0x000a;
const SST = 0x00fc;
const CONTINUE = 0x003c;
const LABELSST = 0x00fd;
const LABEL = 0x0204;
const NUMBER = 0x0203;
const RK = 0x027e;
const MULRK = 0x00bd;

interface Rec {
  id: number;
  data: Uint8Array;
}

function records(w: Uint8Array): Rec[] {
  const out: Rec[] = [];
  const dv = new DataView(w.buffer, w.byteOffset, w.byteLength);
  for (let o = 0; o + 4 <= w.length; ) {
    const id = dv.getUint16(o, true);
    const len = dv.getUint16(o + 2, true);
    if (id === 0 && len === 0) break; // padding after the last EOF
    out.push({ id, data: w.subarray(o + 4, Math.min(w.length, o + 4 + len)) });
    o += 4 + len;
  }
  return out;
}

const latin1 = new TextDecoder('latin1');
const utf16 = new TextDecoder('utf-16le');

/** Reads the SST, whose strings may continue across CONTINUE records. */
function readSst(parts: Uint8Array[]): string[] {
  let pi = 0;
  let buf = parts[0]!;
  let o = 8;
  const total = new DataView(buf.buffer, buf.byteOffset).getUint32(4, true);
  const next = () => {
    buf = parts[++pi]!;
    o = 0;
  };
  const u8 = () => {
    if (o >= buf.length) next();
    return buf[o++]!;
  };
  const u16 = () => u8() | (u8() << 8);
  const u32 = () => (u16() | (u16() << 16)) >>> 0;
  const skip = (n: number) => {
    while (n > 0) {
      if (o >= buf.length) next();
      const k = Math.min(n, buf.length - o);
      o += k;
      n -= k;
    }
  };
  const out: string[] = [];
  for (let k = 0; k < total && buf; k++) {
    let cch = u16();
    let flags = u8();
    const runs = flags & 0x08 ? u16() : 0;
    const ext = flags & 0x04 ? u32() : 0;
    let s = '';
    while (cch > 0) {
      if (o >= buf.length) {
        next();
        flags = (flags & ~1) | (buf[o++]! & 1); // a string continued in a CONTINUE restarts with its own flag byte
      }
      const wide = flags & 1;
      const n = Math.min(cch, Math.floor((buf.length - o) / (wide ? 2 : 1)));
      s += (wide ? utf16 : latin1).decode(buf.subarray(o, o + n * (wide ? 2 : 1)));
      o += n * (wide ? 2 : 1);
      cch -= n;
      if (n === 0 && cch > 0) o = buf.length; // defensive: odd byte left at the end of a fragment
    }
    skip(runs * 4 + ext);
    out.push(s);
  }
  return out;
}

function rkValue(rk: number): number {
  const v = rk & 0x02 ? rk >> 2 : (() => {
    const b = new DataView(new ArrayBuffer(8));
    b.setUint32(4, rk & 0xfffffffc, true);
    return b.getFloat64(0, true);
  })();
  return rk & 0x01 ? v / 100 : v;
}

export function readFirstSheet(workbook: Uint8Array): string[][] {
  const recs = records(workbook);
  let sst: string[] = [];
  const grid: string[][] = [];
  const put = (r: number, c: number, v: string) => ((grid[r] ??= [])[c] = v);
  let sheets = 0;
  for (let i = 0; i < recs.length; i++) {
    const { id, data } = recs[i]!;
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (id === BOF && data.length >= 4 && dv.getUint16(2, true) === 0x0010) sheets++;
    else if (id === EOF && sheets === 1) break;
    else if (id === SST) {
      const parts = [data];
      while (recs[i + 1]?.id === CONTINUE) parts.push(recs[++i]!.data);
      sst = readSst(parts);
    } else if (sheets === 1 && data.length >= 6) {
      const r = dv.getUint16(0, true);
      const c = dv.getUint16(2, true);
      if (id === LABELSST && data.length >= 10) put(r, c, sst[dv.getUint32(6, true)] ?? '');
      else if (id === NUMBER && data.length >= 14) put(r, c, String(dv.getFloat64(6, true)));
      else if (id === RK && data.length >= 10) put(r, c, String(rkValue(dv.getUint32(6, true))));
      else if (id === MULRK) {
        const last = dv.getUint16(data.length - 2, true);
        for (let k = 0; c + k <= last; k++) put(r, c + k, String(rkValue(dv.getUint32(6 + k * 6, true))));
      } else if (id === LABEL && data.length >= 9) {
        const cch = dv.getUint16(6, true);
        const wide = data[8]! & 1;
        put(r, c, (wide ? utf16 : latin1).decode(data.subarray(9, 9 + cch * (wide ? 2 : 1))));
      }
    }
  }
  return Array.from(grid, (row) => Array.from(row ?? [], (v) => v ?? ''));
}
