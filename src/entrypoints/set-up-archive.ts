import { openFolder, openIndexBook, openRoot } from '../integrations/drive-archive.ts';
import { prepareIndexBook } from '../integrations/prepare-index-book.ts';
import { rebuildStaleTriggers } from '../integrations/schedule-triggers.ts';
import { FolderPath } from '../settings/archive-layout.ts';
import type { Settings } from '../settings/settings.ts';

export function setUpArchive(settings: Settings): void {
  const root = openRoot(settings, true);
  for (const path of [
    FolderPath.Unsorted,
    FolderPath.System,
  ]) {
    openFolder(settings, {
      path,
      shouldCreate: true,
    });
  }
  const book = openIndexBook(settings);
  prepareIndexBook(book, settings);
  rebuildStaleTriggers(settings);
  Logger.log('Ready. Root: %s  Index: %s', root.getUrl(), book.getUrl());
}
