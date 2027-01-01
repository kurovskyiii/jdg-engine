import { describe, expect, it } from 'bun:test';

import { Section } from '../../archive/section.ts';
import { checkCounts } from '../../documents/accounting.ts';
import { DocType } from '../../documents/doc-type.ts';
import { Money } from '../../documents/document-kind.ts';
import {
  environmentOf,
  SAMPLE_ENTRIES,
  SETTINGS_WITHOUT_CLIENT,
} from '../../settings/__tests__/settings.fixtures.ts';
import { parseSettings } from '../../settings/settings.ts';
import { buildCatalog } from '../build-catalog.ts';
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

  it('counts no money for a letter, a correction or a type it does not know', () => {
    for (const docType of [
      'Letter',
      DocType.InvoiceCorrection,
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
    const plain = buildCatalog(SETTINGS_WITHOUT_CLIENT);

    expect(plain.kinds.every(({ types }) => types.length > 0)).toBe(true);
    expect(plain.kinds.flatMap(({ types }) => types)).not.toContain(DocType.Act);
    expect(plain.forms.findIndex(({ form }) => form.id === 'EXPENSE_INVOICE')).toBeGreaterThan(
      plain.forms.findIndex(({ form }) => form.id === 'VENDOR_PRIVACY'),
    );
  });

  it('expects no act and no tax certificate of a client who owes neither', () => {
    const { kinds } = buildCatalog(
      parseSettings(
        environmentOf(
          SAMPLE_ENTRIES.filter(
            ([key]) => key !== 'JDG_CLIENT_CONTRACT' && key !== 'JDG_CLIENT_TAX_CERTIFICATE',
          ),
        ),
      ),
    );
    const types = kinds.flatMap((kind) => kind.types);

    expect(types).not.toContain(DocType.Act);
    expect(types).not.toContain(DocType.NonresidentTax);
  });
});
