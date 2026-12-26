import { yearOf } from '../calendar/month.ts';
import type { DocumentKey, MonthRecord } from '../checks/month-record.ts';
import { Status } from '../checks/status.ts';
import { SheetName } from '../settings/archive-layout.ts';
import { roundToCents } from '../text/parse-money.ts';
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
  'green = OK, yellow = check, red = missing / mismatch, blue = explained by Adjustments, ' +
  'violet ⏳ = not due yet   ·   a value opens its file, Expenses its folder   ·   ' +
  "Health = DRA health base equals last month's income (PIT-5)";

const STATUS_LABELS: Readonly<Partial<Record<Status, string>>> = {
  [Status.Ok]: '✓ OK',
  [Status.Warn]: '⚠ check',
  [Status.Bad]: '✗ fix',
  [Status.Pending]: '⏳ open',
};

const MISSING_MARKS: Readonly<Partial<Record<Status, string>>> = {
  [Status.Bad]: '✗',
  [Status.Pending]: '⏳',
};

// Why: a formula keeps the cell's number, so a linked amount still sums and keeps its format.
function linked(link: string | undefined, value: number | string): number | string {
  if (link === undefined) {
    return value;
  }
  const shown = typeof value === 'number' ? String(value) : `"${value}"`;
  return `=HYPERLINK("${link}", ${shown})`;
}

const tick = (status: Status): string => {
  if (status === Status.Ok) {
    return '✓';
  }
  return status === Status.Warn ? '⚠' : '—';
};

export interface MonthRow extends MonthRecord {
  readonly expensesFolder: string | undefined;
}

const colored =
  (key: keyof MonthRecord['statuses']) =>
  (record: MonthRecord): Color =>
    STATUS_COLORS[record.statuses[key]];

interface DocumentCell {
  readonly document: DocumentKey;
  readonly label: string;
  readonly status: keyof MonthRecord['statuses'];
}

const missingMark = (record: MonthRecord, status: DocumentCell['status']): string =>
  MISSING_MARKS[record.statuses[status]] ?? '';

const moneyColumn = (
  { label, status, document }: DocumentCell,
  value: (record: MonthRecord) => number,
): Column<MonthRecord> => ({
  background: colored(status),
  format: MONEY,
  label,
  value: (record) => {
    const amount = value(record);
    const link = record.links[document];
    if (amount) {
      return linked(link, amount);
    }
    return link ? linked(link, '✓') : missingMark(record, status);
  },
  width: MONEY_WIDTH,
});

const tickColumn = ({ label, status, document }: DocumentCell): Column<MonthRecord> => ({
  align: Align.Center,
  background: colored(status),
  label,
  value: (record) => {
    const link = record.links[document];
    return link ? linked(link, '✓') : missingMark(record, status);
  },
  width: UPP_WIDTH,
});

const COLUMNS: readonly Column<MonthRow>[] = [
  {
    align: Align.Left,
    format: MONTH_FORMAT,
    isBold: true,
    label: 'Month',
    value: ({ month }) => firstDayOf(month),
    width: MONTH_WIDTH,
  },
  moneyColumn(
    {
      document: 'invoice',
      label: 'Invoice',
      status: 'invoice',
    },
    ({ invoiced }) => invoiced,
  ),
  tickColumn({
    document: 'act',
    label: 'Act',
    status: 'act',
  }),
  moneyColumn(
    {
      document: 'received',
      label: 'Received',
      status: 'received',
    },
    ({ received }) => received,
  ),
  {
    background: colored('diff'),
    format: '0.0',
    label: 'Δ %',
    value: ({ diffPct }) => (diffPct === undefined ? '' : Math.round(diffPct * TENTHS) / TENTHS),
    width: NARROW_WIDTH,
  },
  {
    background: colored('expenses'),
    format: MONEY,
    label: 'Expenses',
    value: (record) => {
      const { total } = record.expenses;
      const shown = total || missingMark(record, 'expenses');
      return shown ? linked(record.expensesFolder, shown) : '';
    },
    width: MONEY_WIDTH,
  },
  {
    align: Align.Left,
    format: MONTH_FORMAT,
    label: 'DRA for',
    value: ({ period }) => firstDayOf(period),
    width: MONTH_WIDTH,
  },
  moneyColumn(
    {
      document: 'dra',
      label: 'DRA',
      status: 'dra',
    },
    ({ dra }) => dra,
  ),
  tickColumn({
    document: 'upp',
    label: 'UPP',
    status: 'upp',
  }),
  moneyColumn(
    {
      document: 'zus',
      label: 'ZUS paid',
      status: 'zus',
    },
    ({ zusPaid }) => zusPaid,
  ),
  {
    background: colored('offset'),
    format: MONEY,
    label: 'Offset',
    value: ({ offset }) => offset || '',
    width: MONEY_WIDTH,
  },
  {
    align: Align.Center,
    background: colored('health'),
    label: 'Health',
    value: ({ statuses }) => tick(statuses.health),
    width: NARROW_WIDTH,
  },
  moneyColumn(
    {
      document: 'pit5',
      label: 'PIT-5',
      status: 'pit',
    },
    ({ pit5 }) => pit5,
  ),
  moneyColumn(
    {
      document: 'pitPaid',
      label: 'PIT paid',
      status: 'pit',
    },
    ({ pitPaid }) => pitPaid,
  ),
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

// Why: each total stands under the column it adds up, so it shares the order and the width of the
// months above.
const TOTALS: Readonly<Record<string, (record: MonthRecord) => number>> = {
  Expenses: ({ expenses }) => expenses.total,
  Invoice: ({ invoiced }) => invoiced,
  Offset: ({ offset }) => offset,
  'PIT paid': ({ pitPaid }) => pitPaid,
  Received: ({ received }) => received,
  'ZUS paid': ({ zusPaid }) => zusPaid,
};
const TOTAL_COLUMNS = COLUMNS.slice(0, COLUMNS.findLastIndex(({ label }) => label in TOTALS) + 1);

const totalsOf = (records: readonly MonthRecord[]): (number | string)[] =>
  TOTAL_COLUMNS.slice(1).map(({ label }) => {
    const amountOf = TOTALS[label];
    return amountOf ? roundToCents(records.reduce((sum, record) => sum + amountOf(record), 0)) : '';
  });

// Why: totals per year stand below the months; the next free row after them is returned.
function writeYearTotals(sheet: Sheet, row: number, records: readonly MonthRecord[]): number {
  const years = [
    ...new Set(records.map(({ month }) => yearOf(month))),
  ].sort();
  writeHeader(
    sheet,
    row,
    TOTAL_COLUMNS.map(({ label }, index) => {
      if (index === 0) {
        return 'Year';
      }
      return label in TOTALS ? label : '';
    }),
  );
  years.forEach((year, index) => {
    const at = row + 1 + index;
    sheet
      .getRange(at, 1, 1, TOTAL_COLUMNS.length)
      .setValues([
        [
          year,
          ...totalsOf(records.filter(({ month }) => yearOf(month) === year)),
        ],
      ])
      .setBackground(Color.Total);
    sheet.getRange(at, 1).setNumberFormat(TEXT_FORMAT).setFontWeight('bold');
    sheet.getRange(at, 2, 1, TOTAL_COLUMNS.length - 1).setNumberFormat(MONEY);
  });
  return row + years.length + GAP;
}

export interface MonthlySheet {
  readonly checkedAt: string;
  readonly integrity: readonly string[] | undefined;
  readonly records: readonly MonthRow[];
  readonly unsorted: number;
}

export function writeMonthlySheet(
  book: Book,
  { records, unsorted, integrity, checkedAt }: MonthlySheet,
): void {
  const integrityNote =
    integrity === undefined
      ? 'integrity checked on the 21st'
      : `integrity problems: ${integrity.length}`;
  const sheet = clearSheet(book, {
    name: SheetName.Monthly,
    subtitle: `${checkedAt}   ·   unsorted files: ${unsorted}   ·   ${integrityNote}   ·   ${LEGEND}`,
    title: 'JDG · Monthly check',
  });
  const table = {
    columns: COLUMNS,
    headerRow: HEADER_ROW,
    rows: records,
  };
  writeTable(sheet, table);
  const after = writeYearTotals(sheet, HEADER_ROW + records.length + GAP, records);
  if (integrity && integrity.length > 0) {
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
