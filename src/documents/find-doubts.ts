import { METADATA_DATE } from './classify-document.ts';
import type { Classification } from './document-rule.ts';
import { Need, UNKNOWN_PARTY } from './document-rule.ts';

const MISSING: Readonly<Record<Need, (found: Classification) => string | undefined>> = {
  [Need.Amount]: ({ amount }) => (amount ? undefined : 'amount not read'),
  [Need.Date]: ({ notes }) => (notes.includes(METADATA_DATE) ? 'date not read' : undefined),
  [Need.Party]: ({ party }) =>
    party === undefined || party === UNKNOWN_PARTY ? 'party not read' : undefined,
  [Need.Period]: ({ period }) => (period === undefined ? 'period not read' : undefined),
};

export const findDoubts = (found: Classification): string[] => [
  ...found.doubts,
  ...(found.rule.needs ?? []).flatMap((need) => MISSING[need](found) ?? []),
];
