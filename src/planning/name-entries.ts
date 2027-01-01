import { FolderPath } from '../archive/archive-layout.ts';
import { checkIsArchived } from '../archive/entry-status.ts';
import { placeOf } from '../documents/placement.ts';
import { nameDocumentFile } from './document-file-name.ts';
import { fileEntry } from './file-entry.ts';
import type { NameRegistry } from './name-registry.ts';
import type { FoundEntry, WorkEntry } from './plan-entry.ts';
import { stemOf } from './plan-entry.ts';
import { typeFolderOf } from './type-folders.ts';
import { unsortEntry } from './unsort-entry.ts';

export interface Naming {
  readonly folders: ReadonlySet<string>;
  readonly names: NameRegistry;
}

export function nameMainDocuments(
  entries: readonly FoundEntry[],
  { folders, names }: Naming,
): void {
  const mains = entries
    .filter(({ main, mainKnown }) => !main && !mainKnown)
    .sort((one, other) => (one.id < other.id ? -1 : 1));
  for (const entry of mains) {
    const { date } = entry.found;
    if (date) {
      const { folder, fileName } = nameDocumentFile(entry.found, date, entry.ext);
      const typeFolder = typeFolderOf(folder, entry.found.docType ?? '');
      entry.folder = typeFolder && folders.has(typeFolder) ? typeFolder : folder;
      entry.fileName = fileName;
      fileEntry(entry, entry.found);
      names.claim(entry);
    } else {
      unsortEntry(entry, 'no date found');
    }
  }
}

function nameAfterMain(entry: FoundEntry, main: WorkEntry, suffix: string): boolean {
  if (!main.fileName || !checkIsArchived(main.status)) {
    unsortEntry(entry, 'main document not filed');
    return false;
  }
  const { found } = entry;
  found.party = main.party;
  found.docType = main.docType ?? found.docType;
  found.period = found.period ?? main.period;
  found.number = main.number;
  found.date = main.date;
  const ownPlace = placeOf(found, {
    date: main.date ?? '',
    party: found.party,
    period: found.period,
    section: found.section,
  });
  entry.folder = ownPlace === FolderPath.Duplicates ? FolderPath.Duplicates : main.folder;
  entry.fileName = `${stemOf(main.fileName)}${suffix}.${entry.ext}`;
  return true;
}

export function nameSecondaries(entries: readonly FoundEntry[], names: NameRegistry): void {
  for (const entry of entries) {
    const suffix = entry.found.variant ? `_${entry.found.variant}` : '';
    let isNamed = false;
    if (entry.main) {
      isNamed = nameAfterMain(entry, entry.main, suffix);
    } else if (entry.mainKnown) {
      entry.folder = entry.mainKnown.folder;
      entry.fileName = `${entry.mainKnown.base}${suffix}.${entry.ext}`;
      isNamed = true;
    }
    if (isNamed) {
      fileEntry(entry, entry.found);
      names.claim(entry);
    }
  }
}
