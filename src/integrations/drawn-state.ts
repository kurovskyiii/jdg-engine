import { SheetName } from '../archive/archive-layout.ts';
import type { Settings } from '../settings/settings.ts';
import { today } from './clock.ts';
import { sha256Of } from './read-document-text.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const DRAWN_STATE = 'DRAWN_STATE';

const properties = (): GoogleAppsScript.Properties.Properties =>
  PropertiesService.getScriptProperties();

// Why: the sheets are drawn from the Index, the Adjustments, the Documents and the day, so a change of any
// of them makes what is drawn stale.
function stateOf(book: Book, settings: Settings): string {
  const cells = [
    SheetName.Index,
    SheetName.Adjustments,
    SheetName.Documents,
  ].map((name) => book.getSheetByName(name)?.getDataRange().getValues());
  return sha256Of(
    Utilities.newBlob(
      JSON.stringify([
        today(settings),
        cells,
      ]),
    ),
  );
}

export const rememberDrawn = (book: Book, settings: Settings): void => {
  properties().setProperty(DRAWN_STATE, stateOf(book, settings));
};

export const checkIsDrawn = (book: Book, settings: Settings): boolean =>
  properties().getProperty(DRAWN_STATE) === stateOf(book, settings);
