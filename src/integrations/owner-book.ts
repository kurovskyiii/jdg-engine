import { SheetName } from '../archive/archive-layout.ts';
import { typesWithMoney } from '../catalog/build-catalog.ts';
import type { RowReading } from '../settings/owner-table.ts';
import { rowsOf } from '../settings/owner-table.ts';
import type { Adjustment } from '../settings/parse-adjustments.ts';
import { ADJUSTMENTS, parseAdjustments } from '../settings/parse-adjustments.ts';
import type { ParsedDocuments } from '../settings/parse-documents.ts';
import { DOCUMENTS, parseDocuments } from '../settings/parse-documents.ts';
import type { ParsedParties } from '../settings/parse-parties.ts';
import { PARTIES, parseParties } from '../settings/parse-parties.ts';
import type { Profile } from '../settings/rules.ts';
import type { Settings } from '../settings/settings.ts';
import { formatOwnerSheet, readOwnerCells, writeStatuses } from './owner-sheet.ts';
import { sha256Of } from './read-document-text.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const RULES_STATE = 'RULES_STATE';

// Why: the owner answers three questions, each in its own sheet: who he deals with and how, what his
// special papers are told by, and what happened only once.
export const OWNER_SHEETS: readonly SheetName[] = [
  SheetName.Parties,
  SheetName.Documents,
  SheetName.Adjustments,
];

export function formatOwnerSheets(book: Book): void {
  formatOwnerSheet(book, {
    name: SheetName.Parties,
    table: PARTIES,
  });
  formatOwnerSheet(book, {
    name: SheetName.Documents,
    table: DOCUMENTS,
  });
  formatOwnerSheet(book, {
    name: SheetName.Adjustments,
    table: ADJUSTMENTS,
  });
}

// Why: a document nobody could tell may be told by a new rule, so a change of the rules is noticed
// once; the Status is the engine's own writing and changes nothing.
export function takeRulesChange(book: Book): boolean {
  const properties = PropertiesService.getScriptProperties();
  const rules = [
    rowsOf(PARTIES, readOwnerCells(book, SheetName.Parties)),
    rowsOf(DOCUMENTS, readOwnerCells(book, SheetName.Documents)),
  ];
  const state = sha256Of(Utilities.newBlob(JSON.stringify(rules)));
  if (properties.getProperty(RULES_STATE) === state) {
    return false;
  }
  properties.setProperty(RULES_STATE, state);
  return true;
}

export interface OwnerBook {
  readonly adjustments: readonly RowReading<Adjustment>[];
  readonly documents: ParsedDocuments;
  readonly parties: ParsedParties;
}

export const readOwnerBook = (book: Book, settings: Settings): OwnerBook => ({
  adjustments: parseAdjustments(readOwnerCells(book, SheetName.Adjustments)),
  documents: parseDocuments(readOwnerCells(book, SheetName.Documents), typesWithMoney(settings)),
  parties: parseParties(readOwnerCells(book, SheetName.Parties)),
});

export const profileOf = ({ documents, parties }: OwnerBook, settings: Settings): Profile => ({
  ...settings,
  awaited: [
    ...parties.awaited,
    ...documents.awaited,
  ],
  documents: documents.documents,
  parties: parties.parties,
});

const IDLE = 'explains nothing: no invoice or declaration of this party for this month';

const statusesOf = (readings: readonly RowReading<unknown>[]): string[] =>
  readings.map(({ status }) => status);

// Why: the number of the rows that are not understood, or explain nothing, is returned.
export function writeOwnerStatuses(
  book: Book,
  { adjustments, documents, parties }: OwnerBook,
  idle: readonly Adjustment[],
): number {
  const idleOnes = new Set<Adjustment | undefined>(idle);
  return (
    writeStatuses(book, SheetName.Parties, statusesOf(parties.readings)) +
    writeStatuses(book, SheetName.Documents, statusesOf(documents.readings)) +
    writeStatuses(
      book,
      SheetName.Adjustments,
      adjustments.map(({ status, value }) => (value && idleOnes.has(value) ? IDLE : status)),
    )
  );
}
