import { Section } from '../archive/section.ts';
import { Variant } from '../archive/variant.ts';
import { DocType } from '../documents/doc-type.ts';
import type { Extraction, Price } from '../documents/document-kind.ts';
import { BOOKS_CURRENCY, UNKNOWN_PARTY } from '../documents/document-kind.ts';
import { findCounterparty } from '../reading/find-counterparty.ts';
import { readAnySum } from '../reading/money.ts';
import { payerName } from '../reading/read-party.ts';
import type { Profile } from '../settings/rules.ts';
import { findPublicPayee, payeeByName } from './public-payee.ts';
import { readPublicPayment, readPublicRefund } from './public-payment.ts';
import type { Transfer } from './transfer.ts';

const COUNTERPARTY_SHOWN = 60;
const VERIFICATION = /weryfikac|verification/i;

// Why: a bank writes the price a card paid abroad in the title, "20.00 USD".
function originalPrice({ currency = BOOKS_CURRENCY, title }: Transfer): Price | undefined {
  const price = readAnySum(title);
  return price?.currency !== undefined && price.currency !== currency
    ? {
        amount: Math.abs(price.amount),
        currency: price.currency,
      }
    : undefined;
}

const doubtsOf = ({ amount, currency = BOOKS_CURRENCY, doubts = [] }: Transfer): string[] => [
  ...doubts,
  ...(amount !== undefined && currency !== BOOKS_CURRENCY
    ? [
        `the amount is in ${currency}, the books are in ${BOOKS_CURRENCY}`,
      ]
    : []),
];

function bookWithCounterparty(
  transfer: Transfer,
  isIncoming: boolean,
  { parties }: Profile,
): Extraction {
  const { payee, payer, text, title } = transfer;
  const counterparty = isIncoming ? payer : payee;
  // Why: a shop is often paid through a payment service, which hides its name, while whoever pays an
  // invoice does it in his own.
  const party = isIncoming
    ? (findCounterparty(parties, payer) ?? (payerName(payer) || undefined))
    : (findCounterparty(parties, payee) ?? findCounterparty(parties, title));
  return {
    docType: DocType.Payment,
    notes:
      party === undefined
        ? [
            `counterparty not recognised: ${counterparty.slice(0, COUNTERPARTY_SHOWN)}`,
          ]
        : [],
    original: originalPrice(transfer),
    party: party ?? UNKNOWN_PARTY,
    section: isIncoming ? Section.Income : Section.Expenses,
    variant: VERIFICATION.test(text) ? Variant.Verification : undefined,
  };
}

function bookWithOffice(
  { date, payee, payer, taxFields, text, title }: Transfer,
  isIncoming: boolean,
): Extraction | undefined {
  if (isIncoming) {
    const office = payeeByName(payer);
    return office && readPublicRefund(office);
  }
  const office = findPublicPayee(text, {
    payee,
    title,
  });
  return (
    office &&
    readPublicPayment({
      date,
      payee: office,
      text: taxFields,
    })
  );
}

export function bookTransfer(transfer: Transfer, settings: Profile): Extraction {
  const { amount, currency, date, payee, payer } = transfer;
  const isOwner = new RegExp(settings.owner.surname, 'i');
  const isIncoming = transfer.isIncoming ?? isOwner.test(payee);
  const isOwn = isOwner.test(payee) && isOwner.test(payer);
  const booked: Extraction = isOwn
    ? {
        docType: DocType.OwnTransfer,
      }
    : (bookWithOffice(transfer, isIncoming) ??
      bookWithCounterparty(transfer, isIncoming, settings));
  return {
    amount,
    currency,
    date,
    ...booked,
    doubts: [
      ...doubtsOf(transfer),
      ...(booked.doubts ?? []),
    ],
  };
}
