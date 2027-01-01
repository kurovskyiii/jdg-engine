import type { Settings } from './settings.ts';

export interface Counterparty {
  readonly names: readonly RegExp[];
  readonly party: string;
}

// Why: a document only this owner gets, described by him and not by the code.
export interface OwnDocument {
  readonly folder: string;
  readonly party: string;
  readonly titles: readonly RegExp[];
  readonly type: string;
  readonly words: readonly (readonly RegExp[])[];
  readonly yearly: YearlyWait | undefined;
}

export interface YearlyWait {
  readonly due: string;
  readonly isOptional: boolean;
}

// Why: no law tells which documents come every month, so only the owner can say what to wait for.
export interface MonthlyWait {
  readonly day: string | undefined;
  readonly isOptional: boolean;
  readonly party: string;
  readonly type: string;
}

export interface Rules {
  readonly awaited: readonly MonthlyWait[];
  readonly documents: readonly OwnDocument[];
  readonly parties: readonly Counterparty[];
}

// Why: the settings come with the build, while the rules are the owner's and live in his sheet.
export type Profile = Rules & Settings;

// Why: everything has to work for an owner who described nothing.
export const NO_RULES: Rules = {
  awaited: [],
  documents: [],
  parties: [],
};
