import type { Figures } from './figures.ts';

export enum Confidence {
  High = 'high',
  Medium = 'medium',
  Low = 'low',
  None = 'none',
}

export enum Section {
  Zus = 'ZUS',
  Pit = 'PIT',
  Income = 'Income',
  Expenses = 'Expenses',
}

// Why: a field a document must have; one that was not read is shown for checking, never guessed
// in silence.
export enum Need {
  Amount = 'amount',
  Date = 'date',
  Party = 'party',
  Period = 'period',
}

export const UNKNOWN_PARTY = 'Unknown';

export interface RuleInput {
  readonly ext: string;
  readonly isScan?: boolean;
  readonly name: string;
  readonly text: string;
  readonly tight: string;
}

export interface Extraction {
  readonly amount?: number | undefined;
  readonly currency?: string | undefined;
  readonly data?: Figures | undefined;
  readonly date?: string | undefined;
  readonly docType?: string | undefined;
  readonly doubts?: readonly string[];
  readonly isPeriodAssumed?: boolean;
  readonly key?: string | undefined;
  readonly notes?: readonly string[];
  readonly number?: string | undefined;
  readonly party?: string | undefined;
  readonly period?: string | undefined;
  readonly section?: Section | undefined;
  readonly variant?: string | undefined;
}

export interface Matcher {
  test(text: string): boolean;
}

export interface Condition {
  readonly all?: readonly Matcher[];
  readonly any?: readonly Matcher[];
  readonly none?: readonly Matcher[];
}

export interface Placement {
  readonly date: string;
  readonly party: string | undefined;
  readonly period: string | undefined;
  readonly section: Section | undefined;
}

export interface Classification {
  amount: number | undefined;
  confidence: Confidence;
  currency: string | undefined;
  data: Figures | undefined;
  date: string | undefined;
  docType: string | undefined;
  readonly doubts: readonly string[];
  group: string | undefined;
  readonly isPeriodAssumed: boolean;
  key: string | undefined;
  notes: string[];
  number: string | undefined;
  party: string | undefined;
  period: string | undefined;
  readonly rule: DocumentRule;
  section: Section | undefined;
  variant: string | undefined;
}

export interface DocumentRule {
  readonly docType?: string;
  readonly extensions: readonly string[];
  readonly extract?: (input: RuleInput) => Extraction;
  readonly group?: (found: Classification) => string;
  readonly id: string;
  readonly isSecondary?: boolean;
  readonly needs?: readonly Need[];
  readonly party?: string;
  readonly periodFromDate?: (date: string) => string;
  readonly place: (found: Placement) => string;
  readonly when: Condition;
}
