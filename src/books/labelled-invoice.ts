import { Certainty } from '../documents/document-kind.ts';
import {
  checkIsDateAmbiguous,
  readDueDate,
  readInvoiceNumber,
  readInvoiceTotal,
  readIssueDate,
} from '../reading/invoice-labels.ts';
import { partyBlock, Role, readParty, readUnlabelledSeller } from '../reading/read-party.ts';
import type { Owner } from '../settings/settings.ts';
import type { InvoiceReader } from './invoice.ts';
import { InvoiceSort } from './invoice.ts';

const PROFORMA = /pro ?forma|Dokument dla zam[oó]wienia/i;
const RECEIPT = /^Receipt\b|Receipt (?:number|no\b|#)/i;
const CORRECTION = /Faktura (?:VAT )?(?:koryguj[aą]ca|korekta)|\bCredit note\b/i;
const POLISH = /Faktura|Data /;

function sortOf(text: string): InvoiceSort {
  if (PROFORMA.test(text)) {
    return InvoiceSort.Proforma;
  }
  if (RECEIPT.test(text)) {
    return InvoiceSort.Receipt;
  }
  return CORRECTION.test(text) ? InvoiceSort.Correction : InvoiceSort.Invoice;
}

// Why: an invoice outside KSeF, from abroad or from before it, has no form of its own, so it is read
// by the labels in use, and what none of them gives is left to check.
export const labelledInvoiceReader = (owner: Owner): InvoiceReader => ({
  certainty: Certainty.Labelled,
  extensions: [
    'pdf',
  ],
  id: 'EXPENSE_INVOICE',
  read: (text) => {
    const total = readInvoiceTotal(text);
    return {
      amount: total?.amount,
      buyer: {
        name: readParty(text, Role.Buyer, owner),
        text: partyBlock(text, Role.Buyer),
      },
      currency: total?.currency,
      date: readIssueDate(text),
      doubts:
        !POLISH.test(text) && checkIsDateAmbiguous(text)
          ? [
              'day and month of the date may be swapped',
            ]
          : [],
      due: readDueDate(text),
      number: readInvoiceNumber(text),
      seller: {
        name: readParty(text, Role.Seller, owner) ?? readUnlabelledSeller(text),
        text: partyBlock(text, Role.Seller),
      },
      sort: sortOf(text),
      text,
    };
  },
  when: {
    all: [
      new RegExp(
        String.raw`Nabywca[\s\S]{0,400}${owner.nip}|${owner.nip}[\s\S]{0,400}Nabywca|${owner.surname}`,
        'i',
      ),
    ],
    any: [
      /Faktura/i,
      /Invoice/i,
      /Receipt/i,
      /Rechnung/i,
      /Pro ?forma/i,
    ],
  },
});
