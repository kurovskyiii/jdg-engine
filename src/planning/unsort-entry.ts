import { Confidence } from '../documents/document-rule.ts';
import { FolderPath } from '../settings/archive-layout.ts';
import type { WorkEntry } from './plan-entry.ts';
import { EntryStatus, SpecialRule } from './plan-entry.ts';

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
