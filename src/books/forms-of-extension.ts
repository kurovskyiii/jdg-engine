import type { SharedForm } from '../documents/document-kind.ts';
import type { Settings } from '../settings/settings.ts';
import { bookInvoice } from './book-invoice.ts';
import { bookTransfer } from './book-transfer.ts';
import type { Extension } from './extension.ts';

// Why: a reader only tells what the document says, and the core adds what it means in the books.
export const formsOfExtension = (
  { forms = [], invoices = [], transfers = [] }: Extension,
  settings: Settings,
): SharedForm[] => [
  ...forms,
  // Why: a transfer often names the invoice it pays, while no invoice confirms a transfer.
  ...transfers.map(({ read, ...reader }) => ({
    ...reader,
    extract: ({ text }: { readonly text: string }) => bookTransfer(read(text), settings),
  })),
  ...invoices.map(({ read, ...reader }) => ({
    ...reader,
    extract: ({ text }: { readonly text: string }) => bookInvoice(read(text), settings),
  })),
];
