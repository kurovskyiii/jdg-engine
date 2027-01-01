import { DatePattern, datesAfter, findDate, findDates } from '../../calendar/iso-date.ts';
import { parseMoney } from '../../text/parse-money.ts';
import type { DocumentRule, Extraction } from '../document-rule.ts';
import { Need } from '../document-rule.ts';
import { placeBySection } from './placement.ts';
import { findPublicPayee, PublicPayee } from './public-payee.ts';
import { readPublicPayment } from './public-payment.ts';

const CONFIRMATION =
  /potwierdzenie|szczeg[oó][lł]y (?:transakcji|operacji|przelewu|p[lł]atno[sś]ci)|przelew|polecenie|transakcj|transaction|transfer|payment|wp[lł]at|operacj/i;
// Why: a statement lists many payments, and a bill only asks for one.
const NOT_ONE_PAYMENT =
  /\bfaktura\b|wyci[aą]g (?:bankowy|z rachunku|nr)|account statement|statement of account/i;

const PAYEE =
  /(?:Nazwa odbiorcy|Odbiorca|Dane odbiorcy|Beneficjent|Recipient|Beneficiary)[^:]{0,12}:? (.{0,120})/i;
const TITLE =
  /(?:Tytu[lł]\w*(?: przelewu| operacji| p[lł]atno[sś]ci| transakcji)?|Title|Reference|Opis\w*(?: transakcji| operacji)?):? (.{0,160})/i;

// Why: an account number may stand right before the amount, and its groups of four digits never fit
// groups of three.
const MONEY = String.raw`(-?(?:\d{1,3}(?:[ .,]\d{3})+|\d+)[.,]\d\d)(?!\d)`;
const AMOUNTS: readonly RegExp[] = [
  `Kwota(?: (?:przelewu|transakcji|operacji|zlecenia|p[lł]atno[sś]ci|podatku|wp[lł]aty))?(?! ca[lł]kowita)`,
  '(?:Transaction |Transfer |Payment )?Amount',
  'Kwota ca[lł]kowita',
].map((label) => new RegExp(`${label}[ :]*(?:PLN )?${MONEY}`, 'i'));
const ANY_AMOUNT = new RegExp(String.raw`(?<!\d)${MONEY} ?(?:PLN|z[lł])`, 'i');

const DATE_LABEL =
  '(?:Data(?: i godzina)?(?: (?:z[lł]o[zż]enia|wykonania|realizacji|nadania))?(?: (?:transakcji|operacji|przelewu|zlecenia|p[lł]atno[sś]ci|ksi[eę]gowania|waluty|obci[aą][zż]enia|realizacji|wykonania|p[lł]atniczego)){0,2}|(?:Transaction|Booking|Execution|Payment|Value) date|Date of (?:transaction|payment|execution)):? ?';
const PAID_ON = datesAfter(DATE_LABEL);

function paidOn(text: string): Pick<Extraction, 'date' | 'doubts'> {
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

const payeeOf = (text: string): PublicPayee | undefined =>
  findPublicPayee(text, {
    payee: field(text, PAYEE),
    title: field(text, TITLE),
  });

const readAmount = (text: string): number | undefined =>
  [
    ...AMOUNTS,
    ANY_AMOUNT,
  ]
    .map((pattern) => parseMoney(pattern.exec(text)?.[1]))
    .find((amount) => amount !== undefined);

// Why: contributions and taxes are paid from any bank, by card or through a service, and each
// confirms it in its own layout, so the payee is found by its account and the rest by the labels.
const publicPaymentRule = (payee: PublicPayee): DocumentRule => ({
  docType: 'Payment',
  extensions: [
    'pdf',
    'png',
    'jpg',
    'jpeg',
  ],
  extract: ({ text }) => {
    const { date, doubts = [] } = paidOn(text);
    const paid = readPublicPayment({
      date,
      payee,
      text,
    });
    return {
      amount: readAmount(text),
      date,
      ...paid,
      doubts: [
        ...doubts,
        ...(paid.doubts ?? []),
      ],
    };
  },
  id: `PUBLIC_PAYMENT_${payee}`,
  needs: [
    Need.Amount,
    Need.Date,
  ],
  place: placeBySection,
  when: {
    all: [
      CONFIRMATION,
      {
        test: (text) => payeeOf(text) === payee,
      },
    ],
    none: [
      NOT_ONE_PAYMENT,
    ],
  },
});

export const publicPaymentRules: readonly DocumentRule[] = [
  publicPaymentRule(PublicPayee.Zus),
  publicPaymentRule(PublicPayee.Tax),
];
