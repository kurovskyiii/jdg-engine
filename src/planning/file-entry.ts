import type { Classification } from '../documents/document-rule.ts';
import type { WorkEntry } from './plan-entry.ts';
import { EntryStatus } from './plan-entry.ts';

export function fileEntry(entry: WorkEntry, found: Classification): void {
  entry.date = found.date;
  entry.period = found.period;
  entry.amount = found.amount;
  entry.currency = found.currency;
  entry.number = found.number;
  entry.party = found.party;
  entry.docType = found.docType;
  entry.group = found.group;
  entry.confidence = found.confidence;
  entry.data = found.data;
  entry.notes = [
    ...entry.notes,
    ...found.notes,
  ];
  entry.status = EntryStatus.Filed;
}
