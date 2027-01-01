import { SheetName } from '../archive/archive-layout.ts';
import { typesWithMoney } from '../catalog/build-catalog.ts';
import type { ParsedRules, RuleColumn, RuleRow } from '../settings/parse-rules.ts';
import { parseRules, RULE_COLUMNS, RULE_IS_FINE, ruleRowsOf } from '../settings/parse-rules.ts';
import type { Profile } from '../settings/rules.ts';
import type { Settings } from '../settings/settings.ts';
import { sha256Of } from './read-document-text.ts';
import { Color, styleHeader, TEXT_FORMAT } from './sheet-table.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const FIRST_ROW = 2;
const STATUS_COLUMN = RULE_COLUMNS.indexOf('Status') + 1;
const WORDS_WIDTH = 420;
const NAME_WIDTH = 150;
const EXPECTED_WIDTH = 170;
const NUMBER_WIDTH = 95;
const STATUS_WIDTH = 320;
const WIDTHS: Readonly<Record<RuleColumn, number>> = {
  'Difference %': NUMBER_WIDTH,
  Expected: EXPECTED_WIDTH,
  Folder: NAME_WIDTH,
  Party: NAME_WIDTH,
  Status: STATUS_WIDTH,
  Type: NAME_WIDTH,
  Words: WORDS_WIDTH,
};
const NOTES: Readonly<Record<RuleColumn, string>> = {
  'Difference %':
    'For the client: how much a payment usually differs from its invoice, such as -11.',
  Expected:
    'Empty, "monthly" or "yearly by 1 April"; with ", optional" a missing document is shown but does not warn. "monthly" on a party makes it the client invoiced every month.',
  Folder: 'Empty for Contracts/<Party>, Annual, Company/… or Contracts/…',
  Party: 'The short name used in files and folders.',
  Status: 'Written by the engine: ✓ or what to correct.',
  Type: 'Empty to name a party. Otherwise the type of the document, such as Certificate, or Act-# when numbered.',
  Words:
    'What the document says. ";" = and, "|" = or, "#" = the number of the document. Words in capitals are looked for in capitals only.',
};

// Why: a cell may hold -11 as a number, while a rule is read as it is shown.
const readRuleRows = (book: Book): RuleRow[] =>
  ruleRowsOf(book.getSheetByName(SheetName.Rules)?.getDataRange().getDisplayValues() ?? []);

const RULES_STATE = 'RULES_STATE';

// Why: a document nobody could tell may be told by a new rule, so a change of the rules is noticed
// once.
export function takeRulesChange(book: Book): boolean {
  const properties = PropertiesService.getScriptProperties();
  const state = sha256Of(Utilities.newBlob(JSON.stringify(readRuleRows(book))));
  if (properties.getProperty(RULES_STATE) === state) {
    return false;
  }
  properties.setProperty(RULES_STATE, state);
  return true;
}

const parseSheet = (book: Book, settings: Settings): ParsedRules =>
  parseRules(readRuleRows(book), typesWithMoney(settings));

export const readProfile = (book: Book, settings: Settings): Profile => ({
  ...settings,
  ...parseSheet(book, settings).rules,
});

export function formatRules(book: Book): void {
  const sheet = book.getSheetByName(SheetName.Rules);
  if (!sheet) {
    return;
  }
  const header = sheet.getRange(1, 1, 1, RULE_COLUMNS.length);
  styleHeader(header);
  header.setNotes([
    RULE_COLUMNS.map((name) => NOTES[name]),
  ]);
  sheet.getRange('A:G').setNumberFormat(TEXT_FORMAT).setWrap(true).setVerticalAlignment('top');
  sheet.setFrozenRows(1);
  RULE_COLUMNS.forEach((name, index) => {
    sheet.setColumnWidth(index + 1, WIDTHS[name]);
  });
}

const colorOf = (status: string): Color => {
  if (status === '') {
    return Color.White;
  }
  return status === RULE_IS_FINE ? Color.Ok : Color.Bad;
};

// Why: whoever writes a rule sees beside it whether the engine understood it; the number of the rows
// it did not is returned.
export function writeRuleStatuses(book: Book, settings: Settings): number {
  const { statuses } = parseSheet(book, settings);
  const sheet = book.getSheetByName(SheetName.Rules);
  if (sheet && statuses.length > 0) {
    sheet
      .getRange(FIRST_ROW, STATUS_COLUMN, statuses.length, 1)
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
  return statuses.filter((status) => status !== '' && status !== RULE_IS_FINE).length;
}
