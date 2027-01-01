import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import type { Client, Settings } from '../../settings/settings.ts';
import { parseMoney } from '../../text/parse-money.ts';
import type { DocumentRule } from '../document-rule.ts';
import { Section } from '../document-rule.ts';
import { findCounterparty } from './find-counterparty.ts';
import { placeInPeriod } from './placement.ts';
import { readSeller } from './read-seller.ts';

const UNKNOWN = 'Unknown';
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

const INVOICE_NUMBERS: readonly RegExp[] = [
  // Why: every seller numbers its own way, but a KSeF printout always puts the number between "Nr"
  // and "Nr KSeF", so it is taken by its place, whatever it looks like.
  /Nr:? (?=[^:]*\d)((?:(?!Nr )[^:]){1,40}?) Nr KSeF/i,
  /(?:Faktura(?: VAT)?|Nr) (?:nr )?([A-Z]{0,4}[0-9]+\/[0-9]+\/20\d\d|[A-Z]{1,4}\/[0-9/]+)/i,
  // Why: a shop numbers its invoices its own way, "FS-1234/26/AB1/12", but labels them "Faktura Nr".
  /Faktura(?: VAT)? nr:? ((?=\S*\d)[A-Z0-9]+(?:[-/][A-Z0-9]+)+)(?= |$)/i,
];

const readNumber = (text: string): string | undefined =>
  INVOICE_NUMBERS.map((pattern) => pattern.exec(text)?.[1]).find((number) => number !== undefined);

function readInvoiceHeader(text: string): InvoiceHeader {
  const layout = INVOICE_LAYOUTS.find(({ match }) => match.test(text));
  if (layout) {
    return layout.read(text);
  }
  return {
    date: findDate(text, [
      /Data wystawienia:? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/i,
      /(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d) Data wystawienia/i,
      /Data wystawienia (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/i,
      DatePattern.yearMonthDay,
    ]),
    number: readNumber(text),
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
        DatePattern.yearMonthDay,
      ]),
      number: /Nr\/No\.? ([0-9]+\/[0-9]+\/20\d\d)/.exec(text)?.[1],
    };
  },
  id: 'CLIENT_INVOICE',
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

export const expenseInvoiceRule = ({ owner, vendors }: Settings): DocumentRule => ({
  docType: 'Invoice',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const party = findCounterparty(vendors, text) ?? readSeller(text, owner) ?? UNKNOWN;
    const { date, number } = readInvoiceHeader(text);
    return {
      amount: parseMoney(
        /(?:Razem do zap[lł]aty|DO ZAP[LŁ]ATY|Do zap[lł]aty):? ([\d .]+,\d\d)/i.exec(text)?.[1],
      ),
      date,
      docType: /pro ?forma|Dokument dla zam[oó]wienia/i.test(text) ? 'Proforma' : 'Invoice',
      notes:
        party === UNKNOWN
          ? [
              'vendor not recognised',
            ]
          : [],
      number,
      party,
    };
  },
  id: 'EXPENSE_INVOICE',
  place: placeInPeriod(Section.Expenses),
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
