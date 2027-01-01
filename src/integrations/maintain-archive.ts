import type { IndexRow } from '../checks/index-row.ts';
import { checkIsCorrection } from '../checks/index-row.ts';
import type { Figures } from '../documents/figures.ts';
import { writeFigures } from '../documents/figures-json.ts';
import { parseDraFigures } from '../documents/parse-dra-figures.ts';
import { parsePit5Figures } from '../documents/parse-pit5-figures.ts';
import { checkIsSameGroupName } from '../planning/check-is-same-group-name.ts';
import type { Rename } from '../planning/plan-entry.ts';
import { EntryStatus } from '../planning/plan-entry.ts';
import { planTypeMoves } from '../planning/type-folders.ts';
import type { Settings } from '../settings/settings.ts';
import { listFiles, openFolder } from './drive-archive.ts';
import {
  cellOf,
  logAction,
  readIndexCells,
  readIndexRows,
  renameIndexRows,
  textOf,
  writeColumn,
} from './index-sheet.ts';
import { readZipEntry, recogniseText } from './read-document-text.ts';
import { readFileStates } from './read-file-states.ts';

type Book = GoogleAppsScript.Spreadsheet.Spreadsheet;

const XML = /\.xml$/i;
const UPP_ZIP = /_UPP\.zip$/i;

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

// Why: each file is moved before the Index learns of it, so a run cut short is made good by the next
// one, which finds the same files still listed in the old folder.
export function gatherCrowdedTypes(book: Book, settings: Settings): void {
  const folders = new Map<string, string>();
  for (const { fileId, fileName, from, to } of planTypeMoves(readIndexRows(book, settings))) {
    DriveApp.getFileById(fileId).moveTo(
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

const checkNeedsFigures = (row: IndexRow): boolean =>
  !row.data &&
  (row.docType === 'PIT-5' ||
    (row.docType === 'DRA' &&
      !checkIsCorrection(row) &&
      (XML.test(row.fileName) || UPP_ZIP.test(row.fileName))));

// Why: a file Drive cannot read again has no figures, and the checks treat it as one without them.
function readFiguresOf(row: IndexRow): Figures | undefined {
  try {
    const blob = DriveApp.getFileById(row.fileId).getBlob();
    if (XML.test(row.fileName)) {
      return parseDraFigures(blob.getDataAsString('UTF-8'));
    }
    if (UPP_ZIP.test(row.fileName)) {
      const kedu = readZipEntry(blob, /kedu\.xml$/i);
      return kedu === undefined ? undefined : parseDraFigures(kedu);
    }
    return row.docType === 'PIT-5' ? parsePit5Figures(recogniseText(blob, row.fileId)) : undefined;
  } catch {
    return undefined;
  }
}

// Why: figures are read from Drive once and kept in the data column, since OCR is slow.
export function withFigures(book: Book, rows: readonly IndexRow[]): IndexRow[] {
  const fresh = new Map<string, string>();
  const completed = rows.map((row) => {
    if (!checkNeedsFigures(row)) {
      return row;
    }
    const data = readFiguresOf(row);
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
