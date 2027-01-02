import type { IndexRow } from '../archive/index-row.ts';
import type { Catalog } from '../documents/catalog.ts';
import type { Party } from '../settings/rules.ts';
import { collectDebts, collectQuotes } from './collect-debts.ts';
import type { PaymentReadings } from './collect-payments.ts';
import { collectPayments } from './collect-payments.ts';
import type { Debt } from './debt.ts';
import { isPublic } from './debt.ts';
import type { Settled } from './settle.ts';
import { settle } from './settle.ts';

export interface Attribution {
  readonly party: string;
  readonly period: string;
}

const debtsOf = ({
  settlements,
}: Settled): [
  string,
  Debt,
][] =>
  settlements.flatMap(({ debt, shares }) =>
    shares.map(
      ({
        payment,
      }): [
        string,
        Debt,
      ] => [
        payment.document.fileId,
        debt,
      ],
    ),
  );

// Why: whose a payment is and for which month is told by the debt it settles, in the one settlement
// the Checklist is drawn from, so a file is never named after another debt than it is counted for.
export function attributePayments(
  rows: readonly IndexRow[],
  {
    catalog,
    parties,
    readings,
  }: {
    readonly catalog: Catalog;
    readonly parties: readonly Party[];
    readonly readings?: PaymentReadings;
  },
): ReadonlyMap<string, Attribution> {
  const debts = collectDebts(rows, catalog, parties);
  // Why: an offer is no proof of a cost, but it names who is paid as well as an invoice does.
  const quotes = collectQuotes(rows, catalog);
  const payments = collectPayments(rows, {
    catalog,
    debts: [
      ...debts,
      ...quotes,
    ],
    ...(readings && {
      readings,
    }),
  });
  const settled = settle(debts, payments);
  const found = new Map([
    ...debtsOf(settle(quotes, settled.strays)),
    ...debtsOf(settled),
  ]);
  return new Map(
    payments.map(({ document, ledger, party }) => {
      const debt = found.get(document.fileId);
      return [
        document.fileId,
        {
          party: debt?.party ?? party,
          period: debt && isPublic(ledger) ? debt.period : document.period,
        },
      ];
    }),
  );
}
