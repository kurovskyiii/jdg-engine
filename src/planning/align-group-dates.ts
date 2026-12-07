import { METADATA_DATE } from '../documents/classify-document.ts';
import { Confidence } from '../documents/document-rule.ts';
import type { FoundEntry } from './plan-entry.ts';

const readDate = ({ found }: FoundEntry): string | undefined =>
  found.notes.includes(METADATA_DATE) ? undefined : found.date;

const sortedDates = (dates: readonly (string | undefined)[]): string[] =>
  dates.filter((date): date is string => Boolean(date)).sort();

function confidenceOf(date: string | undefined, isReliable: boolean): Confidence {
  if (!date) {
    return Confidence.Low;
  }
  return isReliable ? Confidence.High : Confidence.Medium;
}

// Why: a declaration and its confirmations are one event, so every member takes the earliest date
// a document text states, or the date the archive already holds for the group.
export function alignGroupDates(members: readonly FoundEntry[], knownDate?: string): void {
  const read = sortedDates(members.map(readDate));
  const date = knownDate ?? read[0] ?? sortedDates(members.map(({ found }) => found.date))[0];
  const isReliable = read.length > 0 || Boolean(knownDate);
  for (const { found } of members) {
    if (date && found.date !== date) {
      if (found.date) {
        found.notes.push(`date ${found.date} taken from related document`);
      }
      found.date = date;
    }
    if (isReliable && found.notes.includes(METADATA_DATE)) {
      found.notes.splice(found.notes.indexOf(METADATA_DATE), 1);
    }
    found.confidence = confidenceOf(date, isReliable);
  }
}
