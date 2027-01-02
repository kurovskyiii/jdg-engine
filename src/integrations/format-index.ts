import type { IndexColumn } from '../archive/archive-layout.ts';
import { INDEX_COLUMNS, SheetName } from '../archive/archive-layout.ts';
import { EntryStatus } from '../archive/entry-status.ts';
import { textOf } from './index-sheet.ts';
import { Color, MONEY, styleHeader } from './sheet-table.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;

const FIRST_ROW = 2;
const SHARE = '0.##%';
const ISO_DATE = /^(\d{4})-(\d\d)-(\d\d)$/;
const HIDDEN: readonly IndexColumn[] = [
  'added',
  'group',
  'sha256',
  'fileId',
  'url',
  'rule',
  'confidence',
  'originalName',
  'data',
  'due',
];
const DATE_WIDTH = 90;
const PERIOD_WIDTH = 70;
const FOLDER_WIDTH = 170;
const FILE_NAME_WIDTH = 360;
const NOTES_WIDTH = 260;
const WIDTHS: ReadonlyMap<IndexColumn, number> = new Map<IndexColumn, number>([
  [
    'date',
    DATE_WIDTH,
  ],
  [
    'period',
    PERIOD_WIDTH,
  ],
  [
    'folder',
    FOLDER_WIDTH,
  ],
  [
    'fileName',
    FILE_NAME_WIDTH,
  ],
  [
    'notes',
    NOTES_WIDTH,
  ],
]);
const STATUS_COLORS: ReadonlyMap<string, Color> = new Map([
  [
    EntryStatus.Filed,
    Color.Ok,
  ],
  [
    EntryStatus.Check,
    Color.Warn,
  ],
  [
    EntryStatus.Unsorted,
    Color.Bad,
  ],
  [
    EntryStatus.Deleted,
    Color.Deleted,
  ],
]);
enum AdjustmentColumn {
  Period = 1,
  Type = 3,
  Amount = 4,
  Comment = 5,
  Link = 6,
}
const PERIOD_COLUMN_WIDTH = 80;
const TYPE_WIDTH = 140;
const COMMENT_WIDTH = 520;
const LINK_WIDTH = 320;
const ADJUSTMENT_WIDTHS: ReadonlyMap<AdjustmentColumn, number> = new Map([
  [
    AdjustmentColumn.Period,
    PERIOD_COLUMN_WIDTH,
  ],
  [
    AdjustmentColumn.Type,
    TYPE_WIDTH,
  ],
  [
    AdjustmentColumn.Comment,
    COMMENT_WIDTH,
  ],
  [
    AdjustmentColumn.Link,
    LINK_WIDTH,
  ],
]);

const columnOf = (name: IndexColumn): number => INDEX_COLUMNS.indexOf(name) + 1;

function linkFileNames(sheet: Sheet, count: number): void {
  const names = sheet.getRange(FIRST_ROW, columnOf('fileName'), count, 1);
  const urls: unknown[][] = sheet.getRange(FIRST_ROW, columnOf('url'), count, 1).getValues();
  const values: unknown[][] = names.getValues();
  names.setRichTextValues(
    values.map(([name], index) => {
      const link = SpreadsheetApp.newRichTextValue().setText(textOf(name));
      const url = textOf(urls[index]?.[0]);
      if (url) {
        link.setLinkUrl(url);
      }
      return [
        link.build(),
      ];
    }),
  );
}

function writeDates(sheet: Sheet, count: number): void {
  const dates = sheet.getRange(FIRST_ROW, columnOf('date'), count, 1);
  const values: unknown[][] = dates.getValues();
  dates
    .setValues(
      values.map(([value]) => {
        const [, year, month, day] = ISO_DATE.exec(textOf(value)) ?? [];
        return [
          year ? new Date(Number(year), Number(month) - 1, Number(day)) : value,
        ];
      }),
    )
    .setNumberFormat('yyyy-mm-dd')
    .setHorizontalAlignment('left');
}

function styleIndex(sheet: Sheet, count: number): void {
  const width = INDEX_COLUMNS.length;
  for (const banding of sheet.getBandings()) {
    banding.remove();
  }
  sheet
    .getRange(1, 1, count + 1, width)
    .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  sheet.getRange(1, 1, 1, width).setFontWeight('bold');
  sheet.getFilter()?.remove();
  sheet.getRange(1, 1, count + 1, width).createFilter();
  sheet.getRange(FIRST_ROW, columnOf('amount'), count, 1).setNumberFormat(MONEY);
  sheet.getRange(FIRST_ROW, columnOf('period'), count, 1).setHorizontalAlignment('left');
  sheet.getRange(FIRST_ROW, columnOf('added'), count, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  for (const name of HIDDEN) {
    sheet.hideColumns(columnOf(name));
  }
  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(columnOf('fileName'));
  for (const [name, columnWidth] of WIDTHS) {
    sheet.setColumnWidth(columnOf(name), columnWidth);
  }
  const status = sheet.getRange(FIRST_ROW, columnOf('status'), count, 1);
  const statuses: unknown[][] = status.getValues();
  status.setBackgrounds(
    statuses.map(([value]) => [
      STATUS_COLORS.get(textOf(value)) ?? Color.NotApplicable,
    ]),
  );
}

// Why: a person reads the Index newest first, opens a file from its name and needs no technical
// columns.
export function formatIndex(book: Book): void {
  const sheet = book.getSheetByName(SheetName.Index);
  if (!sheet || sheet.getLastRow() < FIRST_ROW) {
    return;
  }
  const count = sheet.getLastRow() - 1;
  sheet.getRange(FIRST_ROW, 1, count, INDEX_COLUMNS.length).sort([
    {
      ascending: false,
      column: columnOf('date'),
    },
    {
      ascending: true,
      column: columnOf('fileName'),
    },
  ]);
  linkFileNames(sheet, count);
  writeDates(sheet, count);
  styleIndex(sheet, count);
}

export function formatAdjustments(book: Book): void {
  const sheet = book.getSheetByName(SheetName.Adjustments);
  if (!sheet || sheet.getLastRow() < 1) {
    return;
  }
  const count = Math.max(sheet.getLastRow() - 1, 1);
  styleHeader(sheet.getRange(1, 1, 1, AdjustmentColumn.Link));
  sheet.getRange(FIRST_ROW, AdjustmentColumn.Period, count, 1).setNumberFormat('yyyy-mm');
  const amounts = sheet.getRange(FIRST_ROW, AdjustmentColumn.Amount, count, 1);
  amounts.setNumberFormats(
    amounts.getDisplayValues().map(([shown = '']) => [
      shown.endsWith('%') ? SHARE : MONEY,
    ]),
  );
  sheet.setFrozenRows(1);
  for (const [column, columnWidth] of ADJUSTMENT_WIDTHS) {
    sheet.setColumnWidth(column, columnWidth);
  }
}
