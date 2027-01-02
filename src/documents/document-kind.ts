import type { Figures } from '../archive/figures.ts';
import type { Section } from '../archive/section.ts';
import type { Variant } from '../archive/variant.ts';
import type { Deadline } from '../calendar/deadline.ts';
import type { Every } from '../settings/rules.ts';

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
export const BOOKS_CURRENCY = 'PLN';

export interface FormInput {
  readonly ext: string;
  readonly isScan?: boolean;
  readonly text: string;
  readonly tight: string;
}

// Why: a card paid abroad is charged in zloty, while the invoice names the price in its own currency.
export interface Price {
  readonly amount: number;
  readonly currency: string;
}

export interface Extraction {
  readonly amount?: number | undefined;
  readonly currency?: string | undefined;
  readonly data?: Figures | undefined;
  readonly date?: string | undefined;
  readonly docType?: string | undefined;
  readonly doubts?: readonly string[];
  readonly due?: string | undefined;
  readonly isPeriodAssumed?: boolean;
  readonly key?: string | undefined;
  readonly notes?: readonly string[];
  readonly number?: string | undefined;
  readonly original?: Price | undefined;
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
  readonly due: string | undefined;
  readonly form: DocumentForm;
  group: string | undefined;
  readonly isPeriodAssumed: boolean;
  key: string | undefined;
  readonly kind: DocumentKind;
  notes: string[];
  number: string | undefined;
  readonly original: Price | undefined;
  party: string | undefined;
  period: string | undefined;
  section: Section | undefined;
  variant: string | undefined;
}

// Why: an official format or a mark only one document has is tried first, then a layout known from
// one bank, then the words the owner describes his own papers by, the heading of a contract, and last
// the labels any bank or shop may print, whatever the order of the catalogue.
export enum Certainty {
  Exact = 0,
  Layout = 1,
  Described = 2,
  Headed = 3,
  Labelled = 4,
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

// Why: one confirmation of a bank may be a payment of any kind and one invoice a sale or a purchase,
// so a shared form reads first and what it read tells the kind.
export interface SharedForm extends DocumentForm {
  readonly extract: (input: FormInput) => Extraction;
}

export enum Money {
  Corrected = 'corrected',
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
}

// Why: a document that must come every month or every year, with its one deadline; a month or a year
// that misses it is not complete.
export interface Expectation {
  readonly confirmedBy?: Variant;
  readonly deadline: Deadline;
  readonly every: Every;
  readonly importance: Importance;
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
  readonly expected?: readonly Expectation[];
  readonly figures?: FiguresSource;
  readonly forms: readonly DocumentForm[];
  readonly needs?: readonly Need[];
  readonly party?: string;
  readonly periodFromDate?: (date: string) => string;
  readonly place: (found: Placement) => string;
  readonly section?: Section;
  readonly types: readonly [
    string,
    ...string[],
  ];
}
