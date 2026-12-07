// Runs a built Code.gs through the Apps Script emulator and returns what it wrote: sheets, e-mails, file paths.
import path from 'node:path';
import { createGas } from './gas.mjs';

const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const cell = v =>
  v instanceof Date
    ? day(v)
    : typeof v === 'number'
      ? Math.round(v * 100) / 100
      : typeof v === 'string' && /^\d{4}-\d\d-\d\dT00:00:00$/.test(v)
        ? v.slice(0, 10)
        : v == null
          ? ''
          : v;
const trimmed = row => {
  const r = row.map(cell);
  while (r.length && r[r.length - 1] === '') r.pop();
  return r;
};
export const table = rows => {
  const t = (rows || []).map(trimmed);
  while (t.length && !t[t.length - 1].length) t.pop();
  return t;
};

export function snapshot(g, sheets) {
  const out = { mails: g.mails.map(m => ({ subject: m.subject, body: m.body.replace(/https:\/\/sheets\/\S+/g, 'URL') })) };
  for (const s of sheets) out[s] = table(g.sheet(s));
  return out;
}

export const placedFiles = g =>
  [...g.files.values()]
    .filter(f => f.name !== 'ocr' && !f.trashed && f.name !== 'JDG Index')
    .map(f => g.path(f))
    .sort();

/** Files with their text as content; zip files unzip to one kedu.xml holding their text. */
export function dropIntoInbox(g, docs) {
  const inbox = g.folderAt('JDG/_Inbox'),
    zips = {};
  for (const d of docs) {
    const content = d.ext === 'zip' ? `ZIP:${d.id}` : d.text;
    if (d.ext === 'zip') zips[content] = d.text;
    new g.File(d.name, content, inbox, {
      created: `${d.fallbackDate}T12:00:00+01:00`,
      type: d.ext === 'xml' ? 'text/xml' : 'application/pdf',
    });
  }
  const unzip = blob =>
    zips[blob.getDataAsString()] ? [g.ctx.Utilities.newBlob(zips[blob.getDataAsString()], 'text/xml', 'kedu.xml')] : [];
  return () => {
    g.ctx.Utilities.unzip = unzip;
  };
}

export { createGas, path };
