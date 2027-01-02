import type { Catalog } from '../documents/catalog.ts';
import type { SourceDocument } from '../documents/source-document.ts';
import type { Party } from '../settings/rules.ts';
import { alignGroupDates } from './align-group-dates.ts';
import { attachSecondaries } from './attach-secondaries.ts';
import { attributeEntries } from './attribute-entries.ts';
import { classifyEntries } from './classify-entries.ts';
import { nameMainDocuments, nameSecondaries } from './name-entries.ts';
import { createNameRegistry } from './name-registry.ts';
import { placeSidecar } from './place-sidecar.ts';
import type { FoundEntry, KnownArchive, PlannedFile, WorkEntry } from './plan-entry.ts';
import { checkIsFound, pathOf, SpecialRule } from './plan-entry.ts';
import { foldersOf } from './type-folders.ts';
import { unsortEntry } from './unsort-entry.ts';

function groupsOf(entries: readonly FoundEntry[]): Map<string, FoundEntry[]> {
  const groups = new Map<string, FoundEntry[]>();
  for (const entry of entries) {
    const { group } = entry.found;
    if (group) {
      groups.set(group, [
        ...(groups.get(group) ?? []),
        entry,
      ]);
    }
  }
  return groups;
}

const toPlannedFile = (entry: WorkEntry): PlannedFile => ({
  amount: entry.amount,
  confidence: entry.confidence,
  currency: entry.currency,
  data: entry.data,
  date: entry.date,
  docType: entry.docType,
  due: entry.due,
  ext: entry.ext,
  fileName: entry.fileName,
  folder: entry.folder,
  group: entry.group,
  id: entry.id,
  name: entry.name,
  notes: entry.notes,
  number: entry.number,
  party: entry.party,
  path: pathOf(entry),
  period: entry.period,
  renameKnown: entry.renameKnown,
  rule: entry.rule,
  sha256: entry.sha256,
  status: entry.status,
});

export interface Plan {
  readonly catalog: Catalog;
  readonly documents: readonly SourceDocument[];
  readonly known: KnownArchive;
  readonly parties: readonly Party[];
}

// Why: a batch is planned whole, so confirmations find their declarations, duplicates their
// originals and names their numbers among the documents of the same batch.
export function planBatch({ catalog, documents, known, parties }: Plan): PlannedFile[] {
  const { entries, sidecars } = classifyEntries({
    catalog,
    documents,
    knownHashes: known.hashes,
  });
  const found = entries.filter(checkIsFound);
  const groups = groupsOf(found);
  for (const [key, members] of groups) {
    alignGroupDates(members, known.groups.get(key)?.date);
  }
  attachSecondaries(found, {
    groups,
    knownGroups: known.groups,
  });
  attributeEntries(
    found.filter(({ main, mainKnown }) => !main && !mainKnown),
    {
      catalog,
      parties,
      rows: known.rows,
    },
  );
  const names = createNameRegistry(known.paths);
  nameMainDocuments(found, {
    folders: foldersOf(known.paths),
    names,
  });
  nameSecondaries(
    found.filter(({ main, mainKnown }) => main || mainKnown),
    names,
  );
  for (const entry of entries) {
    if (entry.rule === SpecialRule.Unsorted && !entry.folder) {
      unsortEntry(entry);
    }
    if (entry.rule === SpecialRule.Duplicate) {
      names.claim(entry);
    }
  }
  for (const sidecar of sidecars) {
    placeSidecar(sidecar, {
      entries,
      names,
    });
  }
  return entries.map(toPlannedFile);
}
