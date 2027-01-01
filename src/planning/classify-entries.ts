import { FolderPath } from '../archive/archive-layout.ts';
import { EntryStatus } from '../archive/entry-status.ts';
import type { Catalog } from '../documents/catalog.ts';
import { classifyDocument } from '../documents/classify-document.ts';
import { Confidence } from '../documents/document-kind.ts';
import type { SourceDocument } from '../documents/source-document.ts';
import { newEntry } from './new-entry.ts';
import type { WorkEntry } from './plan-entry.ts';
import { SpecialRule } from './plan-entry.ts';

const SIDECAR_EXTENSIONS = new Set([
  'docx',
  'xsl',
]);

export interface ClassifiedBatch {
  readonly entries: readonly WorkEntry[];
  readonly sidecars: readonly WorkEntry[];
}

export interface Batch {
  readonly catalog: Catalog;
  readonly documents: readonly SourceDocument[];
  readonly knownHashes: ReadonlyMap<string, string>;
}

function markDuplicate(entry: WorkEntry, original: string): void {
  entry.rule = SpecialRule.Duplicate;
  entry.folder = FolderPath.Duplicates;
  entry.fileName = entry.name;
  entry.status = EntryStatus.Duplicate;
  entry.confidence = Confidence.High;
  entry.notes.push(`same bytes as ${original}`);
}

function classifyEntry(entry: WorkEntry, document: SourceDocument, catalog: Catalog): void {
  const found = classifyDocument(document, catalog);
  if (found) {
    entry.found = found;
    entry.rule = found.form.id;
    entry.isSecondary = found.form.isSecondary === true;
  } else {
    entry.rule = SpecialRule.Unsorted;
    entry.status = EntryStatus.Unsorted;
    entry.confidence = Confidence.None;
  }
}

// Why: an .xsl stylesheet is byte-identical across declarations, so it is never a duplicate.
export function classifyEntries(batch: Batch): ClassifiedBatch {
  const seen = new Map<string, string>();
  const sidecars: WorkEntry[] = [];
  const entries = batch.documents.map((document) => {
    const entry = newEntry(document);
    const { sha256, ext, id } = document;
    const original =
      ext !== 'xsl' && sha256 !== ''
        ? (batch.knownHashes.get(sha256) ?? seen.get(sha256))
        : undefined;
    if (sha256 !== '' && !seen.has(sha256)) {
      seen.set(sha256, id);
    }
    if (original !== undefined) {
      markDuplicate(entry, original);
    } else if (SIDECAR_EXTENSIONS.has(ext)) {
      entry.rule = SpecialRule.Sidecar;
      sidecars.push(entry);
    } else {
      classifyEntry(entry, document, batch.catalog);
    }
    return entry;
  });
  return {
    entries,
    sidecars,
  };
}
