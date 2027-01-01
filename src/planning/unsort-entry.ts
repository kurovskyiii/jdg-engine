import { FolderPath } from '../archive/archive-layout.ts';
import { EntryStatus } from '../archive/entry-status.ts';
import { Confidence } from '../documents/document-kind.ts';
import type { WorkEntry } from './plan-entry.ts';
import { SpecialRule } from './plan-entry.ts';

export function unsortEntry(entry: WorkEntry, reason?: string): void {
  entry.rule = SpecialRule.Unsorted;
  entry.folder = FolderPath.Unsorted;
  entry.fileName = entry.name;
  entry.confidence = Confidence.None;
  entry.status = EntryStatus.Unsorted;
  if (reason !== undefined) {
    entry.notes.push(reason);
  }
}
