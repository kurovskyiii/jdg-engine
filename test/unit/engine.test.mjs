// Code.gs built from SAMPLE_ENV, run in the Apps Script emulator from an empty Drive.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { bundle, readSettings } from '../../scripts/build.mjs';
import { SAMPLE_ENV } from '../support/engine.mjs';
import { createGas, dropIntoInbox, placedFiles } from '../support/scenarios.mjs';
import { inboxDocs } from './documents.mjs';

const code = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jdg-')), 'Code.gs');
fs.writeFileSync(code, bundle(readSettings('/nonexistent', SAMPLE_ENV)));

describe('the engine from an empty Drive', () => {
  const g = createGas({ now: '2026-02-21T09:00:00+01:00' }).load([code]);
  g.ctx.PropertiesService.getScriptProperties().setProperty('ROOT_ID', '');

  test('setup creates the sheets and the triggers', () => {
    g.run('setup');
    assert.deepEqual(
      g
        .book()
        .getSheets()
        .map(s => s.getName()),
      ['Index', 'Log', 'Monthly', 'Summary', 'Annual', 'Adjustments'],
    );
    assert.deepEqual(g.triggers, ['processInbox every 15m', 'monthlyCheck day 21 9h', 'annualCheck day 22 9h']);
  });

  test('processInbox files the documents and indexes them', () => {
    dropIntoInbox(g, inboxDocs(['clientInvoice', 'clientPayment', 'draXml', 'draUpp', 'zusPayment', 'pit5', 'unknown']))();
    g.run('processInbox');
    assert.deepEqual(placedFiles(g), [
      'JDG/Periods/2026/01/Income/2026-01-02_Acme_Invoice_1-01-2026.pdf',
      'JDG/Periods/2026/01/Income/2026-01-15_Acme_Payment.pdf',
      'JDG/Periods/2026/01/PIT/2026-02-14_US_PIT-5_for-2026-01.pdf',
      'JDG/Periods/2026/01/ZUS/2026-02-14_ZUS_DRA_for-2026-01.xml',
      'JDG/Periods/2026/01/ZUS/2026-02-14_ZUS_DRA_for-2026-01_UPP.pdf',
      'JDG/Periods/2026/01/ZUS/2026-02-15_ZUS_Payment_for-2026-01.pdf',
      'JDG/_Inbox/_Unsorted/photo.pdf',
    ]);
    assert.equal(g.sheet('Index').length, 8);
  });

  test('monthlyCheck writes the Monthly sheet and e-mails the result', () => {
    g.run('monthlyCheck');
    assert.equal(g.sheet('Monthly')[0][0], 'JDG · Monthly check');
    assert.match(g.mails.at(-1).subject, /^❌ JDG - Monthly \/ 2026-01 · \d+ issues?$/);
  });

  test('annualCheck writes the Annual sheet and stays quiet when nothing is due', () => {
    const mails = g.mails.length;
    g.run('annualCheck');
    assert.equal(g.sheet('Annual')[0][0], 'JDG · Annual check');
    assert.equal(g.mails.length, mails);
  });

  test('forgetTrashed marks files moved to the trash as deleted', () => {
    [...g.files.values()].find(f => f.name.endsWith('_Acme_Payment.pdf')).setTrashed(true);
    g.run('forgetTrashed');
    const index = g.sheet('Index'),
      status = index[0].indexOf('status'),
      name = index[0].indexOf('fileName');
    assert.equal(index.find(r => String(r[name]).endsWith('_Acme_Payment.pdf'))[status], 'deleted');
  });
});
