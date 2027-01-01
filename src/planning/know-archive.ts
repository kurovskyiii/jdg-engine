import { checkIsArchived, EntryStatus } from '../archive/entry-status.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { checkIsConfirmationOrCopy } from '../archive/variant.ts';
import type { Catalog } from '../documents/catalog.ts';
import { declarationOf, paymentKeyOf } from './match-declarations.ts';
import { checkNamesPayee } from './match-payees.ts';
import type { KnownArchive, KnownDeclaration, KnownGroup, KnownInvoice } from './plan-entry.ts';
import { stemOf } from './plan-entry.ts';

// Why: the planner names a new document among the files already archived, so it learns their
// paths, checksums, groups and invoices from the Index.
export function knowArchive(rows: readonly IndexRow[], catalog: Catalog): KnownArchive {
  const groups = new Map<string, KnownGroup>();
  const hashes = new Map<string, string>();
  const declarations: KnownDeclaration[] = [];
  const invoices: KnownInvoice[] = [];
  const paid = new Set<string>();
  const paths = new Set<string>();
  // Why: a file the owner deleted is gone, so its name is free and its bytes may be filed again.
  for (const row of rows.filter(({ status }) => status !== EntryStatus.Deleted)) {
    const path = `${row.folder}/${row.fileName}`;
    paths.add(path);
    if (row.sha256) {
      hashes.set(row.sha256, path);
    }
    if (
      row.group &&
      checkIsArchived(row.status) &&
      !checkIsConfirmationOrCopy(row) &&
      !groups.has(row.group)
    ) {
      groups.set(row.group, {
        base: stemOf(row.fileName),
        date: row.date,
        folder: row.folder,
      });
    }
    const kind = catalog.kindOf(row);
    const declaration = declarationOf(kind, row);
    if (declaration) {
      declarations.push(declaration);
    }
    const payment = paymentKeyOf(kind, row);
    if (payment !== undefined) {
      paid.add(payment);
    }
    if (checkNamesPayee(kind) && row.amount !== undefined) {
      invoices.push({
        amount: row.amount,
        currency: row.currency || undefined,
        date: row.date,
        party: row.party,
      });
    }
  }
  return {
    declarations,
    groups,
    hashes,
    invoices,
    paid,
    paths,
  };
}
