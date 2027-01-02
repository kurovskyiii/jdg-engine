import type { SheetName } from '../archive/archive-layout.ts';
import type { OwnerTable } from '../settings/owner-table.ts';
import { IS_FINE, placeOf, STATUS, STATUS_HINT } from '../settings/owner-table.ts';
import { Color, styleHeader, TEXT_FORMAT } from './sheet-table.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;

const HINT_ROW = 2;
const FIRST_ROW = 3;

export interface OwnerSheet<TColumn extends string> {
  readonly name: SheetName;
  readonly table: OwnerTable<TColumn>;
}

// Why: a month typed into a cell becomes a day, shown in whatever order the sheet likes, while a share
// is told from a sum only by how it is shown.
export function readOwnerCells(book: Book, name: SheetName): string[][] {
  const range = book.getSheetByName(name)?.getDataRange();
  const values: unknown[][] = range?.getValues() ?? [];
  const shown = range?.getDisplayValues() ?? [];
  return shown.map((cells, row) =>
    cells.map((cell, column) => {
      const value = values[row]?.[column];
      return value instanceof Date
        ? Utilities.formatDate(value, book.getSpreadsheetTimeZone(), 'yyyy-MM')
        : cell;
    }),
  );
}

// Why: a column the sheet lacks is added at its end, so the columns and the words of the owner stay
// where he put them.
function placeColumns<TColumn extends string>(
  sheet: Sheet,
  header: readonly string[],
  { columns }: OwnerTable<TColumn>,
): ReadonlyMap<TColumn, number> {
  const all = header.filter((cell, index) => cell !== '' || index < header.length - 1);
  for (const column of columns) {
    if (placeOf(all, column) < 0) {
      all.push(column);
      sheet.getRange(1, all.length).setValue(column);
    }
  }
  return new Map(
    columns.map((column) => [
      column,
      placeOf(all, column) + 1,
    ]),
  );
}

function makeRoomForHints(sheet: Sheet, cells: readonly (readonly string[])[]): void {
  const [header = [], second = []] = cells;
  const isHinted = second[placeOf(header, STATUS)] === STATUS_HINT;
  if (cells.length > 1 && !isHinted) {
    sheet.insertRowAfter(1);
  }
}

// Why: a cell turned into text keeps what it showed, while a date or a share would turn into a bare
// number.
function keepAsText(book: Book, sheet: Sheet, name: SheetName): void {
  const range = sheet.getDataRange();
  const values: unknown[][] = range.getValues();
  const cells = readOwnerCells(book, name);
  sheet
    .getRange(1, 1, sheet.getMaxRows(), sheet.getLastColumn())
    .setNumberFormat(TEXT_FORMAT)
    .setWrap(true)
    .setVerticalAlignment('top');
  if (values.some((row) => row.some((value) => typeof value !== 'string'))) {
    range.setValues(cells);
  }
}

// Why: the sheet says itself what to write where, whoever opens it and whatever was written before.
export function formatOwnerSheet<TColumn extends string>(
  book: Book,
  { name, table }: OwnerSheet<TColumn>,
): void {
  const sheet = book.getSheetByName(name) ?? book.insertSheet(name);
  const cells = readOwnerCells(book, name);
  makeRoomForHints(sheet, cells);
  const places = placeColumns(sheet, cells[0] ?? [], table);
  keepAsText(book, sheet, name);
  styleHeader(sheet.getRange(1, 1, 1, sheet.getLastColumn()));
  sheet
    .getRange(HINT_ROW, 1, 1, sheet.getLastColumn())
    .setBackground(Color.White)
    .setFontColor(Color.Subtitle)
    .setFontStyle('italic')
    .setFontWeight('normal');
  for (const [column, place] of places) {
    sheet.getRange(HINT_ROW, place).setValue(table.hints[column]);
    sheet.setColumnWidth(place, table.widths[column]);
    const choices = table.choices[column];
    if (choices) {
      // Why: the list shows what may be written, and a day of the owner's own is no mistake.
      sheet.getRange(FIRST_ROW, place, sheet.getMaxRows() - HINT_ROW, 1).setDataValidation(
        SpreadsheetApp.newDataValidation()
          .requireValueInList(
            [
              ...choices,
            ],
            true,
          )
          .setAllowInvalid(true)
          .build(),
      );
    }
  }
  sheet.setFrozenRows(HINT_ROW);
}

const colorOf = (status: string): Color => {
  if (status === '') {
    return Color.White;
  }
  return status.startsWith(IS_FINE) ? Color.Ok : Color.Bad;
};

// Why: whoever fills in a row sees beside it whether the engine understood it; the number of the rows
// it did not is returned.
export function writeStatuses(book: Book, name: SheetName, statuses: readonly string[]): number {
  const sheet = book.getSheetByName(name);
  const header = readOwnerCells(book, name)[0] ?? [];
  const own = statuses.slice(1);
  if (sheet && own.length > 0) {
    sheet
      .getRange(FIRST_ROW, placeOf(header, STATUS) + 1, own.length, 1)
      .setValues(
        own.map((status) => [
          status,
        ]),
      )
      .setBackgrounds(
        own.map((status) => [
          colorOf(status),
        ]),
      );
  }
  return own.filter((status) => status !== '' && !status.startsWith(IS_FINE)).length;
}
