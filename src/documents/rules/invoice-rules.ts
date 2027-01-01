import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import type { Client, Settings } from '../../settings/settings.ts';
import { parseMoney } from '../../text/parse-money.ts';
import type { DocumentRule } from '../document-rule.ts';
import { Need, Section, UNKNOWN_PARTY } from '../document-rule.ts';
import { findCounterparty } from './find-counterparty.ts';
import { placeBySection, placeInPeriod } from './placement.ts';
import {
  checkIsOwnSale,
  KSEF_LINK,
  readInvoiceNumber,
  readInvoiceTotal,
  readIssueDate,
} from './read-invoice.ts';
import { Role, readParty } from './read-party.ts';

const THIRD = 2;

interface InvoiceHeader {
  readonly date: string | undefined;
  readonly number: string | undefined;
}

interface InvoiceLayout {
  readonly match: RegExp;
  readonly read: (text: string) => InvoiceHeader;
}

// Why: these vendors' invoices do not use the Polish standard labels.
const INVOICE_LAYOUTS: readonly InvoiceLayout[] = [
  {
    match: /Flexispot/i,
    read: (text) => {
      const dates = text.match(/20\d\d-\d\d-\d\d/g) ?? [];
      return {
        date: dates[THIRD] ?? dates[0],
        number: /FAKTURA ([0-9A-Z]{8,})/.exec(text)?.[1],
      };
    },
  },
];

function readInvoiceHeader(text: string): InvoiceHeader {
  const layout = INVOICE_LAYOUTS.find(({ match }) => match.test(text));
  if (layout) {
    return layout.read(text);
  }
  return {
    date: readIssueDate(text),
    number: readInvoiceNumber(text),
  };
}

const clientInvoiceRule = (client: Client): DocumentRule => ({
  docType: 'Invoice',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const total =
      /(?:Razem do zap[lł]aty|Total due|DO ZAP[LŁ]ATY)[^0-9]{0,40}([\d ]+,\d\d) ?([A-Z]{3})?/i.exec(
        text,
      );
    return {
      amount: parseMoney(total?.[1]),
      currency: total?.[2] ?? 'PLN',
      date: findDate(text, [
        KSEF_LINK,
        DatePattern.yearMonthDay,
      ]),
      number: /Nr\/No\.? ([0-9]+\/[0-9]+\/20\d\d)/.exec(text)?.[1],
    };
  },
  id: 'CLIENT_INVOICE',
  needs: [
    Need.Amount,
    Need.Date,
  ],
  party: client.name,
  place: placeInPeriod(Section.Income),
  when: {
    all: [
      /Faktura\/Invoice/i,
      client.pattern,
    ],
  },
});

export const clientInvoiceRules = ({ client }: Settings): DocumentRule[] =>
  client
    ? [
        clientInvoiceRule(client),
      ]
    : [];

export const otherInvoiceRule = ({ owner, vendors }: Settings): DocumentRule => ({
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const isSale = checkIsOwnSale(text, owner);
    const party =
      findCounterparty(vendors, text) ??
      readParty(text, isSale ? Role.Buyer : Role.Seller, owner) ??
      UNKNOWN_PARTY;
    return {
      ...readInvoiceTotal(text),
      ...readInvoiceHeader(text),
      docType: /pro ?forma|Dokument dla zam[oó]wienia/i.test(text) ? 'Proforma' : 'Invoice',
      notes:
        party === UNKNOWN_PARTY
          ? [
              'vendor not recognised',
            ]
          : [],
      party,
      section: isSale ? Section.Income : Section.Expenses,
    };
  },
  id: 'EXPENSE_INVOICE',
  needs: [
    Need.Amount,
    Need.Date,
    Need.Party,
  ],
  place: placeBySection,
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
      /Pro ?forma/i,
    ],
  },
});
