import { Section } from '../../archive/section.ts';
import { Variant } from '../../archive/variant.ts';
import { DatePattern, findDate, isoDate } from '../../calendar/iso-date.ts';
import type { Settings } from '../../settings/settings.ts';
import { parseMoney } from '../../text/parse-money.ts';
import { DocType } from '../doc-type.ts';
import type { Extraction } from '../document-kind.ts';
import { Certainty, UNKNOWN_PARTY } from '../document-kind.ts';
import type { SharedForm } from '../shared-form.ts';
import { findCounterparty } from './find-counterparty.ts';
import { findPublicPayee, payeeByName } from './public-payee.ts';
import { readPublicPayment, readPublicRefund } from './public-payment.ts';

const COUNTERPARTY_SHOWN = 60;

const field = (text: string, pattern: RegExp): string => pattern.exec(text)?.[1] ?? '';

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
    docType: DocType.Payment,
    notes:
      party === UNKNOWN_PARTY
        ? [
            `counterparty not recognised: ${counterparty.slice(0, COUNTERPARTY_SHOWN)}`,
          ]
        : [],
    party,
    section: isIncoming ? Section.Income : Section.Expenses,
    variant: /Verification|weryfikac/i.test(`${text} ${name}`) ? Variant.Verification : undefined,
  };
}

const detailsForm = (settings: Settings): SharedForm => ({
  certainty: Certainty.Layout,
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
    docType: DocType.Payment,
    party: findCounterparty(settings.vendors, withoutOwner) ?? UNKNOWN_PARTY,
    section: amount !== undefined && amount > 0 ? Section.Income : Section.Expenses,
  };
}

const statementItemForm = (settings: Settings): SharedForm => ({
  certainty: Certainty.Layout,
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => statementItem(text, settings),
  id: 'BANK_STATEMENT_ITEM',
  when: {
    all: [
      /Print-out date/i,
      /Transaction date/i,
    ],
  },
});

// Why: the two printouts of one bank, of its application and of its website, in English.
export const transferForms = (settings: Settings): readonly SharedForm[] => [
  detailsForm(settings),
  statementItemForm(settings),
];
