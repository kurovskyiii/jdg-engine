import { checkIsArchived } from '../archive/entry-status.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { periodFolder, readPeriodFolder, Section } from '../archive/section.ts';
import { Variant } from '../archive/variant.ts';
import { monthOf } from '../calendar/month.ts';
import { stemOf } from './plan-entry.ts';

const ISO_DATE = /^20\d\d-\d\d-\d\d$/;
const COPY_NUMBER = /^\d{1,2}$/;
const FIXED_PARTS = 3;

export interface Realignment {
  readonly fileId: string;
  readonly fileName: string;
  readonly folder: string;
  readonly from: string;
}

const extensionOf = (fileName: string): string => fileName.slice(stemOf(fileName).length);

const checkIsVariant = (part: string): boolean => Object.values<string>(Variant).includes(part);

// Why: a file keeps what follows its date, party and type, but the number of a purchase, which the
// name no longer carries, and the number of a copy once it shares its name with no one.
function keptParts({ fileName }: IndexRow, section: Section, start: string): string[] {
  const rest = stemOf(fileName).split('_').slice(FIXED_PARTS);
  const isSameStart = fileName.startsWith(start);
  return rest.filter(
    (part) =>
      (COPY_NUMBER.test(part) && isSameStart) ||
      (!COPY_NUMBER.test(part) && (section === Section.Income || checkIsVariant(part))),
  );
}

function freeName(
  stem: string,
  extension: string,
  checkIsTaken: (name: string) => boolean,
): string {
  let name = `${stem}${extension}`;
  for (let number = 2; checkIsTaken(name); number += 1) {
    name = `${stem}_${number}${extension}`;
  }
  return name;
}

// Why: a person corrects the date or the party of an invoice or a payment right in the Index, and the
// file follows: the name and the month it lies in always say what its row says.
export function alignNames(rows: readonly IndexRow[]): Realignment[] {
  const taken = new Set(
    rows
      .filter(({ status }) => checkIsArchived(status))
      .map(({ fileName, folder }) => `${folder}/${fileName}`),
  );
  return rows.flatMap((row) => {
    const section = readPeriodFolder(row.folder)?.section;
    if (
      (section !== Section.Income && section !== Section.Expenses) ||
      !checkIsArchived(row.status) ||
      !ISO_DATE.test(row.date) ||
      row.party === '' ||
      row.docType === ''
    ) {
      return [];
    }
    const start = [
      row.date,
      row.party,
      row.docType,
    ].join('_');
    const stem = [
      start,
      ...keptParts(row, section, start),
    ].join('_');
    const folder = periodFolder({
      month: monthOf(row.date),
      section,
    });
    if (stem === stemOf(row.fileName) && folder === row.folder) {
      return [];
    }
    taken.delete(`${row.folder}/${row.fileName}`);
    const fileName = freeName(stem, extensionOf(row.fileName), (name) =>
      taken.has(`${folder}/${name}`),
    );
    taken.add(`${folder}/${fileName}`);
    return [
      {
        fileId: row.fileId,
        fileName,
        folder,
        from: `${row.folder}/${row.fileName}`,
      },
    ];
  });
}
