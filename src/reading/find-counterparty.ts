import type { Party } from '../settings/rules.ts';

export const findCounterparty = (parties: readonly Party[], text: string): string | undefined =>
  parties.find(({ writtenAs }) => writtenAs.some((name) => name.test(text)))?.name;
