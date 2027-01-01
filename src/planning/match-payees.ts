import { Section } from '../archive/section.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { DocumentKind, Price } from '../documents/document-kind.ts';
import { BOOKS_CURRENCY, Money, UNKNOWN_PARTY } from '../documents/document-kind.ts';
import type { FoundEntry, KnownInvoice } from './plan-entry.ts';

const CENT = 0.01;

// Why: a proforma is no proof of a cost, but it names who is paid as well as an invoice does.
export const checkNamesPayee = (kind: DocumentKind | undefined): boolean =>
  checkCounts(kind, Money.Due, Section.Income, Section.Expenses) ||
  checkCounts(kind, Money.Quoted, Section.Income, Section.Expenses);

const batchInvoices = (entries: readonly FoundEntry[]): KnownInvoice[] =>
  entries.flatMap(({ found: { amount, currency, date, kind, party } }) =>
    checkNamesPayee(kind) && amount && party !== undefined && party !== UNKNOWN_PARTY
      ? [
          {
            amount,
            currency,
            date: date ?? '',
            party,
          },
        ]
      : [],
  );

// Why: an invoice in another currency is matched by the price the bank names beside its own amount.
const checkIsPaid = (
  { amount, currency = BOOKS_CURRENCY }: KnownInvoice,
  prices: readonly Price[],
): boolean =>
  prices.some((price) => price.currency === currency && Math.abs(price.amount - amount) < CENT);

// Why: a payment from an account the settings do not name takes the party of the invoice it pays.
export function matchPayees(
  entries: readonly FoundEntry[],
  knownInvoices: readonly KnownInvoice[],
): void {
  const invoices = [
    ...knownInvoices,
    ...batchInvoices(entries),
  ];
  for (const { found } of entries) {
    const { amount, currency = BOOKS_CURRENCY, kind, original, party } = found;
    if (
      party !== UNKNOWN_PARTY ||
      amount === undefined ||
      !checkCounts(kind, Money.Paid, Section.Income, Section.Expenses)
    ) {
      continue;
    }
    const prices: Price[] = [
      {
        amount: Math.abs(amount),
        currency,
      },
      ...(original
        ? [
            original,
          ]
        : []),
    ];
    const invoice = invoices.find((candidate) => checkIsPaid(candidate, prices));
    if (invoice) {
      found.party = invoice.party;
      found.notes = [
        ...found.notes.filter((note) => !/not recognised/.test(note)),
        `payee matched by amount to ${invoice.party} invoice`,
      ];
    }
  }
}
