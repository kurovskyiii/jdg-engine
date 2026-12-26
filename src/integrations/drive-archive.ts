import { FolderPath, INDEX_BOOK } from '../settings/archive-layout.ts';
import type { Settings } from '../settings/settings.ts';

type Folder = GoogleAppsScript.Drive.Folder;
type File = GoogleAppsScript.Drive.File;

const ROOT_ID = 'ROOT_ID';
const INDEX_ID = 'INDEX_ID';

const properties = (): GoogleAppsScript.Properties.Properties =>
  PropertiesService.getScriptProperties();

export class MissingFolderError extends Error {
  constructor(path: string) {
    super(`Missing folder: ${path}`);
    this.name = 'MissingFolderError';
  }
}

function findOrCreateRoot({ rootFolder }: Settings, shouldCreate: boolean): Folder {
  const found = DriveApp.getRootFolder().getFoldersByName(rootFolder);
  if (found.hasNext()) {
    return found.next();
  }
  if (shouldCreate) {
    return DriveApp.getRootFolder().createFolder(rootFolder);
  }
  throw new MissingFolderError(`${rootFolder} in My Drive`);
}

/**
 * The archive's root folder in My Drive.
 *
 * @throws {MissingFolderError} when it does not exist and `shouldCreate` is false.
 */
export function openRoot(settings: Settings, shouldCreate = false): Folder {
  const id = properties().getProperty(ROOT_ID);
  if (id) {
    return DriveApp.getFolderById(id);
  }
  const folder = findOrCreateRoot(settings, shouldCreate);
  properties().setProperty(ROOT_ID, folder.getId());
  return folder;
}

export interface FolderRequest {
  readonly path: string;
  readonly shouldCreate?: boolean;
}

/**
 * A folder under the archive root, such as "Periods/2026/11/ZUS".
 *
 * @throws {MissingFolderError} when it does not exist and `shouldCreate` is false.
 */
export function openFolder(
  settings: Settings,
  { path, shouldCreate = false }: FolderRequest,
): Folder {
  return path
    .split('/')
    .filter((name) => name !== '')
    .reduce((parent, name) => {
      const found = parent.getFoldersByName(name);
      if (found.hasNext()) {
        return found.next();
      }
      if (shouldCreate) {
        return parent.createFolder(name);
      }
      throw new MissingFolderError(path);
    }, openRoot(settings));
}

export function folderUrl(settings: Settings, path: string): string | undefined {
  try {
    return openFolder(settings, {
      path,
    }).getUrl();
  } catch (error) {
    if (error instanceof MissingFolderError) {
      return undefined;
    }
    throw error;
  }
}

export function listFiles(folder: Folder): File[] {
  const files: File[] = [];
  const iterator = folder.getFiles();
  while (iterator.hasNext()) {
    files.push(iterator.next());
  }
  return files;
}

function findOrCreateIndexBook(settings: Settings): GoogleAppsScript.Spreadsheet.Spreadsheet {
  const system = openFolder(settings, {
    path: FolderPath.System,
    shouldCreate: true,
  });
  const found = system.getFilesByName(INDEX_BOOK);
  if (found.hasNext()) {
    return SpreadsheetApp.open(found.next());
  }
  const book = SpreadsheetApp.create(INDEX_BOOK);
  DriveApp.getFileById(book.getId()).moveTo(system);
  return book;
}

export function openIndexBook(settings: Settings): GoogleAppsScript.Spreadsheet.Spreadsheet {
  const id = properties().getProperty(INDEX_ID);
  if (id) {
    return SpreadsheetApp.openById(id);
  }
  const book = findOrCreateIndexBook(settings);
  properties().setProperty(INDEX_ID, book.getId());
  return book;
}
