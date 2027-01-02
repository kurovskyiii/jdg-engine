import type { IndexColumn } from '../archive/archive-layout.ts';
import { INDEX_COLUMNS, SheetName } from '../archive/archive-layout.ts';
import { EntryStatus } from '../archive/entry-status.ts';
import { readFigures, writeFigures } from '../archive/figures-json.ts';
import type { Adjustment, IndexRow } from '../archive/index-row.ts';
import { parseAdjustments } from '../archive/parse-adjustments.ts';
import { checkIsSameGroupName } from '../planning/check-is-same-group-name.ts';
import type { PlannedFile, Rename } from '../planning/plan-entry.ts';
import type { Settings } from '../settings/settings.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;
type Cell = unknown;

const NOTE_SEPARATOR = '; ';

export class MissingSheetError extends Error {
  constructor(name: string) {
    super(`Missing sheet: ${name}`);
    this.name = 'MissingSheetError';
  }
}

const columnOf = (name: IndexColumn): number => INDEX_COLUMNS.indexOf(name);

/**
 * A sheet of the index book.
 *
 * @throws {MissingSheetError} when `setup` has not created it.
 */
export function sheetOf(book: Book, name: SheetName): Sheet {
  const sheet = book.getSheetByName(name);
  if (!sheet) {
    throw new MissingSheetError(name);
  }
  return sheet;
}

export const textOf = (cell: Cell): string =>
  cell === undefined || cell === null ? '' : String(cell);

const formatCell = (cell: Cell, timeZone: string, pattern: string): string =>
  cell instanceof Date ? Utilities.formatDate(cell, timeZone, pattern) : textOf(cell);

const numberOf = (cell: Cell): number | undefined =>
  cell === '' || cell === null || cell === undefined ? undefined : Number(cell);

// Why: sheets made before a column was added lack its header, and rows are read by header name.
function ensureHeader(sheet: Sheet): void {
  const header: Cell[] =
    sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0] ?? [];
  INDEX_COLUMNS.forEach((name, index) => {
    if (header[index] !== name && !header.includes(name)) {
      sheet.getRange(1, index + 1).setValue(name);
    }
  });
}

function rowOf(header: readonly Cell[], values: readonly Cell[], timeZone: string): IndexRow {
  const cell = (name: IndexColumn): Cell => values[header.indexOf(name)];
  return {
    amount: numberOf(cell('amount')),
    currency: textOf(cell('currency')),
    data: readFigures(textOf(cell('data'))),
    date: formatCell(cell('date'), timeZone, 'yyyy-MM-dd'),
    docType: textOf(cell('docType')),
    due: formatCell(cell('due'), timeZone, 'yyyy-MM-dd'),
    fileId: textOf(cell('fileId')),
    fileName: textOf(cell('fileName')),
    folder: textOf(cell('folder')),
    group: textOf(cell('group')),
    party: textOf(cell('party')),
    period: formatCell(cell('period'), timeZone, 'yyyy-MM'),
    sha256: textOf(cell('sha256')),
    status: textOf(cell('status')),
  };
}

export function readIndexCells(book: Book): Cell[][] {
  const sheet = sheetOf(book, SheetName.Index);
  ensureHeader(sheet);
  return sheet.getDataRange().getValues();
}

export function readIndexRows(book: Book, { timeZone }: Settings): IndexRow[] {
  const [header = [], ...rows] = readIndexCells(book);
  return rows.map((values) => rowOf(header, values, timeZone));
}

export function appendIndexRow(
  book: Book,
  file: GoogleAppsScript.Drive.File,
  planned: PlannedFile,
): void {
  sheetOf(book, SheetName.Index).appendRow([
    new Date(),
    planned.date ?? '',
    planned.period ?? '',
    planned.folder,
    planned.fileName,
    planned.party ?? '',
    planned.docType ?? '',
    planned.number ?? '',
    planned.amount ?? '',
    planned.currency ?? '',
    planned.group ?? '',
    planned.sha256,
    file.getId(),
    file.getUrl(),
    planned.rule,
    planned.confidence,
    planned.notes.join(NOTE_SEPARATOR),
    planned.name,
    planned.status,
    planned.data ? writeFigures(planned.data) : '',
    planned.due ?? '',
  ]);
}

export interface LogEntry {
  readonly action: string;
  readonly from: string;
  readonly notes: string;
  readonly to: string;
}

export const logAction = (book: Book, { action, from, to, notes }: LogEntry): void => {
  sheetOf(book, SheetName.Log).appendRow([
    new Date(),
    action,
    from,
    to,
    notes,
  ]);
};

export function renameIndexRows(book: Book, { folder, from, to }: Rename): void {
  const sheet = sheetOf(book, SheetName.Index);
  const values: Cell[][] = sheet.getDataRange().getValues();
  values.forEach((row, index) => {
    const name = textOf(row[columnOf('fileName')]);
    if (index > 0 && row[columnOf('folder')] === folder && checkIsSameGroupName(name, from)) {
      sheet.getRange(index + 1, columnOf('fileName') + 1).setValue(to + name.slice(from.length));
    }
  });
}

// Why: a file moved back to the inbox is filed anew, so what the Index knew of it no longer holds;
// rows go from the last up, since deleting one moves those below it.
export function dropIndexRows(book: Book, fileIds: ReadonlySet<string>): void {
  const sheet = sheetOf(book, SheetName.Index);
  const values: Cell[][] = sheet.getDataRange().getValues();
  for (let index = values.length - 1; index > 0; index -= 1) {
    if (fileIds.has(textOf(values[index]?.[columnOf('fileId')]))) {
      sheet.deleteRow(index + 1);
    }
  }
}

export function writeColumn(
  book: Book,
  name: IndexColumn,
  cells: (row: readonly Cell[], index: number) => Cell,
): void {
  const sheet = sheetOf(book, SheetName.Index);
  const values: Cell[][] = sheet.getDataRange().getValues();
  sheet.getRange(1, columnOf(name) + 1, values.length, 1).setValues(
    values.map((row, index) => [
      cells(row, index),
    ]),
  );
}

export const cellOf = (row: readonly Cell[], name: IndexColumn): Cell => row[columnOf(name)];

// Why: a month typed into a cell becomes a day, shown in whatever order the sheet likes, while a share
// is told from a sum only by how it is shown.
export function readAdjustments(book: Book, { timeZone }: Settings): Adjustment[] {
  const range = book.getSheetByName(SheetName.Adjustments)?.getDataRange();
  const values: Cell[][] = range?.getValues() ?? [];
  const shown = range?.getDisplayValues() ?? [];
  return parseAdjustments(
    shown.map(([, ...cells], index) => [
      formatCell(values[index]?.[0], timeZone, 'yyyy-MM'),
      ...cells,
    ]),
  );
}

// Why: the owner asks for a document to be read anew right in its row, so nobody has to look for the
// file.
export const findToReread = (book: Book, settings: Settings): string[] =>
  readIndexRows(book, settings)
    .filter(({ status }) => status === EntryStatus.Again)
    .map(({ fileId }) => fileId);
