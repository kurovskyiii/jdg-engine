import { monthOf, monthRange, previousMonth } from '../calendar/month.ts';
import { buildMonthRecords } from '../checks/build-month-records.ts';
import { buildYearRecords } from '../checks/build-year-records.ts';
import { findIntegrityProblems, selectTracked } from '../checks/find-integrity-problems.ts';
import type { IndexRow } from '../checks/index-row.ts';
import type { MonthRecord } from '../checks/month-record.ts';
import { writeAnnualReport } from '../checks/write-annual-report.ts';
import { writeMonthlyReport } from '../checks/write-monthly-report.ts';
import { Section } from '../documents/document-rule.ts';
import { writeAnnualSheet } from '../integrations/annual-sheet.ts';
import { checkedAt, today } from '../integrations/clock.ts';
import { folderUrl, listFiles, openFolder, openIndexBook } from '../integrations/drive-archive.ts';
import { formatAdjustments, formatIndex } from '../integrations/format-index.ts';
import { readAdjustments, readIndexRows } from '../integrations/index-sheet.ts';
import { markTrashed, withFigures } from '../integrations/maintain-archive.ts';
import type { MonthRow } from '../integrations/monthly-sheet.ts';
import { writeMonthlySheet } from '../integrations/monthly-sheet.ts';
import { readFileStates } from '../integrations/read-file-states.ts';
import { sendReport, sheetLink } from '../integrations/send-report.ts';
import { writeSummarySheet } from '../integrations/summary-sheet.ts';
import { EntryStatus } from '../planning/plan-entry.ts';
import { FolderPath, SheetName } from '../settings/archive-layout.ts';
import type { Settings } from '../settings/settings.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const filedOf = (rows: readonly IndexRow[]): IndexRow[] =>
  rows.filter(({ status }) => status === EntryStatus.Filed);

interface RecordsInput {
  readonly book: Book;
  readonly filed: readonly IndexRow[];
  readonly lastMonth: string;
}

function monthRecordsUpTo(
  settings: Settings,
  { book, filed, lastMonth }: RecordsInput,
): MonthRecord[] {
  return buildMonthRecords({
    adjustments: readAdjustments(book, settings),
    months: monthRange(settings.firstMonth, lastMonth),
    rows: filed,
    settings,
    today: today(settings),
  });
}

const withExpensesFolder = (settings: Settings, records: readonly MonthRecord[]): MonthRow[] =>
  records.map((record) => {
    const { total, issues } = record.expenses;
    const hasExpenses = total > 0 || issues.length > 0;
    return {
      ...record,
      expensesFolder: hasExpenses
        ? folderUrl(settings, `Periods/${record.month.replace('-', '/')}/${Section.Expenses}`)
        : undefined,
    };
  });

const unsortedCount = (settings: Settings): number =>
  listFiles(
    openFolder(settings, {
      path: FolderPath.Unsorted,
    }),
  ).length;

// Why: the Monthly sheet is a checklist, so it shows the month under way too and is redrawn whenever
// the inbox files something; the integrity of every file is still checked only on the 21st.
export function refreshMonthlySheet(book: Book, settings: Settings): void {
  const filed = filedOf(withFigures(book, readIndexRows(book, settings)));
  const records = monthRecordsUpTo(settings, {
    book,
    filed,
    lastMonth: monthOf(today(settings)),
  });
  writeMonthlySheet(book, {
    checkedAt: checkedAt(settings),
    integrity: undefined,
    records: withExpensesFolder(settings, records),
    unsorted: unsortedCount(settings),
  });
  writeSummarySheet(book, records);
}

// Why: on the 21st every month up to the last one is checked, and every archived file for integrity.
export function runMonthlyCheck(settings: Settings): void {
  const book = openIndexBook(settings);
  const rows = withFigures(book, readIndexRows(book, settings));
  const records = monthRecordsUpTo(settings, {
    book,
    filed: filedOf(rows),
    lastMonth: monthOf(today(settings)),
  });
  const tracked = selectTracked(rows);
  const integrity = findIntegrityProblems(
    tracked,
    readFileStates(tracked.map(({ fileId }) => fileId)),
  );
  const unsorted = unsortedCount(settings);
  writeMonthlySheet(book, {
    checkedAt: checkedAt(settings),
    integrity,
    records: withExpensesFolder(settings, records),
    unsorted,
  });
  writeSummarySheet(book, records);
  formatIndex(book);
  formatAdjustments(book);
  if (settings.emailReports) {
    sendReport(
      writeMonthlyReport({
        integrity,
        link: sheetLink(book, SheetName.Monthly),
        month: previousMonth(today(settings)),
        records,
        unsorted,
      }),
    );
  }
}

// Why: on the 22nd the year-end documents of every year are checked; a mail goes out only when one
// is overdue.
export function runAnnualCheck(settings: Settings): void {
  const book = openIndexBook(settings);
  const filed = filedOf(withFigures(book, readIndexRows(book, settings)));
  const years = buildYearRecords({
    monthRecords: monthRecordsUpTo(settings, {
      book,
      filed,
      lastMonth: previousMonth(today(settings)),
    }),
    rows: filed,
    settings,
    today: today(settings),
  });
  writeAnnualSheet(book, {
    checkedAt: checkedAt(settings),
    years,
  });
  const report = writeAnnualReport(years, sheetLink(book, SheetName.Annual));
  if (settings.emailReports && report) {
    sendReport(report);
  }
}

export function forgetTrashedFiles(settings: Settings): void {
  const book = openIndexBook(settings);
  const count = markTrashed(book);
  formatIndex(book);
  Logger.log('Marked %s trashed files as deleted.', count);
}
