import { FolderPath } from '../archive/archive-layout.ts';
import { buildCatalog } from '../catalog/build-catalog.ts';
import type { SourceDocument } from '../documents/source-document.ts';
import { listFiles, openFolder, openIndexBook } from '../integrations/drive-archive.ts';
import {
  appendIndexRow,
  dropIndexRows,
  findToReread,
  logAction,
  readIndexRows,
} from '../integrations/index-sheet.ts';
import { findFile, renameArchived, tidyArchive } from '../integrations/maintain-archive.ts';
import {
  formatOwnerSheets,
  profileOf,
  readOwnerBook,
  takeRulesChange,
} from '../integrations/owner-book.ts';
import { checkIsScan, readDocumentText, sha256Of } from '../integrations/read-document-text.ts';
import { knowArchive } from '../planning/know-archive.ts';
import { planBatch } from '../planning/plan-batch.ts';
import type { Settings } from '../settings/settings.ts';
import { extensionOf } from '../text/extension-of.ts';
import { redrawIfStale, refreshChecklist } from './run-checks.ts';

type File = GoogleAppsScript.Drive.File;

const BATCH_SIZE = 25;
// Why: Apps Script stops a run after six minutes, and filing the batch needs the rest of them.
const READING_LIMIT_MS = 270_000;

function takeInbox(settings: Settings): File[] {
  const files: File[] = [];
  const iterator = openFolder(settings, {
    path: FolderPath.Inbox,
  }).getFiles();
  while (iterator.hasNext() && files.length < BATCH_SIZE) {
    const file = iterator.next();
    if (file.getName().startsWith('.')) {
      file.setTrashed(true);
    } else {
      files.push(file);
    }
  }
  return files;
}

function readInbox(
  files: readonly File[],
  { timeZone }: Settings,
): Map<
  string,
  readonly [
    File,
    SourceDocument,
  ]
> {
  const started = Date.now();
  const read = new Map<
    string,
    readonly [
      File,
      SourceDocument,
    ]
  >();
  for (const file of files) {
    if (Date.now() - started > READING_LIMIT_MS) {
      break;
    }
    read.set(file.getId(), [
      file,
      {
        ext: extensionOf(file.getName()),
        fallbackDate: Utilities.formatDate(file.getDateCreated(), timeZone, 'yyyy-MM-dd'),
        folderHint: FolderPath.Inbox,
        id: file.getId(),
        isScan: checkIsScan(file),
        name: file.getName(),
        sha256: sha256Of(file.getBlob()),
        text: readDocumentText(file),
      },
    ]);
  }
  return read;
}

function returnUnsorted(settings: Settings): void {
  const inbox = openFolder(settings, {
    path: FolderPath.Inbox,
  });
  const unsorted = openFolder(settings, {
    path: FolderPath.Unsorted,
  });
  for (const file of listFiles(unsorted)) {
    file.moveTo(inbox);
  }
}

function returnToInbox(settings: Settings, fileIds: readonly string[]): void {
  for (const file of fileIds.flatMap((id) => findFile(id) ?? [])) {
    file.moveTo(
      openFolder(settings, {
        path: FolderPath.Inbox,
      }),
    );
  }
}

export function fileInbox(settings: Settings): void {
  const book = openIndexBook(settings);
  if (takeRulesChange(book)) {
    formatOwnerSheets(book);
    returnUnsorted(settings);
  }
  returnToInbox(settings, findToReread(book, settings));
  const files = takeInbox(settings);
  if (files.length === 0) {
    redrawIfStale(settings);
    return;
  }
  const read = readInbox(files, settings);
  const profile = profileOf(readOwnerBook(book, settings), settings);
  dropIndexRows(book, new Set(read.keys()));
  const planned = planBatch({
    catalog: buildCatalog(profile),
    documents: [
      ...read.values(),
    ].map(([, document]) => document),
    known: knowArchive(readIndexRows(book, settings)),
    parties: profile.parties,
  });
  for (const { renameKnown } of planned) {
    if (renameKnown) {
      renameArchived(book, settings, renameKnown);
    }
  }
  for (const entry of planned) {
    const [file] = read.get(entry.id) ?? [];
    if (file) {
      file.moveTo(
        openFolder(settings, {
          path: entry.folder,
          shouldCreate: true,
        }),
      );
      file.setName(entry.fileName);
      appendIndexRow(book, file, entry);
      logAction(book, {
        action: entry.status,
        from: `${FolderPath.Inbox}/${entry.name}`,
        notes: entry.notes.join('; '),
        to: entry.path,
      });
    }
  }
  tidyArchive(book, settings);
  refreshChecklist(book, settings);
}
