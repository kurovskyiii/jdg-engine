import { DatePattern, findDate, isoDate } from '../../calendar/iso-date.ts';
import type { Settings } from '../../settings/settings.ts';
import { parseMoney } from '../../text/parse-money.ts';
import type { DocumentRule, Extraction } from '../document-rule.ts';
import { Need, Section, UNKNOWN_PARTY } from '../document-rule.ts';
import { findCounterparty } from './find-counterparty.ts';
import { placeBySection, placeInFolder } from './placement.ts';
import { findPublicPayee, payeeByName } from './public-payee.ts';
import { readPublicPayment, readPublicRefund } from './public-payment.ts';

const COUNTERPARTY_SHOWN = 60;

const field = (text: string, pattern: RegExp): string => pattern.exec(text)?.[1] ?? '';

export const bankDetailsRule: DocumentRule = {
  docType: 'Account-Details',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const bank = /Erste/i.test(text) ? 'Erste' : 'Bank';
    return {
      date: findDate(text, [
        DatePattern.dayMonthYear,
      ]),
      party: /Santander/i.test(text) ? 'Santander' : bank,
      variant: /Data for a foreign transfer/i.test(text) ? 'EN' : 'PL',
    };
  },
  id: 'BANK_DETAILS',
  place: placeInFolder('Company/Bank'),
  when: {
    any: [
      /Dane do przelewu zagranicznego/i,
      /Data for a foreign transfer/i,
    ],
  },
};

interface Transfer {
  readonly name: string;
  readonly settings: Settings;
  readonly text: string;
}

function ownTransfer({ text, name, settings }: Transfer, paid: Extraction): Extraction {
  const recipient = field(
    text,
    /Recipient information name and surname: (.{0,120}?) account number/i,
  );
  const sender = field(text, /Sender information name and surname: (.{0,120}?) account number/i);
  const reference = field(text, /reference: (.{0,160}?) amount:/i);
  const isIncoming = new RegExp(settings.owner.surname, 'i').test(recipient);
  const office = isIncoming
    ? payeeByName(sender)
    : findPublicPayee(text, {
        payee: recipient,
        title: reference,
      });
  if (office) {
    return {
      ...paid,
      ...(isIncoming
        ? readPublicRefund(office)
        : readPublicPayment({
            date: paid.date,
            payee: office,
            text: reference,
          })),
    };
  }
  const party =
    findCounterparty(settings.vendors, isIncoming ? sender : `${recipient} ${reference}`) ??
    UNKNOWN_PARTY;
  const counterparty = isIncoming ? sender : recipient;
  return {
    ...paid,
    notes:
      party === UNKNOWN_PARTY
        ? [
            `counterparty not recognised: ${counterparty.slice(0, COUNTERPARTY_SHOWN)}`,
          ]
        : [],
    party,
    section: isIncoming ? Section.Income : Section.Expenses,
    variant: /Verification|weryfikac/i.test(`${text} ${name}`) ? 'Verification' : undefined,
  };
}

const transferRule = (settings: Settings): DocumentRule => ({
  docType: 'Payment',
  extensions: [
    'pdf',
  ],
  extract: ({ text, name }) => {
    const amount = /amount: (-?[\d ]+,\d\d) ([A-Z]{3})/i.exec(text);
    const paid = {
      amount: parseMoney(amount?.[1]),
      currency: amount?.[2],
      date: findDate(text, [
        /transaction date: (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/i,
        /(?<d>\d\d)-(?<m>\d\d)-(?<y>20\d\d)/,
        DatePattern.dayMonthYear,
      ]),
    };
    return ownTransfer(
      {
        name,
        settings,
        text,
      },
      paid,
    );
  },
  id: 'BANK_TRANSFER',
  needs: [
    Need.Amount,
    Need.Date,
  ],
  place: placeBySection,
  when: {
    all: [
      /Transaction details/i,
      /Recipient information/i,
    ],
  },
});

function statementItem(text: string, settings: Settings): Extraction {
  const item = /(-?[\d ]+,\d\d) ([A-Z]{3}) (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/.exec(text);
  const groups = item?.groups ?? {};
  const date = item ? isoDate(Number(groups.y), Number(groups.m), Number(groups.d)) : undefined;
  const amount = parseMoney(item?.[1]);
  const paid = {
    amount,
    currency: item?.[2],
    date,
  };
  const isOutgoing = amount !== undefined && amount < 0;
  const payee = field(text, /To account: [\d ]+ (.{0,120}?) Reference:/i) || text;
  const title = field(text, /Reference: (.{0,160})/i);
  const office = isOutgoing
    ? findPublicPayee(text, {
        payee,
        title,
      })
    : undefined;
  if (office) {
    return {
      ...paid,
      ...readPublicPayment({
        date,
        payee: office,
        text: title,
      }),
    };
  }
  const withoutOwner = text.replace(new RegExp(`${settings.owner.surname}.{0,80}`, 'i'), '');
  return {
    ...paid,
    party: findCounterparty(settings.vendors, withoutOwner) ?? UNKNOWN_PARTY,
    section: amount !== undefined && amount > 0 ? Section.Income : Section.Expenses,
  };
}

const statementItemRule = (settings: Settings): DocumentRule => ({
  docType: 'Payment',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => statementItem(text, settings),
  id: 'BANK_STATEMENT_ITEM',
  needs: [
    Need.Amount,
    Need.Date,
  ],
  place: placeBySection,
  when: {
    all: [
      /Print-out date/i,
      /Transaction date/i,
    ],
  },
});

export const bankPaymentRules = (settings: Settings): DocumentRule[] => [
  transferRule(settings),
  statementItemRule(settings),
];
