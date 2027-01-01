import { SheetName } from '../archive/archive-layout.ts';
import { knownTypes } from '../catalog/build-catalog.ts';
import type { ParsedRules, RuleColumn } from '../settings/parse-rules.ts';
import {
  EXPECTED_CHOICES,
  parseRules,
  RULE_COLUMNS,
  RULE_HINTS,
  RULE_IS_FINE,
  ruleRowsOf,
} from '../settings/parse-rules.ts';
import type { Profile } from '../settings/rules.ts';
import type { Settings } from '../settings/settings.ts';
import { sha256Of } from './read-document-text.ts';
import { Color, styleHeader, TEXT_FORMAT } from './sheet-table.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;

const HINT_ROW = 2;
const FIRST_ROW = 3;
const RULES_STATE = 'RULES_STATE';
const WIDTHS: Readonly<Record<RuleColumn, number>> = {
  Document: 160,
  Expected: 190,
  Folder: 170,
  'Must contain': 300,
  'Number after': 220,
  Party: 130,
  Status: 300,
  'Written as': 240,
};

const columnOf = (name: RuleColumn): number => RULE_COLUMNS.indexOf(name) + 1;

const sheetOf = (book: Book): Sheet | null => book.getSheetByName(SheetName.Documents);

// Why: a date or a number typed into a cell is read as it is shown.
const readCells = (book: Book): string[][] =>
  sheetOf(book)?.getDataRange().getDisplayValues() ?? [];

// Why: a document nobody could tell may be told by a new rule, so a change of the rules is noticed
// once; the Status is the engine's own writing and changes nothing.
export function takeRulesChange(book: Book): boolean {
  const properties = PropertiesService.getScriptProperties();
  const state = sha256Of(Utilities.newBlob(JSON.stringify(ruleRowsOf(readCells(book)))));
  if (properties.getProperty(RULES_STATE) === state) {
    return false;
  }
  properties.setProperty(RULES_STATE, state);
  return true;
}

const parseSheet = (book: Book, settings: Settings): ParsedRules =>
  parseRules(ruleRowsOf(readCells(book)), knownTypes(settings));

export const readProfile = (book: Book, settings: Settings): Profile => ({
  ...settings,
  ...parseSheet(book, settings).rules,
});

export function formatDocuments(book: Book): void {
  const sheet = sheetOf(book);
  if (!sheet) {
    return;
  }
  const rows = sheet.getMaxRows();
  styleHeader(sheet.getRange(1, 1, 1, RULE_COLUMNS.length));
  sheet
    .getRange(1, 1, rows, RULE_COLUMNS.length)
    .setNumberFormat(TEXT_FORMAT)
    .setWrap(true)
    .setVerticalAlignment('top');
  sheet
    .getRange(HINT_ROW, 1, 1, RULE_COLUMNS.length)
    .setValues([
      RULE_COLUMNS.map((name) => RULE_HINTS[name]),
    ])
    .setFontColor(Color.Subtitle)
    .setFontStyle('italic');
  // Why: the list shows what may be written, and a date of the owner's own is no mistake.
  sheet.getRange(FIRST_ROW, columnOf('Expected'), rows - HINT_ROW, 1).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(
        [
          ...EXPECTED_CHOICES,
        ],
        true,
      )
      .setAllowInvalid(true)
      .build(),
  );
  sheet.setFrozenRows(HINT_ROW);
  for (const name of RULE_COLUMNS) {
    sheet.setColumnWidth(columnOf(name), WIDTHS[name]);
  }
}

const colorOf = (status: string): Color => {
  if (status === '') {
    return Color.White;
  }
  return status.startsWith(RULE_IS_FINE) ? Color.Ok : Color.Bad;
};

// Why: whoever describes a document sees beside it whether the engine understood it; the number of the
// rows it did not is returned.
export function writeStatuses(book: Book, settings: Settings): number {
  const statuses = parseSheet(book, settings).statuses.slice(1);
  if (statuses.length > 0) {
    sheetOf(book)
      ?.getRange(FIRST_ROW, columnOf('Status'), statuses.length, 1)
      .setValues(
        statuses.map((status) => [
          status,
        ]),
      )
      .setBackgrounds(
        statuses.map((status) => [
          colorOf(status),
        ]),
      );
  }
  return statuses.filter((status) => status !== '' && !status.startsWith(RULE_IS_FINE)).length;
}
