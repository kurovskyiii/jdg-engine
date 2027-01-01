import type { Counterparty } from '../../settings/settings.ts';
import type { Matcher } from '../document-kind.ts';

export const findCounterparty = (
  counterparties: readonly Counterparty[],
  text: string,
): string | undefined => counterparties.find(({ pattern }) => pattern.test(text))?.party;

export const anyCounterparty = (counterparties: readonly Counterparty[]): Matcher => ({
  test: (text) => findCounterparty(counterparties, text) !== undefined,
});
