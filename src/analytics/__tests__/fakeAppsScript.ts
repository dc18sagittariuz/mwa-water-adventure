/** Google Sheet และบริการของ Apps Script จำลองในหน่วยความจำ ให้ทดสอบ doPost/doGet ใน Code.gs ตัวจริงได้ */
type Cell = unknown;
class Sheet {
  cells: Cell[][] = [];
  formats: string[][] = [];
  maxRows = 3; // เล็กไว้เพื่อทดสอบการเพิ่มแถว
  getLastRow() { return this.cells.length; }
  getMaxRows() { return this.maxRows; }
  insertRowsAfter(_: number, n: number) { this.maxRows += n; }
  setFrozenRows() { /* ไม่ใช้ */ }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.cells.length), 9); }
  getRange(r: number, c: number, nr = 1, nc = 1) {
    if (r + nr - 1 > this.maxRows) throw new Error('out of bounds');
    const range = {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => this.cells[r - 1 + i]?.[c - 1 + j] ?? '')),
      setValues: (v: Cell[][]) => {
        v.forEach((row, i) => row.forEach((x, j) => {
          const text = this.formats[r - 1 + i]?.[c - 1 + j] === '@';
          // ชีทจริงแปลงข้อความที่เป็นตัวเลขเป็นตัวเลข ยกเว้นเซลล์รูปแบบข้อความ
          (this.cells[r - 1 + i] ??= [])[c - 1 + j] = !text && typeof x === 'string' && /^\d+$/.test(x) ? Number(x) : x;
        }));
        return range;
      },
      setNumberFormats: (v: string[][]) => { v.forEach((row, i) => row.forEach((x, j) => { (this.formats[r - 1 + i] ??= [])[c - 1 + j] = x; })); return range; },
      setFontWeight: () => range,
    };
    return range;
  }
}

export function fakeAppsScript(code: string, adminKey = 'secret') {
  const sheets: Record<string, Sheet> = {};
  const props: Record<string, string> = { ADMIN_KEY: adminKey };
  const cache: Record<string, string> = {};
  const ss = { getSheetByName: (n: string) => sheets[n] ?? null, insertSheet: (n: string) => (sheets[n] = new Sheet()) };
  const env = {
    SpreadsheetApp: { getActive: () => ss, flush: () => undefined },
    LockService: { getScriptLock: () => ({ waitLock: () => undefined, releaseLock: () => undefined }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: (k: string) => cache[k] ?? null, put: (k: string, v: string) => { cache[k] = v; }, remove: (k: string) => { delete cache[k]; } }) },
    Utilities: { sleep: () => undefined, getUuid: () => crypto.randomUUID() },
    ContentService: { MimeType: { JSON: 'json', JAVASCRIPT: 'js' }, createTextOutput: (text: string) => ({ text, setMimeType() { return this; } }) },
  };
  // eslint-disable-next-line no-new-func
  const gs = new Function(...Object.keys(env), `${code}\nreturn { doPost, doGet };`)(...Object.values(env)) as { doPost: (e: unknown) => { text: string }; doGet: (e: unknown) => { text: string } };
  return {
    sheets,
    postRaw: (contents: string, parameter: Record<string, string> = {}) => gs.doPost({ postData: { contents }, parameter }).text,
    getRaw: (parameter: Record<string, string>) => gs.doGet({ parameter }).text,
    post(body: unknown) { return JSON.parse(this.postRaw(JSON.stringify(body))); },
    get(parameter: Record<string, string>) { return JSON.parse(this.getRaw(parameter)); },
  };
}
