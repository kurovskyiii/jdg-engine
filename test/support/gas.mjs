// In-memory Google Apps Script services: enough of DriveApp, SpreadsheetApp and friends to run the engine
// end-to-end in Node. Formatting calls are accepted only if they are real Apps Script method names.

import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';

process.env.TZ = 'Europe/Warsaw';

const FORMAT_METHODS = new Set([
  'setFontSize',
  'setFontWeight',
  'setFontColor',
  'setBackground',
  'setBackgrounds',
  'setNumberFormat',
  'setHorizontalAlignment',
  'setVerticalAlignment',
  'setBorder',
  'applyRowBanding',
  'createFilter',
]);

function toBytes(x) {
  return Array.from(Buffer.from(x)).map(b => (b > 127 ? b - 256 : b));
}
function fromBytes(a) {
  return Buffer.from(a.map(b => b & 0xff));
}

class Blob {
  constructor(data, type, name) {
    this.buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data));
    this.type = type || 'application/octet-stream';
    this.name = name || '';
  }
  getBytes() {
    return toBytes(this.buf);
  }
  getDataAsString() {
    return this.buf.toString('utf8');
  }
  getContentType() {
    return this.type;
  }
  getName() {
    return this.name;
  }
}

export function createGas({ now, book, drive = {} }) {
  const NOW = new Date(now).getTime();
  class FakeDate extends Date {
    constructor(...a) {
      if (a.length) super(...a);
      else super(NOW);
    }
    static now() {
      return NOW;
    }
  }

  let seq = 0;
  const id = p => p + ++seq;
  const files = new Map(),
    folders = new Map(),
    docs = new Map();
  const mails = [],
    logs = [],
    triggers = [],
    props = {};

  /* ---------- Drive ---------- */
  class Iter {
    constructor(a) {
      this.a = a.slice();
    }
    hasNext() {
      return this.a.length > 0;
    }
    next() {
      return this.a.shift();
    }
  }
  class File {
    constructor(name, content, parent, opts = {}) {
      this.id = opts.id || id('file');
      this.name = name;
      this.content = content;
      this.parent = parent;
      this.trashed = false;
      this.created = new FakeDate(opts.created || NOW);
      this.type = opts.type || 'application/pdf';
      files.set(this.id, this);
    }
    getId() {
      return this.id;
    }
    getName() {
      return this.name;
    }
    setName(n) {
      this.name = n;
      return this;
    }
    getUrl() {
      return `https://drive/${this.id}`;
    }
    getDateCreated() {
      return this.created;
    }
    getBlob() {
      return new Blob(this.content, this.type, this.name);
    }
    moveTo(f) {
      this.parent = f;
      return this;
    }
    setTrashed(v) {
      this.trashed = v;
      return this;
    }
  }
  class Folder {
    constructor(name, parent) {
      this.id = id('folder');
      this.name = name;
      this.parent = parent;
      this.trashed = false;
      folders.set(this.id, this);
    }
    getId() {
      return this.id;
    }
    getName() {
      return this.name;
    }
    getUrl() {
      return `https://drive/${this.id}`;
    }
    kids() {
      return [...folders.values()].filter(f => f.parent === this && !f.trashed);
    }
    getFolders() {
      return new Iter(this.kids());
    }
    getFoldersByName(n) {
      return new Iter(this.kids().filter(f => f.name === n));
    }
    getFiles() {
      return new Iter([...files.values()].filter(f => f.parent === this && !f.trashed));
    }
    getFilesByName(n) {
      return new Iter([...files.values()].filter(f => f.parent === this && !f.trashed && f.name === n));
    }
    createFolder(n) {
      return new Folder(n, this);
    }
    setTrashed(v) {
      this.trashed = v;
      return this;
    }
  }
  const myDrive = new Folder('My Drive', null);
  const DriveApp = {
    getRootFolder: () => myDrive,
    getFolderById: i => {
      if (!folders.has(i)) throw new Error(`no folder ${i}`);
      return folders.get(i);
    },
    getFileById: i => {
      if (!files.has(i)) throw new Error(`no file ${i}`);
      return files.get(i);
    },
  };
  function folderAt(path) {
    let f = myDrive;
    for (const part of path.split('/').filter(Boolean)) f = f.kids().find(k => k.name === part) || new Folder(part, f);
    return f;
  }

  /* ---------- Sheets ---------- */
  const A1 = s => {
    const m = /^([A-Z]+):([A-Z]+)$/.exec(s);
    const col = c => c.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    return { c1: col(m[1]), c2: col(m[2]) };
  };
  class Range {
    constructor(sheet, r, c, nr, nc) {
      Object.assign(this, { sheet, r, c, nr, nc });
    }
    getValues() {
      const g = this.sheet.grid;
      const out = [];
      for (let i = 0; i < this.nr; i++) {
        const row = [];
        for (let j = 0; j < this.nc; j++) {
          const v = (g[this.r - 1 + i] || [])[this.c - 1 + j];
          row.push(v === undefined || v === null ? '' : v);
        }
        out.push(row);
      }
      return out;
    }
    getValue() {
      return this.getValues()[0][0];
    }
    setValues(v) {
      if (v.length !== this.nr || v.some(r => r.length !== this.nc))
        throw new Error(`setValues size ${v.length}x${v[0]?.length} vs ${this.nr}x${this.nc}`);
      v.forEach((row, i) => {
        row.forEach((x, j) => {
          this.sheet.put(this.r + i, this.c + j, x);
        });
      });
      return this;
    }
    setValue(x) {
      this.sheet.put(this.r, this.c, x);
      return this;
    }
    setRichTextValues(v) {
      return this.setValues(v.map(r => r.map(x => x.text)));
    }
    sort(spec) {
      const rows = this.getValues(),
        specs = Array.isArray(spec) ? spec : [spec];
      const key = v => (v instanceof Date ? v.getTime() : v);
      rows.sort((a, b) => {
        for (const s of specs) {
          const k = s.column - this.c,
            x = key(a[k]),
            y = key(b[k]);
          if (x < y) return s.ascending ? -1 : 1;
          if (x > y) return s.ascending ? 1 : -1;
        }
        return 0;
      });
      return this.setValues(rows);
    }
  }
  for (const m of FORMAT_METHODS)
    Range.prototype[m] = function () {
      return this;
    };

  class Sheet {
    constructor(name, grid) {
      this.name = name;
      this.grid = grid || [];
      this.id = ++seq;
    }
    put(r, c, v) {
      while (this.grid.length < r) this.grid.push([]);
      const row = this.grid[r - 1];
      while (row.length < c) row.push('');
      row[c - 1] = v;
    }
    getName() {
      return this.name;
    }
    getSheetId() {
      return this.id;
    }
    getLastRow() {
      for (let i = this.grid.length; i > 0; i--) if (this.grid[i - 1].some(v => v !== '' && v != null)) return i;
      return 0;
    }
    getLastColumn() {
      return this.grid.reduce((m, r) => {
        for (let j = r.length; j > 0; j--) if (r[j - 1] !== '' && r[j - 1] != null) return Math.max(m, j);
        return m;
      }, 0);
    }
    getRange(a, b, nr, nc) {
      if (typeof a === 'string') {
        const { c1, c2 } = A1(a);
        return new Range(this, 1, c1, Math.max(this.getLastRow(), 1), c2 - c1 + 1);
      }
      return new Range(this, a, b, nr || 1, nc || 1);
    }
    getDataRange() {
      return new Range(this, 1, 1, Math.max(this.getLastRow(), 1), Math.max(this.getLastColumn(), 1));
    }
    appendRow(v) {
      const r = this.getLastRow() + 1;
      v.forEach((x, j) => {
        this.put(r, j + 1, x);
      });
      return this;
    }
    deleteRows(start, n) {
      this.grid.splice(start - 1, n);
    }
    clear() {
      this.grid = [];
      this.charts = [];
      return this;
    }
    getBandings() {
      return [];
    }
    getCharts() {
      return this.charts || [];
    }
    removeChart() {}
    insertChart(c) {
      this.charts = this.charts || [];
      this.charts.push(c);
    }
    newChart() {
      const b = new Proxy({}, { get: (_t, k) => (k === 'build' ? () => ({ chart: true }) : () => b) });
      return b;
    }
    getFilter() {
      return null;
    }
    clearConditionalFormatRules() {}
    hideColumns() {}
    setColumnWidth() {}
    setFrozenRows() {}
    setFrozenColumns() {}
    values() {
      return this.grid.slice(0, this.getLastRow()).map(r => r.slice());
    }
  }
  class Spreadsheet {
    constructor(name) {
      this.name = name;
      this.id = id('ss');
      this.sheets = [];
      this.locale = 'en_GB';
      this.tz = 'Europe/Warsaw';
    }
    getId() {
      return this.id;
    }
    getUrl() {
      return `https://sheets/${this.id}`;
    }
    getSheetByName(n) {
      return this.sheets.find(s => s.name === n) || null;
    }
    insertSheet(n) {
      const s = new Sheet(n || `Sheet${this.sheets.length + 1}`);
      this.sheets.push(s);
      return s;
    }
    getSheets() {
      return this.sheets.slice();
    }
    deleteSheet(s) {
      this.sheets = this.sheets.filter(x => x !== s);
    }
    getSpreadsheetLocale() {
      return this.locale;
    }
    setSpreadsheetLocale(l) {
      this.locale = l;
    }
    getSpreadsheetTimeZone() {
      return this.tz;
    }
    setSpreadsheetTimeZone(t) {
      this.tz = t;
    }
    setActiveSheet(s) {
      this.active = s;
    }
    moveActiveSheet(_i) {
      this.sheets = [this.active].concat(this.sheets.filter(s => s !== this.active));
    }
  }
  const books = new Map();
  const SpreadsheetApp = {
    openById: i => books.get(i),
    open: f => books.get(f.bookId),
    create: n => {
      const ss = new Spreadsheet(n);
      ss.insertSheet('Sheet1');
      books.set(ss.id, ss);
      const f = new File(n, '', myDrive, { id: ss.id });
      f.bookId = ss.id;
      return ss;
    },
    newRichTextValue: () => {
      const v = {
        text: '',
        setText(t) {
          v.text = t;
          return v;
        },
        setLinkUrl() {
          return v;
        },
        build() {
          return v;
        },
      };
      return v;
    },
    BandingTheme: { LIGHT_GREY: 'LIGHT_GREY' },
    BorderStyle: { SOLID: 'SOLID' },
  };

  /* ---------- the rest ---------- */
  const _pad = n => String(n).padStart(2, '0');
  const Utilities = {
    formatDate(d, tz, fmt) {
      const p = Object.fromEntries(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: tz,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        })
          .formatToParts(d)
          .map(x => [x.type, x.value]),
      );
      return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
    },
    computeDigest: (_alg, bytes) => toBytes(crypto.createHash('sha256').update(fromBytes(bytes)).digest()),
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    newBlob: (s, type, name) => new Blob(s, type, name),
    unzip: () => [],
  };
  const UrlFetchApp = {
    fetch(_url, opt) {
      const raw = fromBytes(opt.payload).toString('utf8');
      const body = raw
        .split('\r\n\r\n')
        .slice(2)
        .join('\r\n\r\n')
        .replace(/\r\n--jdg\d+--$/, '');
      const did = id('doc');
      docs.set(did, body);
      files.set(did, new File('ocr', '', myDrive, { id: did }));
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ id: did }) };
    },
    fetchAll(reqs) {
      return reqs.map(r => {
        const fid = /files\/([^?]+)/.exec(r.url)[1],
          m = drive.meta?.[fid],
          f = files.get(fid);
        const body = m || (f && { sha256Checksum: crypto.createHash('sha256').update(f.getBlob().buf).digest('hex'), trashed: f.trashed });
        return { getResponseCode: () => (body ? 200 : 404), getContentText: () => JSON.stringify(body || {}) };
      });
    },
  };
  const DocumentApp = { openById: i => ({ getBody: () => ({ getText: () => docs.get(i) }) }) };
  class TriggerBuilder {
    constructor(fn) {
      this.fn = fn;
      this.spec = '';
    }
    timeBased() {
      return this;
    }
    everyMinutes(n) {
      this.spec = `every ${n}m`;
      return this;
    }
    onMonthDay(d) {
      this.spec = `day ${d}`;
      return this;
    }
    atHour(h) {
      this.spec += ` ${h}h`;
      return this;
    }
    inTimezone() {
      return this;
    }
    create() {
      triggers.push(`${this.fn} ${this.spec}`);
    }
  }
  const ScriptApp = {
    getOAuthToken: () => 'tok',
    getProjectTriggers: () => triggers.slice(),
    deleteTrigger: t => triggers.splice(triggers.indexOf(t), 1),
    newTrigger: fn => new TriggerBuilder(fn),
  };

  const ctx = {
    console,
    Date: FakeDate,
    DriveApp,
    SpreadsheetApp,
    Utilities,
    UrlFetchApp,
    DocumentApp,
    ScriptApp,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => props[k] || null,
        setProperty: (k, v) => {
          props[k] = v;
        },
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    MailApp: { sendEmail: (to, subject, body) => mails.push({ to, subject, body }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }) },
    Logger: { log: (...a) => logs.push(a.join(' ')) },
    Charts: { Position: { TOP: 'TOP' } },
  };
  vm.createContext(ctx);

  /* ---------- fixture ---------- */
  const root = folderAt('JDG');
  props.ROOT_ID = root.id;
  for (const p of ['_Inbox/_Unsorted', '_System', 'Periods']) folderAt(`JDG/${p}`);
  if (book) {
    const ss = new Spreadsheet('JDG Index');
    books.set(ss.id, ss);
    props.INDEX_ID = ss.id;
    for (const [name, rows] of Object.entries(book))
      ss.sheets.push(
        new Sheet(
          name,
          rows.map(r => r.map(v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v) ? new FakeDate(v) : v))),
        ),
      );
  }
  return {
    ctx,
    mails,
    logs,
    triggers,
    files,
    folderAt,
    File,
    load(paths) {
      for (const p of paths) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
      return this;
    },
    run(fn) {
      return vm.runInContext(`${fn}()`, ctx);
    },
    book() {
      return books.get(props.INDEX_ID);
    },
    sheet(name) {
      const s = books.get(props.INDEX_ID).getSheetByName(name);
      return s ? s.values() : null;
    },
    path(f) {
      const parts = [];
      for (let x = f.parent; x && x !== myDrive; x = x.parent) parts.unshift(x.name);
      return `${parts.join('/')}/${f.name}`;
    },
  };
}
