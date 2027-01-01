import { FolderPath } from '../archive/archive-layout.ts';
import { checkIsArchived, EntryStatus } from '../archive/entry-status.ts';
import { checkHasVariant, Variant } from '../archive/variant.ts';
import type { NameRegistry } from './name-registry.ts';
import type { WorkEntry } from './plan-entry.ts';
import { stemOf } from './plan-entry.ts';
import { unsortEntry } from './unsort-entry.ts';

export interface Sidecar {
  readonly entries: readonly WorkEntry[];
  readonly names: NameRegistry;
}

const checkIsMate = (sidecar: WorkEntry, candidate: WorkEntry): boolean => {
  if (
    candidate === sidecar ||
    !checkIsArchived(candidate.status) ||
    candidate.folderHint !== sidecar.folderHint
  ) {
    return false;
  }
  return sidecar.ext === 'docx'
    ? candidate.ext === 'pdf' && stemOf(candidate.name) === stemOf(sidecar.name)
    : candidate.ext === 'xml' && checkHasVariant(candidate, Variant.Upp, Variant.Upo);
};

// Why: a .docx is the editable source of the PDF of the same name, and an .xsl stylesheet renders
// the UPO or UPP XML beside it.
export function placeSidecar(sidecar: WorkEntry, { entries, names }: Sidecar): void {
  const mate = entries.find((candidate) => checkIsMate(sidecar, candidate));
  if (!mate) {
    unsortEntry(sidecar, 'no matching main file');
    return;
  }
  const isSource = sidecar.ext === 'docx';
  sidecar.folder = isSource ? FolderPath.Sources : mate.folder;
  sidecar.fileName = `${stemOf(mate.fileName)}.${sidecar.ext}`;
  sidecar.date = mate.date;
  sidecar.confidence = mate.confidence;
  sidecar.status = EntryStatus.Filed;
  sidecar.notes.push(
    isSource ? `editable source of ${mate.fileName}` : `stylesheet for ${mate.fileName}`,
  );
  names.claim(sidecar);
}
