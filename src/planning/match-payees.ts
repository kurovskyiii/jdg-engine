import type { FoundEntry, KnownInvoice } from './plan-entry.ts';

const CENT = 0.01;
const INVOICE = /Invoice|Proforma/;

const batchInvoices = (entries: readonly FoundEntry[]): KnownInvoice[] =>
  entries.flatMap(({ found: { docType, amount, party, date } }) =>
    docType !== undefined &&
    INVOICE.test(docType) &&
    amount &&
    party !== undefined &&
    party !== 'Unknown'
      ? [
          {
            amount,
            date: date ?? '',
            party,
          },
        ]
      : [],
  );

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
    const { amount } = found;
    if (found.party !== 'Unknown' || found.docType !== 'Payment' || amount === undefined) {
      continue;
    }
    const invoice = invoices.find(
      (candidate) => Math.abs(Math.abs(amount) - candidate.amount) < CENT,
    );
    if (invoice) {
      found.party = invoice.party;
      found.notes = [
        ...found.notes.filter((note) => !/not recognised/.test(note)),
        `payee matched by amount to ${invoice.party} invoice`,
      ];
    }
  }
}
