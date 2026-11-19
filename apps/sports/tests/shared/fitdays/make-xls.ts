/**
 * Test helper: writes a minimal legacy Excel file (OLE2 container + BIFF8 workbook) with one sheet whose
 * cells are all text (SST + LABELSST), like the Fitdays export. The SST is split into CONTINUE records
 * when it exceeds the 8224-byte record limit, exercising the reader's continuation handling.
 * Synthetic data only — never the owner's export.
 */
const MAX_REC = 8224;
const ENDOFCHAIN = -2;
const FREESECT = -1;
const FATSECT = -3;

class Bytes {
  parts: number[] = [];
  u8(v: number) { this.parts.push(v & 0xff); return this; }
  u16(v: number) { return this.u8(v).u8(v >> 8); }
  u32(v: number) { return this.u16(v & 0xffff).u16((v >>> 16) & 0xffff); }
  i32(v: number) { return this.u32(v >>> 0); }
  bytes(b: ArrayLike<number>) { for (let i = 0; i < b.length; i++) this.parts.push(b[i]!); return this; }
  get length() { return this.parts.length; }
  out() { return Uint8Array.from(this.parts); }
}

const utf16 = (s: string) => { const b = new Bytes(); for (const ch of s) { const c = ch.charCodeAt(0); b.u16(c); } return b.parts; };

function record(id: number, data: number[]): number[] {
  return new Bytes().u16(id).u16(data.length).bytes(data).parts;
}

/** SST split into SST + CONTINUE records (strings stored as UTF-16, flag 0x01). */
function sstRecords(strings: string[], total: number): number[] {
  const records: number[][] = [];
  let cur = new Bytes().u32(total).u32(strings.length).parts;
  let id = 0x00fc;
  const flush = () => { records.push(record(id, cur)); id = 0x003c; cur = []; };
  for (const s of strings) {
    if (cur.length + 3 > MAX_REC) flush();
    cur.push(...new Bytes().u16(s.length).u8(0x01).parts);
    let chars = utf16(s);
    while (chars.length) {
      const room = Math.floor((MAX_REC - cur.length) / 2) * 2;
      if (room <= 0) { flush(); cur.push(0x01); continue; }
      cur.push(...chars.slice(0, room));
      chars = chars.slice(room);
      if (chars.length) { flush(); cur.push(0x01); }
    }
  }
  flush();
  return records.flat();
}

/**
 * `mini: true` keeps a small workbook (< 4096 bytes) in the mini stream, as Excel writers do for tiny files:
 * 64-byte mini sectors inside the root entry's chain, indexed by the mini FAT.
 */
export function makeXls(rows: string[][], { mini = false }: { mini?: boolean } = {}): Uint8Array {
  const strings: string[] = [];
  const index = new Map<string, number>();
  let total = 0;
  const cells: number[] = [];
  rows.forEach((row, r) =>
    row.forEach((text, c) => {
      if (!index.has(text)) { index.set(text, strings.length); strings.push(text); }
      total++;
      cells.push(...record(0x00fd, new Bytes().u16(r).u16(c).u16(0).u32(index.get(text)!).parts));
    }),
  );
  const bof = (dt: number) => record(0x0809, new Bytes().u16(0x0600).u16(dt).u16(0).u16(0).u32(0).u32(0).parts);
  const eof = record(0x000a, []);
  const wb = new Bytes().bytes([...bof(0x0005), ...sstRecords(strings, total), ...eof, ...bof(0x0010), ...cells, ...eof]);
  if (mini && wb.length >= 4096) throw new Error('workbook too large for the mini stream');
  if (!mini) while (wb.length < 4096) wb.u8(0); // stay above the mini-stream cutoff: regular sectors only
  const stream = wb.out();

  // Regular-sector payload: the workbook itself, or (mini) the root container holding 64-byte mini sectors.
  const miniSectors = mini ? Math.ceil(stream.length / 64) : 0;
  // Mini sectors are stored in reverse order, so only a reader that follows the mini FAT gets the bytes right.
  const payload = new Bytes();
  if (mini) for (let slot = 0; slot < miniSectors; slot++) {
    const chunk = Array.from(stream.subarray((miniSectors - 1 - slot) * 64, (miniSectors - slot) * 64));
    payload.bytes(chunk).bytes(new Array(64 - chunk.length).fill(0));
  }
  else payload.bytes(stream);
  const payloadLength = payload.length;
  while (payload.length % 512) payload.u8(0);
  const dataSectors = payload.length / 512;
  const miniFatSectors = mini ? Math.ceil(miniSectors / 128) : 0;
  const miniFat = new Bytes();
  for (let s = 0; s < miniFatSectors * 128; s++) miniFat.i32(s < miniSectors ? (s === 0 ? ENDOFCHAIN : s - 1) : FREESECT);

  const used = dataSectors + miniFatSectors + 1;
  let fatSectors = 1;
  while (fatSectors * 128 < used + fatSectors) fatSectors++;
  const firstMiniFat = mini ? dataSectors : ENDOFCHAIN;
  const dirSector = dataSectors + miniFatSectors;
  const firstFat = dirSector + 1;
  const totalSectors = firstFat + fatSectors;

  const header = new Bytes()
    .bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    .bytes(new Array(16).fill(0))
    .u16(0x3e).u16(3).u16(0xfffe).u16(9).u16(6)
    .bytes(new Array(6).fill(0))
    .u32(0).u32(fatSectors).i32(dirSector).u32(0).u32(4096).i32(firstMiniFat).u32(miniFatSectors).i32(ENDOFCHAIN).u32(0);
  for (let i = 0; i < 109; i++) header.i32(i < fatSectors ? firstFat + i : FREESECT);

  const entry = (name: string, type: number, child: number, start: number, size: number) => {
    const e = new Bytes();
    const n = utf16(name);
    e.bytes(n).bytes(new Array(64 - n.length).fill(0)).u16(name ? n.length + 2 : 0).u8(type).u8(1).i32(-1).i32(-1).i32(child);
    e.bytes(new Array(16).fill(0)).u32(0).bytes(new Array(16).fill(0)).i32(start).u32(size).u32(0);
    return e.parts;
  };
  const dir = new Bytes()
    .bytes(mini ? entry('Root Entry', 5, 1, 0, payloadLength) : entry('Root Entry', 5, 1, ENDOFCHAIN, 0))
    .bytes(entry('Workbook', 2, -1, mini ? miniSectors - 1 : 0, stream.length));
  while (dir.length < 512) dir.bytes(entry('', 0, -1, FREESECT, 0));

  const fat = new Bytes();
  for (let s = 0; s < fatSectors * 128; s++) {
    if (s < dataSectors) fat.i32(s === dataSectors - 1 ? ENDOFCHAIN : s + 1);
    else if (s < dirSector) fat.i32(s === dirSector - 1 ? ENDOFCHAIN : s + 1);
    else if (s === dirSector) fat.i32(ENDOFCHAIN);
    else if (s < totalSectors) fat.i32(FATSECT);
    else fat.i32(FREESECT);
  }
  return new Bytes().bytes(header.parts).bytes(payload.parts).bytes(miniFat.parts).bytes(dir.parts).bytes(fat.parts).out();
}

/** Header row of the Fitdays export (43 columns, original spelling, including the double space). */
export const FITDAYS_HEADER = [
  'Data', 'Peso', 'IMC', 'Gordura corporal', 'Gordura subcutânea', 'Frequência cardíaca', 'Índice de coração', 'Gordura visceral',
  'Água corporal', 'Massa Musc.  Esquelética', 'Massa Muscular', 'Massa Óssea', 'Proteína', 'TMB', 'Idade Metabólica', 'Massa gorda',
  'Teor de umidade', 'Músculo esquelético', 'Taxa muscular', 'Massa protéica', 'Obesidade', 'Massa Livre de Gordura', 'ASMI',
  'Pontuação corporal', 'Peso-alvo recomendado', 'Controle de peso', 'Controle de gordura', 'Controle muscular',
  ...['Right Arm', 'Left Arm', 'Trunk', 'Right Leg', 'Left Leg'].map((p) => `${p}-Análise de gordura segmentar`),
  ...['Right Arm', 'Left Arm', 'Trunk', 'Right Leg', 'Left Leg'].map((p) => `${p}-Equilíbrio muscular`),
  ...['Right Arm', 'Left Arm', 'Trunk', 'Right Leg', 'Left Leg'].map((p) => `${p}-Impedância bioelétrica`),
];

/** An old-style row (2020): only the basic fields, the rest '- -'. Invented values. */
export function oldRow(date: string, weight: string, fat: string): string[] {
  const r = new Array(FITDAYS_HEADER.length).fill('- -');
  Object.assign(r, { 0: date, 1: `${weight}kg`, 2: '27.7', 3: `${fat}%`, 4: '12.9%', 7: '12.0', 8: '49.8%', 9: '55.8%', 10: '63.1kg', 11: '3.5kg', 12: '27.1%', 13: '1902.0kcal', 14: '39.0' });
  return r;
}

/** A full modern row (segments, ranges, score). Invented values. */
export function fullRow(date: string): string[] {
  return [
    date, '71.0(56.0-75.7)kg', '23.7', '8.8%', '6.3%', '- -', '- -', '1.0', '66.8%', '52.0%', '60.3(44.8-55.9)kg', '4.3(3.2-4.0)kg', '18.2%',
    '1767.0kcal', '43.0', '6.2(7.9-15.8)kg', '47.4(35.2-43.9)kg', '36.9(28.2-34.4)kg', '85.0%', '12.9(9.6-12.0)kg', '107', '64.8kg',
    '9.7kg/m²', '85.0', '74.6kg', '3.6kg', '3.6kg', '0.0kg',
    '0.1kg/19.4%/Baixo', '0.1kg/19.1%/Baixo', '3.8kg/90.0%/Padrão', '1.2kg/72.5%/Baixo', '1.2kg/72.3%/Baixo',
    '3.8kg/121.6%/Alto', '3.8kg/123.6%/Alto', '28.2kg/113.6%/Alto', '10.6kg/122.6%/Alto', '10.6kg/122.5%/Alto',
    '260.3/227.6', '241.7/207.8', '15.1/8.0', '272.2/235.2', '274.5/237.1',
  ];
}
