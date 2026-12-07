import type { Classification } from '../document-rule.ts';

// Why: keys written before 2026-12 spell a missing part "null", and the archive matches new
// documents to their groups by these keys.
const NONE = 'null';

export const draGroup = ({ period, key }: Classification): string =>
  `DRA|${period ?? NONE}|${key ?? '01'}`;

export const dateGroup =
  (prefix: string) =>
  ({ date }: Classification): string =>
    `${prefix}|${date ?? NONE}`;

export const zusFormGroup =
  (type?: string) =>
  ({ date, docType }: Classification): string =>
    `ZFORM|${type ?? docType}|${date ?? NONE}`;
