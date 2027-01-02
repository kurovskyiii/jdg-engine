import { Status } from '../archive/status.ts';

type Sheet = GoogleAppsScript.Spreadsheet.Sheet;
type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

export type Cell = Date | number | string;

export enum Color {
  Ok = '#d9ead3',
  Warn = '#fff2cc',
  Bad = '#f4cccc',
  NotApplicable = '#f3f3f3',
  Info = '#cfe2f3',
  Pending = '#e8eaf6',
  Head = '#434343',
  Total = '#e8eaed',
  White = '#ffffff',
  Grid = '#d0d0d0',
  Subtitle = '#666666',
  Alert = '#cc0000',
  Deleted = '#e0e0e0',
}

export const STATUS_COLORS: Readonly<Record<Status, Color>> = {
  [Status.Ok]: Color.Ok,
  [Status.Warn]: Color.Warn,
  [Status.Bad]: Color.Bad,
  [Status.NotApplicable]: Color.NotApplicable,
  [Status.Info]: Color.Info,
  [Status.Pending]: Color.Pending,
};

export const MONEY = '#,##0.00';
export const MONTH_FORMAT = 'mmm yyyy';
export const TEXT_FORMAT = '@';
const TITLE_SIZE = 14;

export enum Align {
  Left = 'left',
  Center = 'center',
}

export interface Column<TRow> {
  readonly align?: Align;
  readonly background?: (row: TRow) => Color;
  readonly format?: string;
  readonly isBold?: boolean;
  readonly label: string;
  readonly value: (row: TRow) => Cell;
  readonly width: number;
}

export interface Table<TRow> {
  readonly columns: readonly Column<TRow>[];
  readonly headerRow: number;
  readonly rows: readonly TRow[];
}

export interface Titles {
  readonly name: string;
  readonly subtitle?: string;
  readonly title: string;
}

export function clearSheet(book: Book, { name, title, subtitle }: Titles): Sheet {
  const sheet = book.getSheetByName(name) ?? book.insertSheet(name);
  for (const banding of sheet.getBandings()) {
    banding.remove();
  }
  for (const chart of sheet.getCharts()) {
    sheet.removeChart(chart);
  }
  sheet.clear();
  sheet.clearConditionalFormatRules();
  sheet.getRange(1, 1).setValue(title).setFontSize(TITLE_SIZE).setFontWeight('bold');
  if (subtitle !== undefined) {
    sheet.getRange(2, 1).setValue(subtitle).setFontColor(Color.Subtitle);
  }
  return sheet;
}

export const styleHeader = (range: GoogleAppsScript.Spreadsheet.Range): void => {
  range.setFontWeight('bold').setFontColor(Color.White).setBackground(Color.Head);
};

export function writeHeader(sheet: Sheet, row: number, labels: readonly string[]): void {
  const range = sheet.getRange(row, 1, 1, labels.length).setValues([
    [
      ...labels,
    ],
  ]);
  styleHeader(range);
}

export function drawGrid<TRow>(sheet: Sheet, { headerRow, rows, columns }: Table<TRow>): void {
  sheet
    .getRange(headerRow, 1, rows.length + 1, columns.length)
    .setBorder(true, true, true, true, true, true, Color.Grid, SpreadsheetApp.BorderStyle.SOLID);
}

function formatColumn<TRow>(
  sheet: Sheet,
  column: Column<TRow>,
  start: readonly [
    number,
    number,
    number,
  ],
): void {
  const [row, index, count] = start;
  const range = sheet.getRange(row, index, count, 1);
  if (column.format !== undefined) {
    range.setNumberFormat(column.format);
  }
  if (column.align !== undefined) {
    range.setHorizontalAlignment(column.align);
  }
  if (column.isBold) {
    range.setFontWeight('bold');
  }
}

export function writeTable<TRow>(sheet: Sheet, table: Table<TRow>): void {
  const { columns, rows, headerRow } = table;
  writeHeader(
    sheet,
    headerRow,
    columns.map(({ label }) => label),
  );
  columns.forEach(({ width }, index) => {
    sheet.setColumnWidth(index + 1, width);
  });
  if (rows.length === 0) {
    return;
  }
  const range = sheet.getRange(headerRow + 1, 1, rows.length, columns.length);
  range.setValues(rows.map((row) => columns.map(({ value }) => value(row))));
  if (columns.some(({ background }) => background !== undefined)) {
    range.setBackgrounds(
      rows.map((row) => columns.map(({ background }) => background?.(row) ?? Color.White)),
    );
  }
  columns.forEach((column, index) => {
    formatColumn(sheet, column, [
      headerRow + 1,
      index + 1,
      rows.length,
    ]);
  });
}
