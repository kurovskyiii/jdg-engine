import type { Matcher } from '../documents/document-kind.ts';
import type { Counterparty } from '../settings/rules.ts';

export const findCounterparty = (
  counterparties: readonly Counterparty[],
  text: string,
): string | undefined =>
  counterparties.find(({ names }) => names.some((name) => name.test(text)))?.party;

export const anyCounterparty = (counterparties: readonly Counterparty[]): Matcher => ({
  test: (text) => findCounterparty(counterparties, text) !== undefined,
});
