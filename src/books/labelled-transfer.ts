import { DatePattern, datesAfter, findDate, findDates } from '../calendar/iso-date.ts';
import { Certainty } from '../documents/document-kind.ts';
import { readAnySum, readSumAfter } from '../reading/money.ts';
import { findPublicPayee } from './public-payee.ts';
import type { Transfer, TransferReader } from './transfer.ts';

const CONFIRMATION =
  /(?:potwierdzeni[ea]|szczeg[oó][lł]y|dow[oó]d) (?:\p{L}+ ){0,2}(?:transakcji|przelewu|operacji|p[lł]atno[sś]ci|zlecenia|wp[lł]aty)|(?:transaction|transfer) (?:details|confirmation)|payment confirmation|confirmation of (?:the )?(?:transaction|transfer|payment)/iu;
// Why: a screenshot may say little more than the amount, but the account of ZUS or of the tax office
// leaves no doubt what was paid.
const MENTION =
  /potwierdzenie|przelew|polecenie|transakcj|transaction|transfer|payment|wp[lł]at|operacj/i;
// Why: a statement lists many payments, and an invoice only asks for one.
const NOT_ONE_PAYMENT =
  /wyci[aą]g (?:bankowy|z rachunku|nr)|account statement|statement of account|Sprzedawca|Nabywca|Bill(?:ed)? to\b|Invoice (?:number|date)|Rechnungsdatum/i;

const NEXT_LABEL =
  '(?:Nadawca|Nazwa|Dane|Odbiorca|Zleceniodawca|Rachunek|Numer|Nr|Konto|Tytu[lł]\\w*|Kwota|Data|Adres|Bank|Waluta|Typ|Rodzaj|Symbol|Okres|Opis|Amount|Title|Reference|Sender|Payer|Recipient|Beneficiary|IBAN|Account|Date|Transaction|Currency|From|To)';
const fieldAfter = (labels: string, length: number): RegExp =>
  new RegExp(
    `(?:${labels})(?: przelewu| operacji| p[lł]atno[sś]ci| transakcji)?:? (.{0,${length}}?)(?= ${NEXT_LABEL}\\b|$)`,
    'i',
  );
const NAME_LENGTH = 120;
const TITLE_LENGTH = 160;
const PAYEE = fieldAfter(
  'Nazwa odbiorcy|Dane odbiorcy|Odbiorca|Beneficjent|Recipient|Beneficiary',
  NAME_LENGTH,
);
const PAYER = fieldAfter(
  'Nazwa nadawcy|Dane nadawcy|Nadawca|Zleceniodawca|Sender|Payer|Ordering party',
  NAME_LENGTH,
);
const TITLE = fieldAfter('Tytu[lł]\\w*|Title|Reference|Opis', TITLE_LENGTH);

const AMOUNTS: readonly string[] = [
  'Kwota(?: (?:przelewu|transakcji|operacji|zlecenia|p[lł]atno[sś]ci|podatku|wp[lł]aty))?(?! ca[lł]kowita)',
  '(?:Transaction |Transfer |Payment )?Amount',
  'Kwota ca[lł]kowita',
];

const DATE_LABEL =
  '(?:Data(?: i godzina)?(?: (?:z[lł]o[zż]enia|wykonania|realizacji|nadania))?(?: (?:transakcji|operacji|przelewu|zlecenia|p[lł]atno[sś]ci|ksi[eę]gowania|waluty|obci[aą][zż]enia|uznania|realizacji|wykonania|p[lł]atniczego)){0,2}|(?:Transaction|Booking|Execution|Payment|Value) date|Date of (?:transaction|payment|execution)):? ?';
const PAID_ON = datesAfter(DATE_LABEL);

const INCOMING = /przychodz[aą]c|uznani[ea]|wp[lł]yw|\bincoming\b/i;
const OUTGOING = /wychodz[aą]c|obci[aą][zż]eni[ea]|wydatek|\boutgoing\b/i;

function paidOn(text: string): Pick<Transfer, 'date' | 'doubts'> {
  const date = findDate(text, PAID_ON);
  if (date !== undefined) {
    return {
      date,
    };
  }
  const dates = new Set(
    findDates(text, [
      DatePattern.yearMonthDay,
      DatePattern.dayMonthYear,
    ]),
  );
  const [only] = dates;
  return {
    date: only,
    doubts:
      dates.size > 1
        ? [
            'which date is the payment date is unclear',
          ]
        : [],
  };
}

const field = (text: string, pattern: RegExp): string => pattern.exec(text)?.[1] ?? '';

const partiesOf = (text: string) => ({
  payee: field(text, PAYEE),
  title: field(text, TITLE),
});

function directionOf(text: string, amount: number | undefined): boolean | undefined {
  if ((amount !== undefined && amount < 0) || OUTGOING.test(text)) {
    return false;
  }
  return INCOMING.test(text) ? true : undefined;
}

// Why: any bank or payment service confirms a transfer with the same facts under labels of its own,
// so they are read by the labels in use, and what none of them gives is left to check.
export const labelledTransferReader: TransferReader = {
  certainty: Certainty.Labelled,
  extensions: [
    'pdf',
    'png',
    'jpg',
    'jpeg',
  ],
  id: 'LABELLED_TRANSFER',
  read: (text) => {
    const sum =
      AMOUNTS.map((label) => readSumAfter(text, label)).find((found) => found !== undefined) ??
      readAnySum(text);
    return {
      amount: sum?.amount,
      currency: sum?.currency,
      ...paidOn(text),
      ...partiesOf(text),
      isIncoming: directionOf(text, sum?.amount),
      payer: field(text, PAYER),
      taxFields: text,
      text,
    };
  },
  when: {
    all: [
      {
        test: (text) =>
          CONFIRMATION.test(text) ||
          (MENTION.test(text) && findPublicPayee(text, partiesOf(text)) !== undefined),
      },
    ],
    none: [
      NOT_ONE_PAYMENT,
    ],
  },
};
