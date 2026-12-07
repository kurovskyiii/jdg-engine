// Every file of the real archive, and every month of it arriving in the inbox, is filed exactly as recorded in plan.csv.
// After an intended change: JDG_RECORD=1.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { loadEngine } from '../support/engine.mjs';
import { corpusDocs, FIXTURES, fixture, planCsv, readCsv, readEnv, readJson, skip } from '../support/fixtures.mjs';

const MONTHS = ['2025-10', '2025-11', '2026-03', '2026-06', '2026-08', '2026-11'];

describe('the real archive', { skip }, () => {
  const { Planner, Rules } = FIXTURES ? loadEngine(readEnv(fixture('jdg.env'))) : {};
  const corpus = FIXTURES ? readJson('corpus.json') : [];
  const expected = FIXTURES ? readCsv(fs.readFileSync(fixture('plan.csv'), 'utf8')) : [];

  test('every file gets its recorded name, folder and data', () => {
    const csv = planCsv(Planner.plan(corpusDocs(corpus), Rules.list));
    if (process.env.JDG_RECORD) fs.writeFileSync(fixture('plan.csv'), csv);
    else assert.deepEqual(readCsv(csv), expected);
  });

  for (const month of MONTHS) {
    test(`a month arriving in the inbox gets the same names: ${month}`, () => {
      const prefix = `Activity/Monthly/${month}/`;
      const known = { groups: {}, names: {}, hashes: {}, invoices: [] };
      for (const p of expected.filter(e => !e.old.startsWith(prefix))) {
        known.names[p.new] = true;
        const doc = corpus.find(r => r.path === p.old);
        if (doc) known.hashes[doc.sha256] = p.new;
        if (/Invoice|Proforma/.test(p.new) && p.amount)
          known.invoices.push({ party: p.new.split('/').pop().split('_')[1], amount: +p.amount, date: p.date });
      }
      const docs = corpusDocs(
        corpus.filter(r => r.path.startsWith(prefix)),
        '_Inbox',
      );
      const actual = Object.fromEntries(Planner.plan(docs, Rules.list, known).map(e => [e.id, e.new]));
      const want = Object.fromEntries(expected.filter(e => e.old.startsWith(prefix)).map(e => [e.old, e.new]));
      assert.deepEqual(actual, want);
    });
  }
});
