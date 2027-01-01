import { METADATA_DATE } from './classify-document.ts';
import type { Classification } from './document-kind.ts';
import { Need, UNKNOWN_PARTY } from './document-kind.ts';

const MISSING: Readonly<Record<Need, (found: Classification) => string | undefined>> = {
  [Need.Amount]: ({ amount }) => (amount ? undefined : 'amount not read'),
  [Need.Date]: ({ notes }) => (notes.includes(METADATA_DATE) ? 'date not read' : undefined),
  [Need.Party]: ({ party }) =>
    party === undefined || party === UNKNOWN_PARTY ? 'party not read' : undefined,
  [Need.Period]: ({ period }) => (period === undefined ? 'period not read' : undefined),
};

export const findDoubts = (found: Classification): string[] => [
  ...found.doubts,
  // Why: a confirmation takes its date, period and party from the document it confirms.
  ...(found.form.isSecondary ? [] : (found.kind.needs ?? [])).flatMap(
    (need) => MISSING[need](found) ?? [],
  ),
];
