import type { Certainty, Condition } from '../documents/document-kind.ts';

export enum InvoiceSort {
  Correction = 'correction',
  Invoice = 'invoice',
  Proforma = 'proforma',
  Receipt = 'receipt',
}

export interface InvoiceParty {
  readonly name?: string | undefined;
  readonly nip?: string | undefined;
  // Why: where the invoice names the party, for a name an owner gave it in the settings.
  readonly text: string;
}

// Why: what every invoice says, whatever program drew it. A reader of one format fills it in, and
// whether it is a sale or a purchase, and whose, is decided once for all of them.
export interface Invoice {
  readonly amount: number | undefined;
  readonly buyer: InvoiceParty;
  readonly currency: string | undefined;
  readonly date: string | undefined;
  readonly doubts?: readonly string[];
  readonly due?: string | undefined;
  readonly number: string | undefined;
  readonly seller: InvoiceParty;
  readonly sort: InvoiceSort;
  readonly text: string;
}

export interface InvoiceReader {
  readonly certainty: Certainty;
  readonly extensions: readonly string[];
  readonly id: string;
  readonly read: (text: string) => Invoice;
  readonly when: Condition;
}
