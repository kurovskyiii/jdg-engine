import type { Deadline } from '../calendar/deadline.ts';
import type { Settings } from './settings.ts';

// Why: a client abroad or his bank keeps a part of every payment back, a share of it or a sum, until
// the terms change.
export interface KeptBack {
  readonly amount: number;
  readonly isShare: boolean;
  readonly since: string;
}

// Why: everything that is true of a party as long as the two work together stands here, and only here.
export interface Party {
  readonly keptBack: readonly KeptBack[];
  readonly name: string;
  readonly writtenAs: readonly RegExp[];
}

export enum Every {
  Month = 'month',
  Year = 'year',
}

// Why: no law tells which papers of his own come every month or year, so only the owner can say.
export interface Wait {
  readonly deadline: Deadline;
  readonly every: Every;
  readonly isOptional: boolean;
  readonly party: string;
  readonly type: string;
}

// Why: a document only this owner gets, described by him and not by the code.
export interface OwnDocument {
  readonly closesYear: boolean;
  readonly folder: string;
  readonly party: string;
  readonly titles: readonly RegExp[];
  readonly type: string;
  readonly words: readonly (readonly RegExp[])[];
}

export interface Rules {
  readonly awaited: readonly Wait[];
  readonly documents: readonly OwnDocument[];
  readonly parties: readonly Party[];
}

// Why: the settings come with the build, while the rules are the owner's and live in his sheets.
export type Profile = Rules & Settings;

// Why: everything has to work for an owner who described nothing.
export const NO_RULES: Rules = {
  awaited: [],
  documents: [],
  parties: [],
};
