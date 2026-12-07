import { yearOf } from '../calendar/month.ts';
import type { MonthRecord } from '../checks/month-record.ts';
import { Status } from '../checks/status.ts';
import { SheetName } from '../settings/archive-layout.ts';
import { firstDayOf } from './month-date.ts';
import type { Column } from './sheet-table.ts';
import {
  Align,
  Color,
  clearSheet,
  drawGrid,
  MONEY,
  MONTH_FORMAT,
  STATUS_COLORS,
  TEXT_FORMAT,
  writeHeader,
  writeTable,
} from './sheet-table.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;

const HEADER_ROW = 4;
const TENTHS = 10;
const GAP = 2;
const MONEY_WIDTH = 95;
const MONTH_WIDTH = 85;
const NARROW_WIDTH = 55;
const UPP_WIDTH = 45;
const STATUS_WIDTH = 80;
const NOTES_WIDTH = 460;
const LEGEND =
  'green = OK, yellow = check, red = missing / mismatch, blue = explained by Adjustments   ·   ' +
  "Health = DRA health base equals last month's income (PIT-5)";

const STATUS_LABELS: Readonly<Partial<Record<Status, string>>> = {
  [Status.Ok]: '✓ OK',
  [Status.Warn]: '⚠ check',
  [Status.Bad]: '✗ fix',
};

const tick = (status: Status): string => {
  if (status === Status.Ok) {
    return '✓';
  }
  return status === Status.Warn ? '⚠' : '—';
};

const orBlank = (amount: number): number | string => amount || '';

const colored =
  (key: keyof MonthRecord['statuses']) =>
  (record: MonthRecord): Color =>
    STATUS_COLORS[record.statuses[key]];

const moneyColumn = (
  label: string,
  value: (record: MonthRecord) => number,
  key: keyof MonthRecord['statuses'],
): Column<MonthRecord> => ({
  background: colored(key),
  format: MONEY,
  label,
  value: (record) => orBlank(value(record)),
  width: MONEY_WIDTH,
});

const COLUMNS: readonly Column<MonthRecord>[] = [
  {
    align: Align.Left,
    format: MONTH_FORMAT,
    isBold: true,
    label: 'Month',
    value: ({ month }) => firstDayOf(month),
    width: MONTH_WIDTH,
  },
  moneyColumn('Invoice', ({ invoiced }) => invoiced, 'invoice'),
  moneyColumn('Received', ({ received }) => received, 'received'),
  {
    background: colored('diff'),
    format: '0.0',
    label: 'Δ %',
    value: ({ diffPct }) => (diffPct === undefined ? '' : Math.round(diffPct * TENTHS) / TENTHS),
    width: NARROW_WIDTH,
  },
  {
    align: Align.Left,
    format: MONTH_FORMAT,
    label: 'DRA for',
    value: ({ period }) => firstDayOf(period),
    width: MONTH_WIDTH,
  },
  moneyColumn('DRA', ({ dra }) => dra, 'dra'),
  {
    align: Align.Center,
    background: colored('upp'),
    label: 'UPP',
    value: ({ hasUpp }) => (hasUpp ? '✓' : '—'),
    width: UPP_WIDTH,
  },
  moneyColumn('ZUS paid', ({ zusPaid }) => zusPaid, 'zus'),
  moneyColumn('Offset', ({ offset }) => offset, 'offset'),
  {
    align: Align.Center,
    background: colored('health'),
    label: 'Health',
    value: ({ statuses }) => tick(statuses.health),
    width: NARROW_WIDTH,
  },
  moneyColumn('PIT-5', ({ pit5 }) => pit5, 'pit'),
  moneyColumn('PIT paid', ({ pitPaid }) => pitPaid, 'pit'),
  {
    align: Align.Center,
    background: colored('status'),
    isBold: true,
    label: 'Status',
    value: ({ statuses }) => STATUS_LABELS[statuses.status] ?? '',
    width: STATUS_WIDTH,
  },
  {
    label: 'Notes',
    value: ({ issues }) => issues.join('; '),
    width: NOTES_WIDTH,
  },
];

interface YearTotal {
  invoiced: number;
  pit: number;
  received: number;
  zus: number;
}

function totalsByYear(records: readonly MonthRecord[]): Map<string, YearTotal> {
  const years = new Map<string, YearTotal>();
  for (const record of records) {
    const year = yearOf(record.month);
    const total = years.get(year) ?? {
      invoiced: 0,
      pit: 0,
      received: 0,
      zus: 0,
    };
    total.invoiced += record.invoiced;
    total.received += record.received;
    total.zus += record.zusPaid + record.offset;
    total.pit += record.pitPaid;
    years.set(year, total);
  }
  return years;
}

const TOTAL_LABELS = [
  'Year',
  'Invoiced',
  'Received',
  'ZUS',
  'PIT',
];

// Why: totals per year stand below the months; the next free row after them is returned.
function writeYearTotals(sheet: Sheet, row: number, records: readonly MonthRecord[]): number {
  const years = totalsByYear(records);
  writeHeader(sheet, row, TOTAL_LABELS);
  [
    ...years.keys(),
  ]
    .sort()
    .forEach((year, index) => {
      const total = years.get(year) ?? {
        invoiced: 0,
        pit: 0,
        received: 0,
        zus: 0,
      };
      const at = row + 1 + index;
      sheet
        .getRange(at, 1, 1, TOTAL_LABELS.length)
        .setValues([
          [
            year,
            total.invoiced,
            total.received,
            total.zus,
            total.pit,
          ],
        ])
        .setBackground(Color.Total);
      sheet.getRange(at, 1).setNumberFormat(TEXT_FORMAT).setFontWeight('bold');
      sheet.getRange(at, 2, 1, TOTAL_LABELS.length - 1).setNumberFormat(MONEY);
    });
  return row + years.size + GAP;
}

export interface MonthlySheet {
  readonly checkedAt: string;
  readonly integrity: readonly string[];
  readonly records: readonly MonthRecord[];
  readonly unsorted: number;
}

export function writeMonthlySheet(
  book: Book,
  { records, unsorted, integrity, checkedAt }: MonthlySheet,
): void {
  const sheet = clearSheet(book, {
    name: SheetName.Monthly,
    subtitle: `${checkedAt}   ·   unsorted files: ${unsorted}   ·   integrity problems: ${integrity.length}   ·   ${LEGEND}`,
    title: 'JDG · Monthly check',
  });
  const table = {
    columns: COLUMNS,
    headerRow: HEADER_ROW,
    rows: records,
  };
  writeTable(sheet, table);
  const after = writeYearTotals(sheet, HEADER_ROW + records.length + GAP, records);
  if (integrity.length > 0) {
    sheet
      .getRange(after, 1)
      .setValue('Integrity problems')
      .setFontWeight('bold')
      .setFontColor(Color.Alert);
    sheet.getRange(after + 1, 1, integrity.length, 1).setValues(
      integrity.map((problem) => [
        problem,
      ]),
    );
  }
  sheet.setFrozenRows(HEADER_ROW);
  drawGrid(sheet, table);
  book.setActiveSheet(sheet);
  book.moveActiveSheet(1);
}
