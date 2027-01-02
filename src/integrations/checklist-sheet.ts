import { SheetName } from '../archive/archive-layout.ts';
import { Section } from '../archive/section.ts';
import { Status } from '../archive/status.ts';
import { yearOf } from '../calendar/month.ts';
import type { YearRecord } from '../checks/build-year-records.ts';
import type { DocumentKey, MonthRecord } from '../checks/month-record.ts';
import { roundToCents } from '../text/parse-money.ts';
import { firstDayOf } from './month-date.ts';
import type { Column, Table } from './sheet-table.ts';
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
  [Status.Warn]: '✗',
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
  readonly incomeFolder: string | undefined;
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
  value: (record: MonthRow) => number,
): Column<MonthRow> => ({
  background: colored(status),
  format: MONEY,
  label,
  value: (record) => {
    const amount = value(record);
    const isIncome = document === 'invoice' || document === 'received';
    const link = (isIncome ? record.incomeFolder : undefined) ?? record.links[document];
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

const owedIn =
  (section: Section) =>
  ({ ledgers }: MonthRecord): number =>
    ledgers[section].owed;

const paidIn =
  (section: Section) =>
  ({ ledgers }: MonthRecord): number =>
    ledgers[section].paid;

const offsetOf = ({ ledgers }: MonthRecord): number => ledgers[Section.Zus].explained;

const columnsWith = (papersLabel: string | undefined): readonly Column<MonthRow>[] => [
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
    owedIn(Section.Income),
  ),
  ...(papersLabel === undefined
    ? []
    : [
        tickColumn({
          document: 'papers',
          label: papersLabel,
          status: 'papers',
        }),
      ]),
  moneyColumn(
    {
      document: 'received',
      label: 'Received',
      status: 'received',
    },
    paidIn(Section.Income),
  ),
  {
    background: colored('diff'),
    format: '0.0',
    label: 'Δ %',
    value: ({ ledgers }) => {
      const { differencePct } = ledgers[Section.Income];
      return differencePct === undefined ? '' : Math.round(differencePct * TENTHS) / TENTHS;
    },
    width: NARROW_WIDTH,
  },
  {
    background: colored('expenses'),
    format: MONEY,
    label: 'Expenses',
    value: (record) => {
      const shown = paidIn(Section.Expenses)(record) || missingMark(record, 'expenses');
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
    owedIn(Section.Zus),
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
    paidIn(Section.Zus),
  ),
  {
    background: colored('offset'),
    format: MONEY,
    label: 'Offset',
    value: (record) => offsetOf(record) || '',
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
    owedIn(Section.Pit),
  ),
  moneyColumn(
    {
      document: 'pitPaid',
      label: 'PIT paid',
      status: 'pit',
    },
    paidIn(Section.Pit),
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
  Expenses: paidIn(Section.Expenses),
  Invoice: owedIn(Section.Income),
  Offset: offsetOf,
  'PIT paid': paidIn(Section.Pit),
  Received: paidIn(Section.Income),
  'ZUS paid': paidIn(Section.Zus),
};

const YEAR_LABELS: Readonly<Partial<Record<Status, string>>> = {
  ...STATUS_LABELS,
  [Status.Pending]: 'in progress',
  [Status.Ok]: '✓ closed',
};

const notesOf = ({ issues, pending, keepUntil, year }: YearRecord): string =>
  [
    ...issues.map((issue) => issue.replace(`${year}: `, '')),
    ...(pending.length > 0
      ? [
          `still to come: ${pending.join(', ')}`,
        ]
      : []),
    `keep until ${keepUntil}`,
  ].join('; ');

function yearCells(
  record: YearRecord,
  months: readonly MonthRecord[],
  columns: readonly Column<MonthRow>[],
): (number | string)[] {
  return columns.map(({ label }, index) => {
    if (index === 0) {
      return record.year;
    }
    if (label === 'Status') {
      return YEAR_LABELS[record.statuses.status] ?? '';
    }
    if (label === 'Notes') {
      return notesOf(record);
    }
    const amountOf = TOTALS[label];
    return amountOf ? roundToCents(months.reduce((sum, month) => sum + amountOf(month), 0)) : '';
  });
}

// Why: a year stands below the months with its totals and tells whether it may be closed, which also
// takes its year-end documents; the next free row after the years is returned.
function writeYears(
  sheet: Sheet,
  row: number,
  { columns, records, years }: Checklist & Pick<Table<MonthRow>, 'columns'>,
): number {
  const statusColumn = columns.findIndex(({ label }) => label === 'Status') + 1;
  writeHeader(
    sheet,
    row,
    columns.map(({ label }, index) => {
      if (index === 0) {
        return 'Year';
      }
      return label in TOTALS || label === 'Status' || label === 'Notes' ? label : '';
    }),
  );
  years.forEach((record, index) => {
    const at = row + 1 + index;
    sheet
      .getRange(at, 1, 1, columns.length)
      .setValues([
        yearCells(
          record,
          records.filter(({ month }) => yearOf(month) === record.year),
          columns,
        ),
      ])
      .setBackground(Color.Total);
    sheet.getRange(at, 1).setNumberFormat(TEXT_FORMAT).setFontWeight('bold');
    sheet.getRange(at, 2, 1, statusColumn - 2).setNumberFormat(MONEY);
    sheet
      .getRange(at, statusColumn)
      .setBackground(STATUS_COLORS[record.statuses.status])
      .setFontWeight('bold')
      .setHorizontalAlignment(Align.Center);
  });
  return row + years.length + GAP;
}

// Why: one column shows the owner's own monthly papers, under their name when they are of one type, and
// none is there for an owner who waits for no such paper.
function papersLabelOf(types: readonly string[]): string | undefined {
  const [only, ...others] = new Set(types);
  return others.length === 0 ? only : 'Papers';
}

export interface Checklist {
  readonly checkedAt: string;
  readonly integrity: readonly string[] | undefined;
  readonly paperTypes: readonly string[];
  readonly records: readonly MonthRow[];
  readonly unchecked: number;
  readonly unreadRows: number;
  readonly unsorted: number;
  readonly years: readonly YearRecord[];
}

export function writeChecklistSheet(book: Book, checklist: Checklist): void {
  const { records, unchecked, unreadRows, unsorted, integrity, checkedAt } = checklist;
  const columns = columnsWith(papersLabelOf(checklist.paperTypes));
  const integrityNote =
    integrity === undefined
      ? 'integrity checked on the 21st'
      : `integrity problems: ${integrity.length}`;
  const rulesNote =
    unreadRows > 0
      ? `rows to correct in Parties, Documents or Adjustments: ${unreadRows}   ·   `
      : '';
  const sheet = clearSheet(book, {
    name: SheetName.Checklist,
    subtitle: `${checkedAt}   ·   unsorted files: ${unsorted}   ·   files to check: ${unchecked}   ·   ${rulesNote}${integrityNote}   ·   ${LEGEND}`,
    title: 'JDG · Checklist',
  });
  const table = {
    columns,
    headerRow: HEADER_ROW,
    rows: records,
  };
  writeTable(sheet, table);
  const after = writeYears(sheet, HEADER_ROW + records.length + GAP, {
    ...checklist,
    columns,
  });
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
