import type { Settings } from './settings.ts';

export interface Counterparty {
  readonly names: readonly RegExp[];
  readonly party: string;
}

// Why: the client pays less than the invoice says by his usual tax and fees.
export interface Client extends Counterparty {
  readonly expectedDiffPct: number;
}

export interface OwnMonthly {
  readonly every: 'month';
  readonly isOptional: boolean;
}

export interface OwnYearly {
  readonly due: string;
  readonly every: 'year';
  readonly isOptional: boolean;
}

// Why: a document only this owner gets, described by him and not by the code.
export interface OwnDocument {
  readonly expected: OwnMonthly | OwnYearly | undefined;
  readonly folder: string | undefined;
  readonly isNumbered: boolean;
  readonly party: string;
  readonly type: string;
  // Why: a document has to carry one way to write each of them.
  readonly words: readonly (readonly RegExp[])[];
}

export interface Rules {
  readonly client: Client | undefined;
  readonly documents: readonly OwnDocument[];
  readonly vendors: readonly Counterparty[];
}

// Why: the settings come with the build, while the rules are the owner's and live in his sheet.
export type Profile = Rules & Settings;

export const NO_RULES: Rules = {
  client: undefined,
  documents: [],
  vendors: [],
};
