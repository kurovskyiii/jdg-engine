// The whole Code.gs in the Apps Script emulator on a copy of the real Index: every scenario writes exactly the
// sheets and e-mails recorded in engine.json. After an intended change: JDG_RECORD=1.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { bundle, readSettings } from '../../scripts/build.mjs';
import { corpusDocs, FIXTURES, fixture, readJson, skip } from '../support/fixtures.mjs';
import { createGas, dropIntoInbox, placedFiles, snapshot } from '../support/scenarios.mjs';

describe('the engine on the real Index', { skip }, () => {
  if (!FIXTURES) return;
  const code = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jdg-')), 'Code.gs');
  fs.writeFileSync(code, bundle(readSettings(fixture('jdg.env'), {})));
  const BOOK = readJson('book.json');
  const corpus = readJson('corpus.json');
  const recorded = fs.existsSync(fixture('engine.json')) ? readJson('engine.json') : {};
  const results = {};

  function withBook(now) {
    const book = {};
    for (const n of ['Index', 'Adjustments', 'Log']) book[n] = structuredClone(BOOK[n]);
    const [header, ...rows] = book.Index,
      col = name => header.indexOf(name);
    const meta = Object.fromEntries(
      rows.map(r => [r[col('fileId')], { sha256Checksum: r[col('sha256')], trashed: r[col('status')] === 'deleted' }]),
    );
    return createGas({ now, book, drive: { meta } }).load([code]);
  }

  const SCENARIOS = {
    monthlyToday() {
      const g = withBook('2026-12-07T14:00:00+01:00');
      g.run('monthlyCheck');
      return snapshot(g, ['Monthly', 'Summary', 'Index']);
    },
    monthlyNextJanuary() {
      const g = withBook('2027-01-21T09:00:00+01:00');
      g.run('monthlyCheck');
      return snapshot(g, ['Monthly', 'Summary']);
    },
    annualToday() {
      const g = withBook('2026-12-22T09:00:00+01:00');
      g.run('annualCheck');
      return snapshot(g, ['Annual']);
    },
    annualOverdue() {
      const g = withBook('2027-05-22T09:00:00+02:00');
      g.run('annualCheck');
      return snapshot(g, ['Annual']);
    },
    forgetTrashed() {
      const g = withBook('2026-12-07T14:00:00+01:00');
      const trashedId = BOOK.Index[5][BOOK.Index[0].indexOf('fileId')];
      const fetchAll = g.ctx.UrlFetchApp.fetchAll;
      g.ctx.UrlFetchApp.fetchAll = reqs =>
        fetchAll(reqs).map((r, i) =>
          reqs[i].url.includes(trashedId) ? { getResponseCode: () => 200, getContentText: () => JSON.stringify({ trashed: true }) } : r,
        );
      g.run('forgetTrashed');
      return snapshot(g, ['Index']);
    },
    inboxIntoEmptyArchive() {
      const g = createGas({ now: '2026-12-07T14:00:00+01:00', book: { Index: [BOOK.Index[0]], Log: [BOOK.Log[0]] } });
      const prefixes = ['Activity/Monthly/2026-11/', 'Activity/Monthly/2026-06/', 'Updates/2026-04/'];
      const enableUnzip = dropIntoInbox(
        g,
        corpusDocs(
          corpus.filter(r => prefixes.some(p => r.path.startsWith(p))),
          '_Inbox',
        ),
      );
      g.load([code]);
      enableUnzip();
      for (let i = 0; i < 4; i++) g.run('processInbox');
      return { ...snapshot(g, ['Index', 'Log']), placed: placedFiles(g) };
    },
    inboxIntoArchive() {
      const g = withBook('2026-12-07T14:00:00+01:00');
      const sheet = g.book().getSheetByName('Index'),
        header = sheet.grid[0];
      sheet.grid = sheet.grid.filter((r, i) => i === 0 || !String(r[header.indexOf('fileName')]).includes('for-2026-10'));
      for (const folder of new Set(sheet.grid.slice(1).map(r => r[header.indexOf('folder')]))) g.folderAt(`JDG/${folder}`);
      dropIntoInbox(
        g,
        corpusDocs(
          corpus.filter(r => /Activity\/Monthly\/2026-10\/(ZUS|PIT)/.test(r.path)),
          '_Inbox',
        ),
      )();
      for (let i = 0; i < 2; i++) g.run('processInbox');
      return { ...snapshot(g, ['Index', 'Log']), placed: placedFiles(g) };
    },
  };

  for (const [name, run] of Object.entries(SCENARIOS)) {
    test(name, () => {
      results[name] = run();
      if (!process.env.JDG_RECORD) assert.deepEqual(results[name], recorded[name]);
    });
  }

  after(() => {
    if (process.env.JDG_RECORD) fs.writeFileSync(fixture('engine.json'), JSON.stringify(results, null, 1));
  });
});
