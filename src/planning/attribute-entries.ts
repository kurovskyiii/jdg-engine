import type { IndexRow } from '../archive/index-row.ts';
import type { Catalog } from '../documents/catalog.ts';
import { UNKNOWN_PARTY } from '../documents/document-kind.ts';
import { attributePayments } from '../ledger/attribute-payments.ts';
import type { PaymentReading } from '../ledger/debt.ts';
import type { Party } from '../settings/rules.ts';
import { nameDocumentFile } from './document-file-name.ts';
import type { FoundEntry } from './plan-entry.ts';

// Why: the ledger knows documents by their rows in the Index, so a document on its way there is given
// the row it would have.
function rowOfEntry({ ext, found, id, sha256, status }: FoundEntry): IndexRow {
  const {
    amount,
    currency = '',
    data,
    date = '',
    docType,
    due = '',
    group = '',
    party = '',
  } = found;
  return {
    ...nameDocumentFile(found, date, ext),
    amount,
    currency,
    data,
    date,
    docType,
    due,
    fileId: id,
    group,
    party,
    period: found.period ?? '',
    sha256,
    status,
  };
}

// Why: a payment says less than the document it pays, so its party and its month are those of the debt
// the ledger settles with it.
export function attributeEntries(
  entries: readonly FoundEntry[],
  {
    catalog,
    parties,
    rows,
  }: {
    readonly catalog: Catalog;
    readonly parties: readonly Party[];
    readonly rows: readonly IndexRow[];
  },
): void {
  const readings = new Map(
    entries.map(
      ({
        found: { isPeriodAssumed, original },
        id,
      }): [
        string,
        PaymentReading,
      ] => [
        id,
        {
          isPeriodAssumed,
          original,
        },
      ],
    ),
  );
  const attributions = attributePayments(
    [
      ...rows,
      ...entries.map(rowOfEntry),
    ],
    {
      catalog,
      parties,
      readings,
    },
  );
  for (const { found, id } of entries) {
    const attribution = attributions.get(id);
    if (!attribution) {
      continue;
    }
    const { party, period } = attribution;
    if ((found.party ?? UNKNOWN_PARTY) !== party) {
      found.party = party;
      found.notes = [
        ...found.notes.filter((note) => !/not recognised/.test(note)),
        `party of the document it pays: ${party}`,
      ];
    }
    if (found.period !== undefined && found.period !== period) {
      found.period = period;
      found.notes = [
        ...found.notes,
        `counted for ${period}: its declaration has this amount and no payment yet`,
      ];
    }
  }
}
