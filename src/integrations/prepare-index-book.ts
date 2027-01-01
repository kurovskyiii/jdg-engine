import { INDEX_COLUMNS, SheetName } from '../archive/archive-layout.ts';
import { RULE_COLUMNS } from '../settings/parse-rules.ts';
import type { Settings } from '../settings/settings.ts';
import { formatDocuments } from './documents-sheet.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const HEADERS: ReadonlyMap<SheetName, readonly string[]> = new Map<SheetName, readonly string[]>([
  [
    SheetName.Index,
    INDEX_COLUMNS,
  ],
  [
    SheetName.Log,
    [
      'time',
      'action',
      'from',
      'to',
      'notes',
    ],
  ],
  [
    SheetName.Adjustments,
    [
      'period',
      'party',
      'type',
      'amount',
      'comment',
      'document link',
    ],
  ],
  [
    SheetName.Documents,
    RULE_COLUMNS,
  ],
]);
const DEFAULT_SHEET = /^(Sheet|Лист|Arkusz)1$/;

export function prepareIndexBook(book: Book, { timeZone }: Settings): void {
  for (const name of Object.values(SheetName)) {
    const sheet = book.getSheetByName(name) ?? book.insertSheet(name);
    const header = HEADERS.get(name);
    if (header && sheet.getLastRow() === 0) {
      sheet.appendRow([
        ...header,
      ]);
      sheet.setFrozenRows(1);
    }
  }
  formatDocuments(book);
  for (const sheet of book
    .getSheets()
    .filter((candidate) => DEFAULT_SHEET.test(candidate.getName()))) {
    book.deleteSheet(sheet);
  }
  book.getSheetByName(SheetName.Index)?.getRange('C:C').setNumberFormat('@');
  book.getSheetByName(SheetName.Log)?.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
  book.setSpreadsheetLocale('en_GB');
  book.setSpreadsheetTimeZone(timeZone);
}
