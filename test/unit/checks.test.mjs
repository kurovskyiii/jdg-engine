import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadEngine, plain, SAMPLE_ENV } from '../support/engine.mjs';

const { Checks } = loadEngine(SAMPLE_ENV);

const row = fields => ({ status: 'filed', amount: '', period: '', date: '', fileName: 'file.pdf', data: null, ...fields });
const FEBRUARY = [
  row({ party: 'Acme', docType: 'Invoice', date: '2026-02-01', amount: 10000 }),
  row({ party: 'Acme', docType: 'Payment', date: '2026-02-15', amount: 9000 }),
  row({
    party: 'ZUS',
    docType: 'DRA',
    period: '2026-01',
    fileName: 'x_DRA_for-2026-01.xml',
    amount: 1000,
    data: { healthBase: 10000, health: 900, total: 1000 },
  }),
  row({ party: 'ZUS', docType: 'DRA', period: '2026-01', fileName: 'x_DRA_for-2026-01_UPP.pdf' }),
  row({ party: 'ZUS', docType: 'Payment', period: '2026-01', amount: -1000 }),
  row({ party: 'US', docType: 'PIT-5', period: '2026-01', amount: 1000 }),
  row({ party: 'US', docType: 'PIT-Payment', period: '2026-01', amount: -1000 }),
];
const february = (rows, adjustments = []) => plain(Checks.monthly(rows, adjustments, ['2026-02'])[0]);

describe('monthly check', () => {
  test('a complete month is OK', () => {
    const r = february(FEBRUARY);
    assert.equal(r.st.status, 'ok');
    assert.deepEqual(r.issues, []);
    assert.equal(r.diffPct, -10);
  });

  test('a missing ZUS payment is reported', () => {
    const r = february(FEBRUARY.filter(x => !(x.party === 'ZUS' && x.docType === 'Payment')));
    assert.equal(r.st.zus, 'bad');
    assert.deepEqual(r.issues, ['no ZUS payment for 2026-01']);
  });

  test('an offset from Adjustments explains a smaller ZUS payment', () => {
    const rows = FEBRUARY.map(x => (x.party === 'ZUS' && x.docType === 'Payment' ? { ...x, amount: -600 } : x));
    assert.equal(february(rows).st.zus, 'bad');
    const r = february(rows, [{ month: '2026-01', party: 'ZUS', amount: 400 }]);
    assert.equal(r.st.zus, 'ok');
    assert.deepEqual(r.issues, ['ZUS offset 400.00 (Adjustments)']);
  });

  test('a client payment off the usual difference is flagged', () => {
    const rows = FEBRUARY.map(x => (x.docType === 'Payment' && x.party === 'Acme' ? { ...x, amount: 8000 } : x));
    const r = february(rows);
    assert.equal(r.st.diff, 'warn');
    assert.deepEqual(r.issues, ['received -20.0% vs invoice (usual -10%)']);
  });

  test('the health base must equal the income of the month before', () => {
    const march = rows => plain(Checks.monthly(rows, [], ['2026-03'])[0]).st.health;
    const dra = row({ docType: 'DRA', period: '2026-02', fileName: 'x.xml', data: { healthBase: 10000, health: 900, total: 1000 } });
    const pit5 = inc => row({ docType: 'PIT-5', period: '2026-01', data: { inc, soc: 0 } });
    assert.equal(march([dra, pit5(10000)]), 'ok');
    assert.equal(march([dra, pit5(9000)]), 'warn');
    assert.equal(march([dra]), 'na');
  });
});

describe('annual check', () => {
  const okMonths = Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}`, st: { status: 'ok' } }));
  const documents = [
    row({ party: 'Acme', docType: 'Invoice', date: '2026-03-01' }),
    row({ docType: 'KPiR', period: '2026' }),
    row({ docType: 'Nonresident-Tax', period: '2026' }),
    row({ docType: 'PIT-36', period: '2026' }),
    row({ docType: 'DRA', period: '2027-04' }),
  ];
  const year2026 = (rows, today) => plain(Checks.annual(rows, okMonths, today)).find(y => y.year === '2026');

  test('a year with every document is closed', () => {
    const y = year2026(documents, '2027-06-01');
    assert.equal(y.st.status, 'ok');
    assert.equal(y.keepUntil, '2032-12-31');
  });

  test('nothing is due during the year', () => {
    const y = year2026([], '2026-12-22');
    assert.equal(y.st.status, 'na');
    assert.deepEqual(y.issues, []);
  });

  test('each document is reported after its deadline', () => {
    assert.deepEqual(
      year2026(
        documents.filter(d => d.docType !== 'KPiR'),
        '2027-01-22',
      ).issues,
      ['2026: no KPiR'],
    );
    assert.deepEqual(
      year2026(
        documents.filter(d => d.docType !== 'PIT-36'),
        '2027-04-30',
      ).issues,
      [],
    );
    assert.deepEqual(
      year2026(
        documents.filter(d => d.docType !== 'PIT-36'),
        '2027-05-01',
      ).issues,
      ['2026: no PIT-36'],
    );
  });
});

describe('integrity', () => {
  test('reports missing, trashed and changed files, not deleted ones', () => {
    const rows = [
      row({ fileId: 'a', folder: 'F', fileName: 'a.pdf', sha256: '1' }),
      row({ fileId: 'b', folder: 'F', fileName: 'b.pdf', sha256: '1' }),
      row({ fileId: 'c', folder: 'F', fileName: 'c.pdf', sha256: '1' }),
      row({ fileId: 'd', folder: 'F', fileName: 'd.pdf', sha256: '1', status: 'deleted' }),
    ];
    const meta = { b: { trashed: true }, c: { sha256Checksum: '2' } };
    assert.deepEqual(plain(Checks.integrity(rows, meta)), ['MISSING: F/a.pdf', 'in trash: F/b.pdf', 'CHANGED: F/c.pdf']);
  });
});

describe('reports', () => {
  test('monthly subject carries the status and the number of issues', () => {
    const records = Checks.monthly(FEBRUARY, [], ['2026-02']);
    assert.equal(
      Checks.monthlyReport({ records, month: '2026-02', unsorted: 0, integrity: [], link: 'L' }).subject,
      '✅ JDG - Monthly / 2026-02',
    );
    assert.equal(
      Checks.monthlyReport({ records, month: '2026-02', unsorted: 2, integrity: [], link: 'L' }).subject,
      '❌ JDG - Monthly / 2026-02 · 1 issue',
    );
  });

  test('annual report only when something is overdue', () => {
    assert.equal(Checks.annualReport({ years: [{ year: '2026', issues: [] }], link: 'L' }), null);
    assert.equal(
      Checks.annualReport({ years: [{ year: '2026', issues: ['a', 'b'] }], link: 'L' }).subject,
      '❌ JDG - Annual / 2026 · 2 issues',
    );
  });
});
