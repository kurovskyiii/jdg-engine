import { checkIsArchived } from '../archive/entry-status.ts';
import type { IndexRow } from '../archive/index-row.ts';
import type { Catalog } from '../documents/catalog.ts';
import { attributePayments } from '../ledger/attribute-payments.ts';
import type { Party } from '../settings/rules.ts';

// Why: a card payment may be filed before its invoice, which then tells whom it paid, so its party in
// the Index is always the one the ledger counts it for.
export function alignParties(
  rows: readonly IndexRow[],
  known: {
    readonly catalog: Catalog;
    readonly parties: readonly Party[];
  },
): ReadonlyMap<string, string> {
  const archived = rows.filter(({ status }) => checkIsArchived(status));
  const attributions = attributePayments(archived, known);
  return new Map(
    archived.flatMap(
      ({
        fileId,
        party,
      }): [
        string,
        string,
      ][] => {
        const found = attributions.get(fileId)?.party ?? party;
        return found === party
          ? []
          : [
              [
                fileId,
                found,
              ],
            ];
      },
    ),
  );
}
