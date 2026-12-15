import type { YearRecord } from '../checks/build-year-records.ts';
import { Status } from '../checks/status.ts';
import { SheetName } from '../settings/archive-layout.ts';
import type { Column } from './sheet-table.ts';
import {
  Align,
  clearSheet,
  drawGrid,
  STATUS_COLORS,
  TEXT_FORMAT,
  writeTable,
} from './sheet-table.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const HEADER_ROW = 4;
const YEAR_WIDTH = 60;
const ITEM_WIDTH = 80;
const STATUS_WIDTH = 95;
const KEEP_WIDTH = 90;
const NOTES_WIDTH = 420;
const DEADLINES =
  'due in the next year: Months + KPiR after 21.01, Tax cert after 01.04, PIT-36 after 01.05, ' +
  'Health (DRA for April) after 21.05   ·   "not due" = deadline not reached yet';

const MARKS: Readonly<Record<Status, string>> = {
  [Status.Ok]: '✓',
  [Status.NotApplicable]: 'not due',
  [Status.Warn]: '⚠',
  [Status.Bad]: '✗',
  [Status.Info]: '✗',
  [Status.Pending]: 'not due',
};

const STATUS_LABELS: Readonly<Partial<Record<Status, string>>> = {
  [Status.Ok]: '✓ closed',
  [Status.NotApplicable]: 'in progress',
  [Status.Warn]: '⚠ check',
  [Status.Bad]: '✗ fix',
};

type Item = keyof YearRecord['statuses'];

const itemColumn = (label: string, item: Item): Column<YearRecord> => ({
  align: Align.Center,
  background: ({ statuses }) => STATUS_COLORS[statuses[item]],
  label,
  value: ({ statuses }) => MARKS[statuses[item]],
  width: ITEM_WIDTH,
});

const COLUMNS: readonly Column<YearRecord>[] = [
  {
    format: TEXT_FORMAT,
    isBold: true,
    label: 'Year',
    value: ({ year }) => year,
    width: YEAR_WIDTH,
  },
  {
    align: Align.Center,
    background: ({ statuses }) => STATUS_COLORS[statuses.months],
    label: 'Months OK',
    value: ({ months }) => months,
    width: ITEM_WIDTH,
  },
  itemColumn('KPiR', 'kpir'),
  itemColumn('Tax cert', 'taxCert'),
  itemColumn('PIT-36', 'pit36'),
  itemColumn('Health', 'health'),
  {
    align: Align.Center,
    background: ({ statuses }) => STATUS_COLORS[statuses.status],
    isBold: true,
    label: 'Status',
    value: ({ statuses }) => STATUS_LABELS[statuses.status] ?? '',
    width: STATUS_WIDTH,
  },
  {
    format: TEXT_FORMAT,
    label: 'Keep until',
    value: ({ keepUntil }) => keepUntil,
    width: KEEP_WIDTH,
  },
  {
    label: 'Notes',
    value: ({ issues }) => issues.join('; '),
    width: NOTES_WIDTH,
  },
];

export interface AnnualSheet {
  readonly checkedAt: string;
  readonly years: readonly YearRecord[];
}

export function writeAnnualSheet(book: Book, { years, checkedAt }: AnnualSheet): void {
  const sheet = clearSheet(book, {
    name: SheetName.Annual,
    subtitle: `${checkedAt}   ·   ${DEADLINES}`,
    title: 'JDG · Annual check',
  });
  const table = {
    columns: COLUMNS,
    headerRow: HEADER_ROW,
    rows: years,
  };
  writeTable(sheet, table);
  if (years.length > 0) {
    drawGrid(sheet, table);
  }
  sheet.setFrozenRows(HEADER_ROW);
}
