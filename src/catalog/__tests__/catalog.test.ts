import { describe, expect, it } from 'bun:test';

import { Section } from '../../archive/section.ts';
import { checkCounts } from '../../documents/accounting.ts';
import { DocType } from '../../documents/doc-type.ts';
import { Money } from '../../documents/document-kind.ts';
import { BARE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { buildCatalog, typesWithMoney } from '../build-catalog.ts';
import { SAMPLE_CATALOG } from './sample-catalog.fixtures.ts';

const income = 'Periods/2026/01/Income';
const expenses = 'Periods/2026/01/Expenses';

describe('the catalogue', () => {
  it.each([
    {
      docType: DocType.Dra,
      folder: 'Periods/2026/01/ZUS',
      ledger: Section.Zus,
      money: Money.Due,
    },
    {
      docType: DocType.Payment,
      folder: 'Periods/2026/01/ZUS',
      ledger: Section.Zus,
      money: Money.Paid,
    },
    {
      docType: DocType.Pit5,
      folder: 'Periods/2026/01/PIT',
      ledger: Section.Pit,
      money: Money.Due,
    },
    {
      docType: DocType.PitPayment,
      folder: 'Periods/2026/Annual',
      ledger: Section.Pit,
      money: Money.Paid,
    },
    {
      docType: DocType.Invoice,
      folder: income,
      ledger: Section.Income,
      money: Money.Due,
    },
    {
      docType: DocType.Invoice,
      folder: expenses,
      ledger: Section.Expenses,
      money: Money.Due,
    },
    {
      docType: DocType.Payment,
      folder: income,
      ledger: Section.Income,
      money: Money.Paid,
    },
    {
      docType: DocType.Payment,
      folder: expenses,
      ledger: Section.Expenses,
      money: Money.Paid,
    },
    {
      docType: DocType.Proforma,
      folder: expenses,
      ledger: Section.Expenses,
      money: Money.Quoted,
    },
    {
      docType: DocType.InvoiceCorrection,
      folder: income,
      ledger: Section.Income,
      money: Money.Corrected,
    },
    {
      docType: DocType.Refund,
      folder: 'Periods/2026/01/PIT',
      ledger: Section.Pit,
      money: Money.Returned,
    },
  ])(
    'tells what the money of a filed $docType in $folder means',
    ({ docType, folder, ledger, money }) => {
      const kind = SAMPLE_CATALOG.kindOf({
        docType,
        folder,
      });

      expect(checkCounts(kind, money, ledger)).toBe(true);
    },
  );

  it('counts no money for a letter or a type it does not know', () => {
    for (const docType of [
      'Letter',
      'Poem',
    ]) {
      expect(
        SAMPLE_CATALOG.kindOf({
          docType,
          folder: expenses,
        })?.accounting,
      ).toBeUndefined();
    }
  });

  it('gives every kind a type, and every form of a kind its own place in the order', () => {
    const plain = buildCatalog(BARE_SETTINGS);

    expect(plain.kinds.every(({ types }) => types.length > 0)).toBe(true);
    expect(plain.kinds.flatMap(({ types }) => types)).not.toContain('Act');
    expect(plain.forms.findIndex(({ form }) => form.id === 'EXPENSE_INVOICE')).toBeGreaterThan(
      plain.forms.findIndex(({ form }) => form.id === 'PRIVACY_POLICY'),
    );
  });

  it('tells the types whose money it counts', () => {
    const types = typesWithMoney(BARE_SETTINGS);

    expect(types.has(DocType.Invoice)).toBe(true);
    expect(types.has(DocType.Dra)).toBe(true);
    expect(types.has('Contract')).toBe(false);
  });
});
