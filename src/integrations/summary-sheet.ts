import { SheetName } from '../archive/archive-layout.ts';
import { Section } from '../archive/section.ts';
import type { MonthRecord } from '../checks/month-record.ts';
import { roundToCents, sumOf } from '../text/parse-money.ts';
import { firstDayOf } from './month-date.ts';
import type { Column } from './sheet-table.ts';
import { Align, clearSheet, MONEY, MONTH_FORMAT, writeTable } from './sheet-table.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const HEADER_ROW = 3;
const MONTH_WIDTH = 85;
const AMOUNT_WIDTH = 100;
const CHART_COLUMN = 8;
const CHART_WIDTH = 760;
const CHART_HEIGHT = 380;

enum SeriesColor {
  Received = '#6aa84f',
  Expenses = '#8e7cc3',
  Zus = '#e69138',
  Pit = '#3c78d8',
}

const amountColumn = (
  label: string,
  value: (record: MonthRecord) => number,
): Column<MonthRecord> => ({
  format: MONEY,
  label,
  value,
  width: AMOUNT_WIDTH,
});

// Why: money is shown in the month it moved, whatever it was for.
const cashOf =
  (section: Section) =>
  ({ ledgers }: MonthRecord): number =>
    ledgers[section].cash;

// Why: the amounts keep the order they have in the Checklist sheet.
const COLUMNS: readonly Column<MonthRecord>[] = [
  {
    align: Align.Left,
    format: MONTH_FORMAT,
    isBold: true,
    label: 'Month',
    value: ({ month }) => firstDayOf(month),
    width: MONTH_WIDTH,
  },
  amountColumn('Received', cashOf(Section.Income)),
  amountColumn('Expenses', cashOf(Section.Expenses)),
  amountColumn('ZUS', cashOf(Section.Zus)),
  amountColumn('PIT', cashOf(Section.Pit)),
  amountColumn('Left', (record) =>
    roundToCents(
      cashOf(Section.Income)(record) -
        sumOf(
          [
            Section.Expenses,
            Section.Zus,
            Section.Pit,
          ].map((section) => cashOf(section)(record)),
        ),
    ),
  ),
];

const SERIES: readonly SeriesColor[] = [
  SeriesColor.Received,
  SeriesColor.Expenses,
  SeriesColor.Zus,
  SeriesColor.Pit,
];

export function writeSummarySheet(book: Book, records: readonly MonthRecord[]): void {
  const sheet = clearSheet(book, {
    name: SheetName.Summary,
    title: 'JDG · Money per month',
  });
  writeTable(sheet, {
    columns: COLUMNS,
    headerRow: HEADER_ROW,
    rows: records,
  });
  if (records.length > 0) {
    sheet
      .getRange(HEADER_ROW + 1, 1, records.length, COLUMNS.length)
      .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
    sheet.insertChart(
      sheet
        .newChart()
        .asColumnChart()
        .setTitle('Received vs Expenses vs ZUS vs PIT per month')
        .setColors([
          ...SERIES,
        ])
        .setLegendPosition(Charts.Position.TOP)
        .setXAxisTitle('')
        .setYAxisTitle('PLN')
        .addRange(sheet.getRange(HEADER_ROW, 1, records.length + 1, SERIES.length + 1))
        .setNumHeaders(1)
        .setPosition(HEADER_ROW, CHART_COLUMN, 0, 0)
        .setOption('width', CHART_WIDTH)
        .setOption('height', CHART_HEIGHT)
        .build(),
    );
  }
  SERIES.forEach((color, index) => {
    sheet.getRange(HEADER_ROW, index + 2).setBackground(color);
  });
  sheet.setFrozenRows(HEADER_ROW);
}
