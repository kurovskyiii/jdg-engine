// Private fixtures (a copy of the real archive): JDG_FIXTURES=<dir> with corpus.json, audit.json, plan.csv, book.json, engine.json, jdg.env.
import fs from 'node:fs';
import path from 'node:path';

export const FIXTURES = process.env.JDG_FIXTURES ? path.resolve(process.env.JDG_FIXTURES) : null;
export const skip = FIXTURES ? false : 'JDG_FIXTURES is not set';

export const fixture = name => path.join(FIXTURES, name);
export const readJson = name => JSON.parse(fs.readFileSync(fixture(name), 'utf8'));

export function readEnv(file) {
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map(line => /^\s*(JDG_\w+)\s*=\s*(.*?)\s*$/.exec(line))
      .filter(Boolean)
      .map(([, k, v]) => [k, v]),
  );
}

/** PDF creation dates (D:YYYYMMDD…) by path: the date of documents whose text has none. */
export function fallbackDates() {
  const dates = {};
  for (const a of readJson('audit.json')) {
    const m = /D:(20\d\d)(\d\d)(\d\d)/.exec(a.cdate || '');
    if (m) dates[a.file] = `${m[1]}-${m[2]}-${m[3]}`;
  }
  return dates;
}

export function corpusDocs(rows, folderHint) {
  const dates = fallbackDates();
  return rows.map(r => ({
    id: r.path,
    name: path.basename(r.path),
    ext: r.ext,
    text: r.text || '',
    sha256: r.sha256,
    folderHint: folderHint || path.dirname(r.path),
    fallbackDate: dates[r.path] || r.mtime || null,
  }));
}

const PLAN_COLUMNS = ['old', 'new', 'rule', 'date', 'period', 'amount', 'currency', 'confidence', 'notes'];
const cell = v => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

export const planCsv = plan =>
  [PLAN_COLUMNS.join(',')]
    .concat(plan.map(p => PLAN_COLUMNS.map(c => cell(c === 'notes' ? (p.notes || []).join('; ') : p[c])).join(',')))
    .join('\n');

export function readCsv(text) {
  const rows = [];
  let row = [],
    cur = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  const head = rows.shift();
  return rows.map(r => Object.fromEntries(head.map((c, i) => [c, r[i]])));
}
