import { FolderPath, SheetName } from '../archive/archive-layout.ts';
import { checkIsArchived } from '../archive/entry-status.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { periodFolder, Section } from '../archive/section.ts';
import { monthOf, monthRange, previousMonth } from '../calendar/month.ts';
import { buildCatalog } from '../catalog/build-catalog.ts';
import { buildMonthRecords } from '../checks/build-month-records.ts';
import type { YearRecord } from '../checks/build-year-records.ts';
import { buildYearRecords } from '../checks/build-year-records.ts';
import { findIntegrityProblems, selectTracked } from '../checks/find-integrity-problems.ts';
import { selectUnchecked } from '../checks/find-unchecked.ts';
import type { MonthRecord } from '../checks/month-record.ts';
import { writeAnnualReport } from '../checks/write-annual-report.ts';
import { writeMonthlyReport } from '../checks/write-monthly-report.ts';
import type { Catalog } from '../documents/catalog.ts';
import { DocType } from '../documents/doc-type.ts';
import type { MonthRow } from '../integrations/checklist-sheet.ts';
import { writeChecklistSheet } from '../integrations/checklist-sheet.ts';
import { checkedAt, today } from '../integrations/clock.ts';
import { checkIsDrawn, rememberDrawn } from '../integrations/drawn-state.ts';
import { folderUrl, listFiles, openFolder, openIndexBook } from '../integrations/drive-archive.ts';
import { formatIndex } from '../integrations/format-index.ts';
import { markTrashed, tidyArchive, withFigures } from '../integrations/maintain-archive.ts';
import type { OwnerBook } from '../integrations/owner-book.ts';
import { profileOf, readOwnerBook, writeOwnerStatuses } from '../integrations/owner-book.ts';
import { readFileStates } from '../integrations/read-file-states.ts';
import { sendReport, sheetLink } from '../integrations/send-report.ts';
import { writeSummarySheet } from '../integrations/summary-sheet.ts';
import type { Ledger } from '../ledger/build-ledger.ts';
import { buildLedger } from '../ledger/build-ledger.ts';
import { valuesOf } from '../settings/owner-table.ts';
import type { Profile } from '../settings/rules.ts';
import { Every } from '../settings/rules.ts';
import type { Settings } from '../settings/settings.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const filedOf = (rows: readonly IndexRow[]): IndexRow[] =>
  rows.filter(({ status }) => checkIsArchived(status));

// Why: everything a check looks at is read once, so the months and the years are judged by the same
// rows, rules and day.
interface Archive {
  readonly book: Book;
  readonly catalog: Catalog;
  readonly owner: OwnerBook;
  readonly rows: readonly IndexRow[];
  readonly settings: Profile;
}

function readArchive(book: Book, base: Settings): Archive {
  const owner = readOwnerBook(book, base);
  const settings = profileOf(owner, base);
  const catalog = buildCatalog(settings);
  return {
    book,
    catalog,
    owner,
    rows: withFigures(book, settings, catalog),
    settings,
  };
}

interface Records {
  readonly filed: readonly IndexRow[];
  readonly ledger: Ledger;
  readonly months: readonly MonthRecord[];
  readonly years: readonly YearRecord[];
}

function judgeArchive({ catalog, owner, rows, settings }: Archive, lastMonth: string): Records {
  const filed = filedOf(rows);
  const input = {
    awaited: settings.awaited,
    catalog,
    rows: filed,
    today: today(settings),
  };
  const ledger = buildLedger({
    ...input,
    adjustments: valuesOf(owner.adjustments),
    parties: settings.parties,
  });
  const months = buildMonthRecords({
    ...input,
    ledger,
    months: monthRange(settings.firstMonth, lastMonth),
  });
  return {
    filed,
    ledger,
    months,
    years: buildYearRecords({
      ...input,
      firstMonth: settings.firstMonth,
      monthRecords: months,
    }),
  };
}

// Why: a single invoice opens from its amount, and several open as the folder that holds them.
const withFolders = (settings: Settings, records: readonly MonthRecord[]): MonthRow[] =>
  records.map((record) => {
    const { debts, payments } = record.ledgers[Section.Expenses];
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
      expensesFolder: debts.length + payments.length > 0 ? folderOf(Section.Expenses) : undefined,
      incomeFolder:
        record.ledgers[Section.Income].debts.length > 1 ? folderOf(Section.Income) : undefined,
    };
  });

const unsortedCount = (settings: Settings): number =>
  listFiles(
    openFolder(settings, {
      path: FolderPath.Unsorted,
    }),
  ).length;

const papersOf = ({ awaited }: Profile): string[] =>
  awaited
    .filter(({ every, type }) => every === Every.Month && type !== DocType.Invoice)
    .map(({ type }) => type);

function drawSheets(archive: Archive, integrity: readonly string[] | undefined): Records {
  const { book, owner, settings } = archive;
  const records = judgeArchive(archive, monthOf(today(settings)));
  const { filed, ledger, months, years } = records;
  writeChecklistSheet(book, {
    checkedAt: checkedAt(settings),
    integrity,
    paperTypes: papersOf(settings),
    records: withFolders(settings, months),
    unchecked: selectUnchecked(filed).length,
    unreadRows: writeOwnerStatuses(book, owner, ledger.idle),
    unsorted: unsortedCount(settings),
    years,
  });
  writeSummarySheet(book, months);
  rememberDrawn(book, settings);
  return records;
}

// Why: the Checklist shows the month under way too and is redrawn whenever the inbox files
// something; the integrity of every file is still checked only on the 21st.
export function refreshChecklist(book: Book, settings: Settings): void {
  drawSheets(readArchive(book, settings), undefined);
}

// Why: a person corrects a field right in the Index, and the Checklist has to follow without waiting
// for the next document.
export function redrawIfStale(settings: Settings): void {
  const book = openIndexBook(settings);
  if (!checkIsDrawn(book, settings)) {
    tidyArchive(book, settings);
    refreshChecklist(book, settings);
  }
}

// Why: on the 21st every month up to the last one is checked, and every archived file for integrity.
export function runMonthlyCheck(settings: Settings): void {
  const book = openIndexBook(settings);
  const archive = readArchive(book, settings);
  const tracked = selectTracked(archive.rows);
  const integrity = findIntegrityProblems(
    tracked,
    readFileStates(tracked.map(({ fileId }) => fileId)),
  );
  const { months } = drawSheets(archive, integrity);
  formatIndex(book);
  if (settings.emailReports) {
    sendReport(
      writeMonthlyReport({
        integrity,
        link: sheetLink(book, SheetName.Checklist),
        month: previousMonth(today(settings)),
        records: months,
        unchecked: selectUnchecked(archive.rows).length,
        unsorted: unsortedCount(settings),
      }),
    );
  }
}

// Why: on the 22nd the year-end documents of every year are checked for an e-mail, which goes out
// only when one is overdue; the Checklist was drawn with the same years the day before.
export function runAnnualCheck(settings: Settings): void {
  const book = openIndexBook(settings);
  const { years } = judgeArchive(readArchive(book, settings), previousMonth(today(settings)));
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
