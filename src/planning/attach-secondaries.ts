import { alignGroupDates } from './align-group-dates.ts';
import { findMainCandidates } from './find-main-candidates.ts';
import type { FoundEntry, KnownGroup } from './plan-entry.ts';

export interface Attachment {
  readonly groups: ReadonlyMap<string, readonly FoundEntry[]>;
  readonly knownGroups: ReadonlyMap<string, KnownGroup>;
}

export function attachSecondaries(
  entries: readonly FoundEntry[],
  { groups, knownGroups }: Attachment,
): void {
  const mains = entries.filter((entry) => !entry.isSecondary);
  for (const entry of entries.filter(({ isSecondary }) => isSecondary)) {
    const [main, ...others] = findMainCandidates(entry, mains);
    const { group } = entry.found;
    if (main && others.length === 0) {
      entry.main = main;
      if (main.found.group !== group) {
        entry.notes.push('paired by source folder');
        alignGroupDates([
          entry,
          main,
          ...(groups.get(main.found.group ?? '') ?? []),
        ]);
      }
    } else if (group !== undefined && knownGroups.has(group)) {
      entry.mainKnown = knownGroups.get(group);
    }
  }
}
