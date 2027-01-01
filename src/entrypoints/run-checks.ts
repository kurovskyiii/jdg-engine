import { FolderPath, SheetName } from '../archive/archive-layout.ts';
import { checkIsArchived } from '../archive/entry-status.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { periodFolder, Section } from '../archive/section.ts';
import { monthOf, monthRange, previousMonth } from '../calendar/month.ts';
import { buildCatalog } from '../catalog/build-catalog.ts';
import { paperTypes } from '../checks/awaited-documents.ts';
import { buildMonthRecords } from '../checks/build-month-records.ts';
import type { YearRecord } from '../checks/build-year-records.ts';
import { buildYearRecords } from '../checks/build-year-records.ts';
import { findIntegrityProblems, selectTracked } from '../checks/find-integrity-problems.ts';
import { selectUnchecked } from '../checks/find-unchecked.ts';
import type { MonthRecord } from '../checks/month-record.ts';
import { writeAnnualReport } from '../checks/write-annual-report.ts';
import { writeMonthlyReport } from '../checks/write-monthly-report.ts';
import type { MonthRow } from '../integrations/checklist-sheet.ts';
import { writeChecklistSheet } from '../integrations/checklist-sheet.ts';
import { checkedAt, today } from '../integrations/clock.ts';
import { readProfile, writeStatuses } from '../integrations/documents-sheet.ts';
import { checkIsDrawn, rememberDrawn } from '../integrations/drawn-state.ts';
import { folderUrl, listFiles, openFolder, openIndexBook } from '../integrations/drive-archive.ts';
import { formatAdjustments, formatIndex } from '../integrations/format-index.ts';
import { readAdjustments } from '../integrations/index-sheet.ts';
import { markTrashed, tidyArchive, withFigures } from '../integrations/maintain-archive.ts';
import { readFileStates } from '../integrations/read-file-states.ts';
import { sendReport, sheetLink } from '../integrations/send-report.ts';
import { writeSummarySheet } from '../integrations/summary-sheet.ts';
import type { Profile } from '../settings/rules.ts';
import type { Settings } from '../settings/settings.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const filedOf = (rows: readonly IndexRow[]): IndexRow[] =>
  rows.filter(({ status }) => checkIsArchived(status));

interface RecordsInput {
  readonly book: Book;
  readonly filed: readonly IndexRow[];
  readonly lastMonth: string;
}

function monthRecordsUpTo(
  settings: Profile,
  { book, filed, lastMonth }: RecordsInput,
): MonthRecord[] {
  return buildMonthRecords({
    adjustments: readAdjustments(book, settings),
    catalog: buildCatalog(settings),
    months: monthRange(settings.firstMonth, lastMonth),
    rows: filed,
    settings,
    today: today(settings),
  });
}

// Why: a single invoice opens from its amount, and several open as the folder that holds them.
const withFolders = (settings: Settings, records: readonly MonthRecord[]): MonthRow[] =>
  records.map((record) => {
    const { total, issues } = record.expenses;
    const folderOf = (section: Section): string | undefined =>
      folderUrl(
        settings,
        periodFolder({
          month: record.month,
          section,
        }),
      );
    return {
      ...record,
      expensesFolder: total > 0 || issues.length > 0 ? folderOf(Section.Expenses) : undefined,
      incomeFolder: record.income.invoices.length > 1 ? folderOf(Section.Income) : undefined,
    };
  });

const unsortedCount = (settings: Settings): number =>
  listFiles(
    openFolder(settings, {
      path: FolderPath.Unsorted,
    }),
  ).length;

const yearRecordsOf = (
  settings: Profile,
  filed: readonly IndexRow[],
  monthRecords: readonly MonthRecord[],
): YearRecord[] =>
  buildYearRecords({
    catalog: buildCatalog(settings),
    monthRecords,
    rows: filed,
    settings,
    today: today(settings),
  });

interface ChecklistInput {
  readonly filed: readonly IndexRow[];
  readonly integrity: readonly string[] | undefined;
}

function drawSheets(
  book: Book,
  settings: Profile,
  { filed, integrity }: ChecklistInput,
): MonthRecord[] {
  const records = monthRecordsUpTo(settings, {
    book,
    filed,
    lastMonth: monthOf(today(settings)),
  });
  writeChecklistSheet(book, {
    checkedAt: checkedAt(settings),
    integrity,
    paperTypes: paperTypes(settings.awaited),
    records: withFolders(settings, records),
    unchecked: selectUnchecked(filed).length,
    unreadRules: writeStatuses(book, settings),
    unsorted: unsortedCount(settings),
    years: yearRecordsOf(settings, filed, records),
  });
  writeSummarySheet(book, records);
  rememberDrawn(book, settings);
  return records;
}

// Why: the Checklist shows the month under way too and is redrawn whenever the inbox files
// something; the integrity of every file is still checked only on the 21st.
export function refreshChecklist(book: Book, settings: Profile): void {
  drawSheets(book, settings, {
    filed: filedOf(withFigures(book, settings, buildCatalog(settings))),
    integrity: undefined,
  });
}

// Why: a person corrects a field right in the Index, and the Checklist has to follow without waiting
// for the next document.
export function redrawIfStale(settings: Settings): void {
  const book = openIndexBook(settings);
  if (!checkIsDrawn(book, settings)) {
    tidyArchive(book, settings);
    refreshChecklist(book, readProfile(book, settings));
  }
}

// Why: on the 21st every month up to the last one is checked, and every archived file for integrity.
export function runMonthlyCheck(base: Settings): void {
  const book = openIndexBook(base);
  const settings = readProfile(book, base);
  const rows = withFigures(book, settings, buildCatalog(settings));
  const tracked = selectTracked(rows);
  const integrity = findIntegrityProblems(
    tracked,
    readFileStates(tracked.map(({ fileId }) => fileId)),
  );
  const records = drawSheets(book, settings, {
    filed: filedOf(rows),
    integrity,
  });
  formatIndex(book);
  formatAdjustments(book);
  if (settings.emailReports) {
    sendReport(
      writeMonthlyReport({
        integrity,
        link: sheetLink(book, SheetName.Checklist),
        month: previousMonth(today(settings)),
        records,
        unchecked: selectUnchecked(rows).length,
        unsorted: unsortedCount(settings),
      }),
    );
  }
}

// Why: on the 22nd the year-end documents of every year are checked for an e-mail, which goes out
// only when one is overdue; the Checklist was drawn with the same years the day before.
export function runAnnualCheck(base: Settings): void {
  const book = openIndexBook(base);
  const settings = readProfile(book, base);
  const filed = filedOf(withFigures(book, settings, buildCatalog(settings)));
  const years = yearRecordsOf(
    settings,
    filed,
    monthRecordsUpTo(settings, {
      book,
      filed,
      lastMonth: previousMonth(today(settings)),
    }),
  );
  const report = writeAnnualReport(years, sheetLink(book, SheetName.Checklist));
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
