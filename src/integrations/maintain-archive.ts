import { EntryStatus } from '../archive/entry-status.ts';
import type { Figures } from '../archive/figures.ts';
import { writeFigures } from '../archive/figures-json.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { checkIsCorrection } from '../archive/variant.ts';
import { buildCatalog } from '../catalog/build-catalog.ts';
import type { Catalog } from '../documents/catalog.ts';
import type { DocumentKind } from '../documents/document-kind.ts';
import type { Realignment } from '../planning/align-names.ts';
import { alignNames } from '../planning/align-names.ts';
import { alignParties } from '../planning/align-parties.ts';
import { checkIsSameGroupName } from '../planning/check-is-same-group-name.ts';
import type { Rename } from '../planning/plan-entry.ts';
import { planTypeMoves } from '../planning/type-folders.ts';
import type { Profile } from '../settings/rules.ts';
import type { Settings } from '../settings/settings.ts';
import { normalizeText } from '../text/normalize-text.ts';
import { listFiles, openFolder } from './drive-archive.ts';
import { formatIndex } from './format-index.ts';
import {
  cellOf,
  logAction,
  readIndexCells,
  readIndexRows,
  renameIndexRows,
  textOf,
  writeColumn,
} from './index-sheet.ts';
import { profileOf, readOwnerBook } from './owner-book.ts';
import { readDocumentText } from './read-document-text.ts';
import { readFileStates } from './read-file-states.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

// Why: a newcomer takes the name of an archived document, which becomes <base>_1 together with its
// confirmations.
export function renameArchived(book: Book, settings: Settings, { folder, from, to }: Rename): void {
  for (const file of listFiles(
    openFolder(settings, {
      path: folder,
    }),
  )) {
    const name = file.getName();
    if (checkIsSameGroupName(name, from)) {
      const renamed = to + name.slice(from.length);
      file.setName(renamed);
      logAction(book, {
        action: 'renamed',
        from: `${folder}/${name}`,
        notes: 'same name as a new document',
        to: `${folder}/${renamed}`,
      });
    }
  }
  renameIndexRows(book, {
    folder,
    from,
    to,
  });
}

// Why: a file deleted for good is reported by the integrity check, and must not stop the others from
// being filed.
export function findFile(id: string): GoogleAppsScript.Drive.File | undefined {
  try {
    return DriveApp.getFileById(id);
  } catch {
    return undefined;
  }
}

// Why: each file is moved before the Index learns of it, so a run cut short is made good by the next
// one, which finds the same files still listed in the old folder.
function gatherCrowdedTypes(book: Book, settings: Settings): void {
  const folders = new Map<string, string>();
  for (const { fileId, fileName, from, to } of planTypeMoves(readIndexRows(book, settings))) {
    const file = findFile(fileId);
    if (!file) {
      continue;
    }
    file.moveTo(
      openFolder(settings, {
        path: to,
        shouldCreate: true,
      }),
    );
    folders.set(fileId, to);
    logAction(book, {
      action: 'moved',
      from: `${from}/${fileName}`,
      notes: 'its type got a folder of its own',
      to: `${to}/${fileName}`,
    });
  }
  if (folders.size > 0) {
    writeColumn(
      book,
      'folder',
      (row) => folders.get(textOf(cellOf(row, 'fileId'))) ?? cellOf(row, 'folder'),
    );
  }
}

function renameAligned(book: Book, settings: Settings): void {
  const moves = new Map<string, Realignment>();
  for (const move of alignNames(readIndexRows(book, settings))) {
    const file = findFile(move.fileId);
    if (!file) {
      continue;
    }
    file.setName(move.fileName);
    if (!move.from.startsWith(`${move.folder}/`)) {
      file.moveTo(
        openFolder(settings, {
          path: move.folder,
          shouldCreate: true,
        }),
      );
    }
    moves.set(move.fileId, move);
    logAction(book, {
      action: 'renamed',
      from: move.from,
      notes: 'its name follows the Index',
      to: `${move.folder}/${move.fileName}`,
    });
  }
  for (const column of [
    'fileName',
    'folder',
  ] as const) {
    if (moves.size > 0) {
      writeColumn(
        book,
        column,
        (row) => moves.get(textOf(cellOf(row, 'fileId')))?.[column] ?? cellOf(row, column),
      );
    }
  }
}

function writeParties(book: Book, profile: Profile): void {
  const parties = alignParties(readIndexRows(book, profile), {
    catalog: buildCatalog(profile),
    parties: profile.parties,
  });
  if (parties.size > 0) {
    writeColumn(
      book,
      'party',
      (row) => parties.get(textOf(cellOf(row, 'fileId'))) ?? cellOf(row, 'party'),
    );
  }
}

// Why: the archive is put in order whenever something changed in it, so neither waits for the next
// document to come.
export function tidyArchive(book: Book, settings: Settings): void {
  gatherCrowdedTypes(book, settings);
  writeParties(book, profileOf(readOwnerBook(book, settings), settings));
  renameAligned(book, settings);
  formatIndex(book);
}

// Why: a file Drive cannot read again has no figures, and the checks treat it as one without them.
function readFiguresOf({ figures }: DocumentKind, { fileId }: IndexRow): Figures | undefined {
  try {
    return figures?.read(normalizeText(readDocumentText(DriveApp.getFileById(fileId))));
  } catch {
    return undefined;
  }
}

// Why: figures are read from Drive once and kept in the data column, since OCR is slow.
export function withFigures(book: Book, settings: Settings, catalog: Catalog): IndexRow[] {
  const fresh = new Map<string, string>();
  const completed = readIndexRows(book, settings).map((row) => {
    const kind = catalog.kindOf(row);
    if (row.data || !kind?.figures?.files.test(row.fileName) || checkIsCorrection(row)) {
      return row;
    }
    const data = readFiguresOf(kind, row);
    if (data) {
      fresh.set(row.fileId, writeFigures(data));
    }
    return {
      ...row,
      data,
    };
  });
  if (fresh.size > 0) {
    writeColumn(book, 'data', (row, index) =>
      index === 0
        ? 'data'
        : (fresh.get(textOf(cellOf(row, 'fileId'))) ?? textOf(cellOf(row, 'data'))),
    );
  }
  return completed;
}

// Why: a file the owner moved to the Drive trash on purpose is marked deleted, so the integrity check
// stops reporting it.
export function markTrashed(book: Book): number {
  const rows = readIndexCells(book).slice(1);
  const states = readFileStates(
    rows.map((row) => textOf(cellOf(row, 'fileId'))).filter((id) => id !== ''),
  );
  const trashed = new Set<string>();
  for (const row of rows) {
    const fileId = textOf(cellOf(row, 'fileId'));
    if (states.get(fileId)?.isTrashed && cellOf(row, 'status') !== EntryStatus.Deleted) {
      trashed.add(fileId);
      logAction(book, {
        action: EntryStatus.Deleted,
        from: `${textOf(cellOf(row, 'folder'))}/${textOf(cellOf(row, 'fileName'))}`,
        notes: 'moved to trash by owner',
        to: '',
      });
    }
  }
  writeColumn(book, 'status', (row) =>
    trashed.has(textOf(cellOf(row, 'fileId'))) ? EntryStatus.Deleted : cellOf(row, 'status'),
  );
  return trashed.size;
}
