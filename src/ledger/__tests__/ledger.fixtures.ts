import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import type { Section } from '../../archive/section.ts';
import { buildCatalog } from '../../catalog/build-catalog.ts';
import { BARE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import type { Ledger, LedgerInput } from '../build-ledger.ts';
import { buildLedger } from '../build-ledger.ts';

// Why: long after every deadline, so what is missing counts as missing.
export const LONG_AFTER = '2099-01-01';

export const BARE_CATALOG = buildCatalog(BARE_SETTINGS);

export const ledgerOf = (rows: readonly IndexRow[], input: Partial<LedgerInput> = {}): Ledger =>
  buildLedger({
    adjustments: [],
    catalog: BARE_CATALOG,
    parties: [],
    rows,
    today: LONG_AFTER,
    ...input,
  });

interface Paper extends Partial<IndexRow> {
  readonly amount: number | undefined;
  readonly date: string;
}

// Why: a document as the Index keeps it, with the money that went out below zero.
export const paper =
  (docType: string, section: Section, sign: -1 | 1 = 1) =>
  (fields: Paper): IndexRow =>
    rowOf({
      docType,
      fileName: `${fields.date}_${fields.party ?? 'Acme'}_${docType}.pdf`,
      folder: `Periods/${(fields.period ?? fields.date).slice(0, 7).replace('-', '/')}/${section}`,
      party: 'Acme',
      ...fields,
      amount: fields.amount === undefined ? undefined : fields.amount * sign,
    });
