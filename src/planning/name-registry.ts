import { checkIsArchived } from '../archive/entry-status.ts';
import type { Rename, WorkEntry } from './plan-entry.ts';
import { pathOf, stemOf } from './plan-entry.ts';

const numberedNote = (number: number): string =>
  `same name as another document, numbered _${number}`;

export interface NameRegistry {
  claim(entry: WorkEntry): void;
}

type Holder = WorkEntry | 'known';

function renameHolder(
  holder: Holder,
  entry: WorkEntry,
  taken: Map<string, Holder>,
): Rename | undefined {
  const base = stemOf(entry.fileName);
  const extension = entry.fileName.slice(base.length);
  if (holder === 'known') {
    return {
      folder: entry.folder,
      from: base,
      to: `${base}_1`,
    };
  }
  if (checkIsArchived(holder.status)) {
    taken.delete(pathOf(holder));
    holder.fileName = `${base}_1${extension}`;
    holder.notes.push(numberedNote(1));
    taken.set(pathOf(holder), holder);
  }
  return undefined;
}

// Why: when a name is taken, the newcomer gets _2 (_3 …) and the holder becomes _1, a holder from
// this batch here and an archived one through its `renameKnown`.
export function createNameRegistry(knownPaths: ReadonlySet<string>): NameRegistry {
  const taken = new Map<string, Holder>(
    [
      ...knownPaths,
    ].map((path) => [
      path,
      'known',
    ]),
  );
  return {
    claim(entry) {
      const base = stemOf(entry.fileName);
      const extension = entry.fileName.slice(base.length);
      const holder = taken.get(pathOf(entry));
      const isNumbered = taken.has(`${entry.folder}/${base}_1${extension}`);
      let number = 1;
      if (holder) {
        const original = {
          ...entry,
        };
        number = 2;
        entry.fileName = `${base}_2${extension}`;
        if (!isNumbered) {
          entry.renameKnown = renameHolder(holder, original, taken) ?? entry.renameKnown;
        }
      }
      // Why: once two documents became _1 and _2 the plain name is free again, and the next one of the
      // same name is their _3.
      if (!holder && isNumbered) {
        number = 2;
        entry.fileName = `${base}_2${extension}`;
      }
      while (taken.has(pathOf(entry))) {
        number += 1;
        entry.fileName = `${base}_${number}${extension}`;
      }
      if (number > 1) {
        entry.notes.push(numberedNote(number));
      }
      taken.set(pathOf(entry), entry);
    },
  };
}
