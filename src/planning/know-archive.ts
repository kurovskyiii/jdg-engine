import { checkIsArchived, EntryStatus } from '../archive/entry-status.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { checkIsConfirmationOrCopy } from '../archive/variant.ts';
import type { KnownArchive, KnownGroup } from './plan-entry.ts';
import { stemOf } from './plan-entry.ts';

// Why: the planner names a new document among the files already archived, so it learns their
// paths, checksums, groups and rows from the Index.
export function knowArchive(rows: readonly IndexRow[]): KnownArchive {
  const groups = new Map<string, KnownGroup>();
  const hashes = new Map<string, string>();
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
  }
  return {
    groups,
    hashes,
    paths,
    rows: rows.filter(({ status }) => checkIsArchived(status)),
  };
}
