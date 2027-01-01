import type { IndexRow } from '../archive/index-row.ts';

export interface FileState {
  readonly isMissing: boolean;
  readonly isTrashed: boolean;
  readonly sha256: string | undefined;
}

const UNTRACKED = new Set([
  'duplicate',
  'deleted',
]);

export const selectTracked = (rows: readonly IndexRow[]): IndexRow[] =>
  rows.filter(({ fileId, status }) => fileId !== '' && !UNTRACKED.has(status));

const MISSING: FileState = {
  isMissing: true,
  isTrashed: false,
  sha256: undefined,
};

function problemOf(row: IndexRow, state: FileState): string | undefined {
  const where = `${row.folder}/${row.fileName}`;
  if (state.isMissing) {
    return `MISSING: ${where}`;
  }
  if (state.isTrashed) {
    return `in trash: ${where}`;
  }
  return row.sha256 && state.sha256 && state.sha256 !== row.sha256
    ? `CHANGED: ${where}`
    : undefined;
}

// Why: a filed document must stay in the archive unchanged, so a file gone, trashed or rewritten
// since filing is reported.
export const findIntegrityProblems = (
  rows: readonly IndexRow[],
  states: ReadonlyMap<string, FileState>,
): string[] =>
  selectTracked(rows).flatMap((row) => problemOf(row, states.get(row.fileId) ?? MISSING) ?? []);
