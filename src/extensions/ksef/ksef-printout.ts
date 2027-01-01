import type { InvoiceReader } from '../../books/invoice.ts';
import { InvoiceSort } from '../../books/invoice.ts';
import { findDate, findDates } from '../../calendar/iso-date.ts';
import { Certainty } from '../../documents/document-kind.ts';
import {
  ISSUE_DATES,
  readDueDate,
  readInvoiceNumber,
  readInvoiceTotal,
} from '../../reading/invoice-labels.ts';
import { partyBlock, Role, readParty } from '../../reading/read-party.ts';

// Why: a number of KSeF holds the NIP of the seller and the day the system took the invoice, and the
// link printed under its QR code the same NIP and the date of issue, whatever program drew the page.
const KSEF_NUMBER =
  /(?<!korygowanej:? ?)\b(\d{10})-(?<y>20\d\d)(?<m>\d\d)(?<d>\d\d)-[0-9A-F]{6}-?[0-9A-F]{6}-[0-9A-F]{2}\b/;
const KSEF_LINK =
  /ksef\.mf\.gov\.pl\/(?:\w+\/)?invoice\/(\d{10})\/(?<d>\d\d)-(?<m>\d\d)-(?<y>20\d\d)/;

const PRINTED_NUMBERS: readonly RegExp[] = [
  /Numer Faktury: (.{1,60}?) Faktura (?:podstawowa|korygu|zaliczkow|rozliczeniow|uproszczon)/i,
  // Why: every seller numbers its own way, but a printout of KSeF often puts the number between "Nr"
  // and "Nr KSeF", so it is taken by its place, whatever it looks like.
  /Nr:? (?=[^:]*\d)((?:(?!Nr )[^:]){1,40}?) Nr KSeF/i,
];

const readNumber = (text: string): string | undefined =>
  PRINTED_NUMBERS.map((pattern) => pattern.exec(text)?.[1]).find((found) => found !== undefined) ??
  readInvoiceNumber(text);

// Why: a printout may put the date above its label, next to the date of sale, so of the dates around
// the label the one KSeF knows wins.
function readDate(text: string): string | undefined {
  const linked = findDate(text, [
    KSEF_LINK,
  ]);
  const accepted = findDate(text, [
    KSEF_NUMBER,
  ]);
  const issued = findDates(text, ISSUE_DATES);
  return linked ?? issued.find((date) => date === accepted) ?? issued[0] ?? accepted;
}

const CORRECTION = /Faktura (?:VAT )?(?:koryguj[aą]ca|korekta)|Korekta faktury/i;

// Why: the name of a party is read with no owner in mind, since its NIP already tells whose it is.
const NOBODY = {
  nip: '',
  surname: '(?!)',
};

export const ksefPrintout: InvoiceReader = {
  certainty: Certainty.Exact,
  extensions: [
    'pdf',
  ],
  id: 'KSEF_PDF',
  read: (text) => {
    const total = readInvoiceTotal(text);
    return {
      amount: total?.amount,
      buyer: {
        name: readParty(text, Role.Buyer, NOBODY),
        text: partyBlock(text, Role.Buyer),
      },
      currency: total?.currency,
      date: readDate(text),
      due: readDueDate(text),
      number: readNumber(text),
      seller: {
        name: readParty(text, Role.Seller, NOBODY),
        nip: (KSEF_NUMBER.exec(text) ?? KSEF_LINK.exec(text))?.[1],
        text: partyBlock(text, Role.Seller),
      },
      sort: CORRECTION.test(text) ? InvoiceSort.Correction : InvoiceSort.Invoice,
      text,
    };
  },
  when: {
    all: [
      /Faktur/i,
    ],
    any: [
      KSEF_NUMBER,
      KSEF_LINK,
      /N(?:r|umer) KSeF/i,
    ],
    none: [
      /Transaction details|Print-out date|Potwierdzenie (?:transakcji|przelewu|operacji|wykonania)/i,
    ],
  },
};
