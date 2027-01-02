import { daysBetween } from '../calendar/deadline.ts';
import type { FoundEntry } from './plan-entry.ts';

const CONFIRMATION_DAYS = 3;

type Search = (main: FoundEntry) => boolean;

const kindOf = (group: string | undefined): string | undefined => group?.split('|')[0];

function checkConfirmsWithinDays(entry: FoundEntry, main: FoundEntry): boolean {
  if (!entry.found.date || !main.found.date) {
    return false;
  }
  const days = daysBetween(main.found.date, entry.found.date);
  return days >= 0 && days <= CONFIRMATION_DAYS;
}

function searches(entry: FoundEntry, mains: readonly FoundEntry[]): Search[] {
  const { group, docType } = entry.found;
  const checkIsSameFolder: Search = (main) => main.folderHint === entry.folderHint;
  const checkIsNearFolder: Search = (main) =>
    checkIsSameFolder(main) || entry.folderHint.startsWith(`${main.folderHint}/`);
  const checkIsRelated: Search = (main) =>
    main.found.group === group || main.found.docType === docType;
  const checkHasGroup: Search = (main) => Boolean(main.found.group);
  const firstExtension = mains.find((main) => main.found.group === group)?.ext;
  return [
    (main) => checkIsSameFolder(main) && checkHasGroup(main) && checkIsRelated(main),
    (main) => checkIsSameFolder(main) && checkHasGroup(main),
    (main) => checkIsNearFolder(main) && checkHasGroup(main) && checkIsRelated(main),
    (main) => Boolean(group) && main.found.group === group && main.ext === firstExtension,
    (main) =>
      Boolean(group) &&
      checkHasGroup(main) &&
      kindOf(main.found.group) === kindOf(group) &&
      checkConfirmsWithinDays(entry, main),
  ];
}

// Why: a confirmation names no declaration, so its main document is the first one that the
// narrowing searches find alone.
export function findMainCandidates(
  entry: FoundEntry,
  mains: readonly FoundEntry[],
): readonly FoundEntry[] {
  let candidates: readonly FoundEntry[] = [];
  for (const search of searches(entry, mains)) {
    candidates = mains.filter(search);
    if (candidates.length === 1) {
      break;
    }
  }
  return candidates;
}
