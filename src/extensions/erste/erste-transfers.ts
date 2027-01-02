import type { TransferReader } from '../../books/transfer.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { Certainty } from '../../documents/document-kind.ts';
import { parseMoney } from '../../text/parse-money.ts';

const field = (text: string, pattern: RegExp): string => pattern.exec(text)?.[1] ?? '';

// Why: the confirmation made in the application of the bank, before 2026 named Santander.
const applicationReader: TransferReader = {
  certainty: Certainty.Layout,
  extensions: [
    'pdf',
  ],
  id: 'BANK_TRANSFER',
  read: (text) => {
    const [, amount, currency] = /amount: (-?[\d ]+,\d\d) ([A-Z]{3})/i.exec(text) ?? [];
    const title = field(text, /reference: (.{0,160}?) amount:/i);
    return {
      amount: parseMoney(amount),
      currency,
      date: findDate(text, [
        /transaction date: (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/i,
        DatePattern.dayMonthYear,
      ]),
      payee: field(text, /Recipient information name and surname: (.{0,120}?) account number/i),
      payer: field(text, /Sender information name and surname: (.{0,120}?) account number/i),
      taxFields: title,
      text,
      title,
    };
  },
  when: {
    all: [
      /Transaction details/i,
      /Recipient information/i,
    ],
  },
};

// Why: the printout of one operation is a table, whose sum Drive reads before the date or last of all.
const SUM = String.raw`(-?\d{1,3}(?: \d{3})*,\d\d) ([A-Z]{3})\b`;
const SUMS: readonly RegExp[] = [
  new RegExp(String.raw`${SUM} 20\d\d-\d\d-\d\d`),
  new RegExp(SUM),
];

// Why: the printout of one operation made on the website of the bank.
const websiteReader: TransferReader = {
  certainty: Certainty.Layout,
  extensions: [
    'pdf',
  ],
  id: 'BANK_STATEMENT_ITEM',
  read: (text) => {
    const [, sum, currency] = SUMS.map((pattern) => pattern.exec(text)).find(Boolean) ?? [];
    const amount = parseMoney(sum);
    const title = field(text, /Reference: (.{0,160})/i);
    return {
      amount,
      currency,
      date: findDate(text, [
        /,\d\d [A-Z]{3} (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
        /Transaction date (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/i,
      ]),
      isIncoming: amount !== undefined && amount > 0,
      payee: field(text, /To account: [\d ]+ (.{0,120}?) Reference:/i),
      payer: field(text, /From account: [\d ]+ (.{0,160}?) To account:/i),
      taxFields: title,
      text,
      title,
    };
  },
  when: {
    all: [
      /Print-out date/i,
      /Transaction date/i,
    ],
  },
};

export const ersteTransfers: readonly TransferReader[] = [
  applicationReader,
  websiteReader,
];
