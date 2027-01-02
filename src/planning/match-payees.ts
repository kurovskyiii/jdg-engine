import { Section } from '../archive/section.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Classification, DocumentKind, Price } from '../documents/document-kind.ts';
import { BOOKS_CURRENCY, Money, UNKNOWN_PARTY } from '../documents/document-kind.ts';
import { isSameMoney } from '../text/parse-money.ts';
import type { FoundEntry, KnownInvoice } from './plan-entry.ts';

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
  prices.some((price) => price.currency === currency && isSameMoney(price.amount, amount));

const wordsOf = (name: string): string[] =>
  name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');

// Why: a group of companies pays from another one of its name, "Acme Media" for "Acme Publishing", and
// a first word that only one client has tells them apart from the rest.
const SHORTEST_NAME = 4;

function findNamed(invoices: readonly KnownInvoice[], party: string): KnownInvoice | undefined {
  const words = wordsOf(party);
  const [first = ''] = words;
  const same = invoices.find((candidate) => wordsOf(candidate.party).join('') === words.join(''));
  const akin = invoices.filter(({ party: name }) => wordsOf(name)[0] === first);
  const isOnly = new Set(akin.map(({ party: name }) => name)).size === 1;
  return same ?? (first.length >= SHORTEST_NAME && isOnly ? akin[0] : undefined);
}

const pricesOf = ({ amount = 0, currency = BOOKS_CURRENCY, original }: Classification): Price[] => [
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

// Why: a bank may write the payer in capitals or show a payment service instead, so a payment takes the
// party of the invoice with its name, and else of the invoice it pays to the cent.
export function matchPayees(
  entries: readonly FoundEntry[],
  knownInvoices: readonly KnownInvoice[],
): void {
  const invoices = [
    ...knownInvoices,
    ...batchInvoices(entries),
  ];
  for (const { found } of entries) {
    const { kind, party = UNKNOWN_PARTY } = found;
    if (
      found.amount === undefined ||
      !checkCounts(kind, Money.Paid, Section.Income, Section.Expenses)
    ) {
      continue;
    }
    const named = party === UNKNOWN_PARTY ? undefined : findNamed(invoices, party);
    const paid = invoices.find((candidate) => checkIsPaid(candidate, pricesOf(found)));
    if (named) {
      found.party = named.party;
    } else if (paid && (party === UNKNOWN_PARTY || found.section === Section.Income)) {
      found.party = paid.party;
      found.notes = [
        ...found.notes.filter((note) => !/not recognised/.test(note)),
        `payee matched by amount to ${paid.party} invoice`,
      ];
    }
  }
}
