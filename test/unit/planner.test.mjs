import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadEngine, plain, SAMPLE_ENV } from '../support/engine.mjs';
import { DOCUMENTS, inboxDocs } from './documents.mjs';

const { Planner, Rules } = loadEngine(SAMPLE_ENV);
const planned = keys => Object.fromEntries(Planner.plan(inboxDocs(keys), Rules.list).map(e => [e.id.replace(/^doc\d+-/, ''), e]));

describe('filing a batch from the inbox', () => {
  const batch = planned(Object.keys(DOCUMENTS));
  const cases = {
    clientInvoice: 'Periods/2026/01/Income/2026-01-02_Acme_Invoice_1-01-2026.pdf',
    expenseInvoice: 'Periods/2026/01/Expenses/2026-01-05_InFakt_Invoice_15-01-2026.pdf',
    clientPayment: 'Periods/2026/01/Income/2026-01-15_Acme_Payment.pdf',
    zusPayment: 'Periods/2026/01/ZUS/2026-02-15_ZUS_Payment_for-2026-01.pdf',
    draXml: 'Periods/2026/01/ZUS/2026-02-14_ZUS_DRA_for-2026-01.xml',
    draUpp: 'Periods/2026/01/ZUS/2026-02-14_ZUS_DRA_for-2026-01_UPP.pdf',
    pit5: 'Periods/2026/01/PIT/2026-02-14_US_PIT-5_for-2026-01.pdf',
    kpir: 'Periods/2026/Annual/2027-01-15_JDG_KPiR_for-2026.pdf',
    vendorContract: 'Contracts/Office/2026-02-01_Office_Contract.pdf',
    clientAddendum: 'Contracts/Acme/2026-02-03_Acme_Addendum-01.pdf',
    unknown: '_Inbox/_Unsorted/photo.pdf',
  };
  for (const [key, path] of Object.entries(cases)) {
    test(key, () => assert.equal(batch[key].new, path));
  }

  test('reads amounts and declaration figures', () => {
    assert.equal(batch.clientInvoice.amount, 10000);
    assert.equal(batch.zusPayment.amount, -1000);
    assert.deepEqual(plain(batch.draXml.data), { healthBase: 10000, health: 900, total: 1000 });
    assert.deepEqual(plain(batch.pit5.data), { rev: 10000, cost: 0, inc: 10000, soc: 0 });
  });
});

describe('names in the archive', () => {
  test('a file with the same bytes goes to the duplicates', () => {
    const [first, copy] = Planner.plan(
      inboxDocs(['clientInvoice', 'clientInvoice']).map(d => ({ ...d, sha256: 'same' })),
      Rules.list,
    );
    assert.equal(first.status, 'filed');
    assert.equal(copy.new, '_Archive/Duplicates/faktura.pdf');
  });

  test('a newcomer with a taken name gets _2 and the archived file becomes _1', () => {
    const known = { names: { 'Periods/2026/01/Income/2026-01-02_Acme_Invoice_1-01-2026.pdf': true } };
    const [entry] = Planner.plan(inboxDocs(['clientInvoice']), Rules.list, known);
    assert.equal(entry.fileName, '2026-01-02_Acme_Invoice_1-01-2026_2.pdf');
    assert.deepEqual(plain(entry.renameKnown), {
      folder: 'Periods/2026/01/Income',
      from: '2026-01-02_Acme_Invoice_1-01-2026',
      to: '2026-01-02_Acme_Invoice_1-01-2026_1',
    });
  });

  test('a payment from an unknown account takes the party of the invoice with its amount', () => {
    const payment = {
      ...DOCUMENTS.clientPayment,
      text: DOCUMENTS.clientPayment.text.replace('ACME LTD', 'SOME BANK').replace('9 000,00', '10 000,00'),
    };
    const entries = Planner.plan([...inboxDocs(['clientInvoice']), { ...payment, id: 'p', sha256: 'p', folderHint: '_Inbox' }], Rules.list);
    assert.equal(entries[1].party, 'Acme');
  });
});

describe('without a client in the settings', () => {
  const { Planner: plain, Rules: rules } = loadEngine({ ...SAMPLE_ENV, JDG_CLIENT_NAME: '' });
  test('client documents are not recognised', () => {
    const [invoice] = plain.plan(inboxDocs(['clientInvoice']), rules.list);
    assert.notEqual(invoice.party, 'Acme');
  });
});
