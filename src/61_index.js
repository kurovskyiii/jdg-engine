/** The Index sheet (one row per archived file), the Log sheet and the Adjustments sheet. */
const IndexStore = (() => {
  const COL = Object.fromEntries(INDEX_COLUMNS.map((name, i) => [name, i]));
  const sheet = name => Archive.indexBook().getSheetByName(name);
  const formatDay = v => (v instanceof Date ? Utilities.formatDate(v, CONFIG.timeZone, 'yyyy-MM-dd') : String(v || ''));
  const formatPeriod = v =>
    v instanceof Date ? Utilities.formatDate(v, CONFIG.timeZone, 'yyyy-MM') : v === '' || v == null ? '' : String(v);
  const stem = name => name.replace(/\.[^.]+$/, '');
  const sameGroupName = (name, base) =>
    name.indexOf(`${base}.`) === 0 || (name.indexOf(`${base}_`) === 0 && name.indexOf(`${base}_1`) !== 0);

  /** Older sheets get the columns added later. */
  function ensureHeader(sh) {
    const header = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
    INDEX_COLUMNS.forEach((name, i) => {
      if (header[i] !== name && !header.includes(name)) sh.getRange(1, i + 1).setValue(name);
    });
  }

  function rows() {
    const sh = sheet(SHEET.index);
    ensureHeader(sh);
    const [header, ...values] = sh.getDataRange().getValues();
    return values.map(v => {
      const row = Object.fromEntries(header.map((name, i) => [name, v[i]]));
      row.date = formatDay(row.date);
      row.period = formatPeriod(row.period);
      try {
        row.data = row.data ? JSON.parse(row.data) : null;
      } catch (e) {
        row.data = null;
      }
      return row;
    });
  }

  const filed = all => all.filter(r => r.status === 'filed');

  function append(entry, file, originalName) {
    sheet(SHEET.index).appendRow([
      new Date(),
      entry.date || '',
      entry.period || '',
      entry.folder,
      entry.fileName,
      entry.party || '',
      entry.docType || '',
      entry.number || '',
      entry.amount == null ? '' : entry.amount,
      entry.currency || '',
      entry.group || '',
      entry.sha256 || '',
      file.getId(),
      file.getUrl(),
      entry.rule || '',
      entry.confidence || '',
      (entry.notes || []).join('; '),
      originalName,
      entry.status || '',
      entry.data ? JSON.stringify(entry.data) : '',
    ]);
  }

  const log = (action, from, to, notes) => sheet(SHEET.log).appendRow([new Date(), action, from, to, notes]);

  /** What the planner needs to know about the archive: names, checksums, groups, invoices. */
  function known(all) {
    const k = { groups: {}, names: {}, hashes: {}, invoices: [] };
    all.forEach(r => {
      const path = `${r.folder}/${r.fileName}`;
      k.names[path] = true;
      if (r.sha256) k.hashes[r.sha256] = path;
      if (r.group && r.status === 'filed' && !/_UP[OP]|InFakt-Copy/.test(r.fileName) && !k.groups[r.group]) {
        k.groups[r.group] = { date: r.date, base: stem(r.fileName), folder: r.folder };
      }
      if (/Invoice|Proforma/.test(r.docType) && r.amount !== '') k.invoices.push({ party: r.party, amount: +r.amount, date: r.date });
    });
    return k;
  }

  /** An archived file (with its UPP/UPO/XML) gives up its name to a newcomer and becomes <base>_1. */
  function renameArchived({ folder, from, to }) {
    Archive.files(Archive.folder(folder)).forEach(file => {
      const name = file.getName();
      if (!sameGroupName(name, from)) return;
      const renamed = to + name.slice(from.length);
      file.setName(renamed);
      log('renamed', `${folder}/${name}`, `${folder}/${renamed}`, 'same name as a new document');
    });
    const sh = sheet(SHEET.index),
      values = sh.getDataRange().getValues();
    values.forEach((v, i) => {
      const name = String(v[COL.fileName]);
      if (i > 0 && v[COL.folder] === folder && sameGroupName(name, from))
        sh.getRange(i + 1, COL.fileName + 1).setValue(to + name.slice(from.length));
    });
  }

  /** Figures of a filed DRA (XML, or the ZUS copy inside the UPP zip) or PIT-5 calculation. */
  function figuresOf(row) {
    try {
      const blob = DriveApp.getFileById(String(row.fileId)).getBlob();
      if (/\.xml$/i.test(row.fileName)) return Rules.parse.dra(blob.getDataAsString('UTF-8'));
      if (/_UPP\.zip$/i.test(row.fileName)) {
        const kedu = Archive.zipEntryText(blob, /kedu\.xml$/i);
        return kedu ? Rules.parse.dra(kedu) : null;
      }
      if (row.docType === 'PIT-5') return Rules.parse.pit5(Archive.ocr(blob, row.fileId));
    } catch (e) {
      return null;
    }
    return null;
  }

  /** Reads missing DRA / PIT-5 figures from Drive once and stores them in the data column. */
  function withFigures(all) {
    const needsFigures = r =>
      !r.data &&
      (r.docType === 'PIT-5' ||
        (r.docType === 'DRA' && !/Correction/.test(r.fileName) && (/\.xml$/i.test(r.fileName) || /_UPP\.zip$/i.test(r.fileName))));
    const fresh = {};
    all.filter(needsFigures).forEach(r => {
      r.data = figuresOf(r);
      if (r.data) fresh[r.fileId] = JSON.stringify(r.data);
    });
    if (Object.keys(fresh).length) {
      const sh = sheet(SHEET.index),
        values = sh.getDataRange().getValues();
      sh.getRange(1, COL.data + 1, values.length, 1).setValues(
        values.map((v, i) => [i === 0 ? 'data' : fresh[v[COL.fileId]] || v[COL.data] || '']),
      );
    }
    return all;
  }

  /** Files the owner moved to the Drive trash are marked "deleted", so the integrity check stops reporting them. */
  function markTrashed() {
    const sh = sheet(SHEET.index);
    ensureHeader(sh);
    const values = sh.getDataRange().getValues();
    const meta = Archive.checksums(
      values
        .slice(1)
        .map(v => String(v[COL.fileId]))
        .filter(Boolean),
    );
    let count = 0;
    values.slice(1).forEach(v => {
      const m = meta[String(v[COL.fileId])];
      if (!m?.trashed || v[COL.status] === 'deleted') return;
      v[COL.status] = 'deleted';
      count++;
      log('deleted', `${v[COL.folder]}/${v[COL.fileName]}`, '', 'moved to trash by owner');
    });
    sh.getRange(1, COL.status + 1, values.length, 1).setValues(values.map(v => [v[COL.status]]));
    return count;
  }

  function adjustments() {
    const sh = sheet(SHEET.adjustments);
    if (!sh) return [];
    return sh
      .getDataRange()
      .getValues()
      .slice(1)
      .map(([period, party, , amount]) => ({ month: formatPeriod(period).slice(0, 7), party: String(party), amount: +amount || 0 }));
  }

  return { rows, filed, append, log, known, renameArchived, withFigures, markTrashed, adjustments };
})();
