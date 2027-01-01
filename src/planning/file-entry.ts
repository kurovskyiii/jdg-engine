import { EntryStatus } from '../archive/entry-status.ts';
import type { Classification } from '../documents/document-kind.ts';
import { Confidence } from '../documents/document-kind.ts';
import { findDoubts } from '../documents/find-doubts.ts';
import type { WorkEntry } from './plan-entry.ts';

export function fileEntry(entry: WorkEntry, found: Classification): void {
  const doubts = findDoubts(found);
  const isClear = doubts.length === 0;
  entry.date = found.date;
  entry.period = found.period;
  entry.amount = found.amount;
  entry.currency = found.currency;
  entry.number = found.number;
  entry.party = found.party;
  entry.docType = found.docType;
  entry.due = found.due;
  entry.group = found.group;
  entry.confidence = isClear ? found.confidence : Confidence.Low;
  entry.data = found.data;
  entry.notes = [
    ...doubts.map((doubt) => `check: ${doubt}`),
    ...entry.notes,
    ...found.notes,
  ];
  entry.status = isClear ? EntryStatus.Filed : EntryStatus.Check;
}
