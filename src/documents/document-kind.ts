import type { Figures } from '../archive/figures.ts';
import type { IndexRow } from '../archive/index-row.ts';
import type { Section } from '../archive/section.ts';

export enum Confidence {
  High = 'high',
  Medium = 'medium',
  Low = 'low',
  None = 'none',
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

export interface FormInput {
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
  docType: string;
  readonly doubts: readonly string[];
  readonly form: DocumentForm;
  group: string | undefined;
  readonly isPeriodAssumed: boolean;
  key: string | undefined;
  readonly kind: DocumentKind;
  notes: string[];
  number: string | undefined;
  party: string | undefined;
  period: string | undefined;
  section: Section | undefined;
  variant: string | undefined;
}

// Why: an official format or a mark only one document has is tried first, then a layout known from
// one bank, and last the labels any bank or shop may print, whatever the order of the catalogue.
export enum Certainty {
  Exact = 0,
  Layout = 1,
  Labelled = 2,
}

export interface DocumentForm {
  readonly certainty?: Certainty;
  readonly extensions: readonly string[];
  readonly extract?: (input: FormInput) => Extraction;
  readonly group?: (found: Classification) => string;
  readonly id: string;
  readonly isSecondary?: boolean;
  readonly place?: (found: Placement) => string;
  readonly when: Condition;
}

export enum Money {
  Due = 'due',
  Paid = 'paid',
  Quoted = 'quoted',
  Returned = 'returned',
}

// Why: the checks add up money by what it means here, never by the name of a type.
export interface Accounting {
  readonly ledger: Section;
  readonly money: Money;
}

export enum Importance {
  Required = 'required',
  Advised = 'advised',
  Informative = 'informative',
}

export interface MonthlyExpectation {
  readonly dueDay: string;
  readonly importance: Importance;
  readonly monthsLater?: number;
}

export interface YearlyExpectation {
  readonly due: string;
  readonly importance: Importance;
  readonly isExpected?: (rows: readonly IndexRow[], year: string) => boolean;
  readonly label: string;
  readonly periodOf?: (year: string) => string;
}

export interface FiguresSource {
  readonly files: RegExp;
  readonly read: (text: string) => Figures | undefined;
}

// Why: everything the engine knows of a kind of document stands in its one entry, so a new kind is
// one more entry and no other code learns of it.
export interface DocumentKind {
  readonly accounting?: Accounting;
  readonly figures?: FiguresSource;
  readonly forms: readonly DocumentForm[];
  readonly monthly?: MonthlyExpectation;
  readonly needs?: readonly Need[];
  readonly party?: string;
  readonly periodFromDate?: (date: string) => string;
  readonly place: (found: Placement) => string;
  readonly section?: Section;
  readonly types: readonly [
    string,
    ...string[],
  ];
  readonly yearly?: YearlyExpectation;
}
