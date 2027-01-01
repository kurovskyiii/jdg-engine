import type { Classification } from '../documents/document-kind.ts';
import { placeOf } from '../documents/placement.ts';
import { fileNamePart } from '../text/file-name-part.ts';

export interface DocumentFile {
  readonly fileName: string;
  readonly folder: string;
}

// Why: the archive names a file <date>_<party>_<docType>[_<number>][_for-<period>][_<variant>].
export function nameDocumentFile(found: Classification, date: string, ext: string): DocumentFile {
  if (!found.period && found.kind.periodFromDate) {
    found.period = found.kind.periodFromDate(date);
  }
  const { party, period, section } = found;
  const base = [
    date,
    party,
    found.docType,
    found.number && fileNamePart(found.number),
    period && `for-${period}`,
    found.variant,
  ]
    .filter(Boolean)
    .join('_');
  return {
    fileName: `${base}.${ext}`,
    folder: placeOf(found, {
      date,
      party,
      period,
      section,
    }),
  };
}
