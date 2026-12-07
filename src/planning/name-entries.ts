import { FolderPath } from '../settings/archive-layout.ts';
import { nameDocumentFile } from './document-file-name.ts';
import { fileEntry } from './file-entry.ts';
import type { NameRegistry } from './name-registry.ts';
import type { FoundEntry, WorkEntry } from './plan-entry.ts';
import { EntryStatus, stemOf } from './plan-entry.ts';
import { unsortEntry } from './unsort-entry.ts';

export function nameMainDocuments(entries: readonly FoundEntry[], names: NameRegistry): void {
  const mains = entries
    .filter(({ main, mainKnown }) => !main && !mainKnown)
    .sort((one, other) => (one.id < other.id ? -1 : 1));
  for (const entry of mains) {
    const { date } = entry.found;
    if (date) {
      const { folder, fileName } = nameDocumentFile(entry.found, date, entry.ext);
      entry.folder = folder;
      entry.fileName = fileName;
      fileEntry(entry, entry.found);
      names.claim(entry);
    } else {
      unsortEntry(entry, 'no date found');
    }
  }
}

function nameAfterMain(entry: FoundEntry, main: WorkEntry, suffix: string): boolean {
  if (!main.fileName || main.status !== EntryStatus.Filed) {
    unsortEntry(entry, 'main document not filed');
    return false;
  }
  const { found } = entry;
  found.party = main.party;
  found.docType = main.docType;
  found.period = found.period ?? main.period;
  found.number = main.number;
  found.date = main.date;
  const ownPlace = found.rule.place({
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
