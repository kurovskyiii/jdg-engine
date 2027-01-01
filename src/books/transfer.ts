import type { Certainty, Condition } from '../documents/document-kind.ts';

// Why: what every bank confirms in some words of its own. A reader of one bank fills it in, and what
// the transfer means in the books is decided once for all of them.
export interface Transfer {
  readonly amount: number | undefined;
  readonly currency: string | undefined;
  readonly date: string | undefined;
  readonly doubts?: readonly string[];
  // Why: undefined when the confirmation does not say it, and the owner's name on a side tells.
  readonly isIncoming?: boolean | undefined;
  readonly payee: string;
  readonly payer: string;
  // Why: where the fields of a tax transfer stand: the title alone or the whole confirmation.
  readonly taxFields: string;
  readonly text: string;
  readonly title: string;
}

export interface TransferReader {
  readonly certainty: Certainty;
  readonly extensions: readonly string[];
  readonly id: string;
  readonly read: (text: string) => Transfer;
  readonly when: Condition;
}
