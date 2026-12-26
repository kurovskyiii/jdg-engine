import type { IndexRow } from '../checks/index-row.ts';
import { checkIsConfirmationOrCopy } from '../checks/index-row.ts';
import type { KnownArchive, KnownGroup, KnownInvoice } from './plan-entry.ts';
import { EntryStatus, stemOf } from './plan-entry.ts';

const INVOICE = /Invoice|Proforma/;

// Why: the planner names a new document among the files already archived, so it learns their
// paths, checksums, groups and invoices from the Index.
export function knowArchive(rows: readonly IndexRow[]): KnownArchive {
  const groups = new Map<string, KnownGroup>();
  const hashes = new Map<string, string>();
  const invoices: KnownInvoice[] = [];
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
      row.status === EntryStatus.Filed &&
      !checkIsConfirmationOrCopy(row) &&
      !groups.has(row.group)
    ) {
      groups.set(row.group, {
        base: stemOf(row.fileName),
        date: row.date,
        folder: row.folder,
      });
    }
    if (INVOICE.test(row.docType) && row.amount !== undefined) {
      invoices.push({
        amount: row.amount,
        date: row.date,
        party: row.party,
      });
    }
  }
  return {
    groups,
    hashes,
    invoices,
    paths,
  };
}
