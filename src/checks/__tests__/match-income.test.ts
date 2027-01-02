import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { Adjustment, IndexRow } from '../../archive/index-row.ts';
import { buildCatalog } from '../../catalog/build-catalog.ts';
import { BARE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { matchIncome } from '../match-income.ts';

const catalog = buildCatalog(BARE_SETTINGS);

const incomeRow =
  (docType: string) =>
  (party: string, date: string, amount: number): IndexRow =>
    rowOf({
      amount,
      date,
      docType,
      fileName: `${date}_${party}_${docType}_${amount}.pdf`,
      folder: `Periods/${date.slice(0, 7).replace('-', '/')}/Income`,
      party,
    });
const invoice = incomeRow('Invoice');
const inCurrency = (row: IndexRow, currency: string): IndexRow => ({
  ...row,
  currency,
});
const payment = incomeRow('Payment');

const incomeOf = (...rows: readonly IndexRow[]) =>
  matchIncome({
    adjustments: [],
    catalog,
    rows,
  });

describe('the income of any number of clients', () => {
  it('finds the payment of every invoice, in whatever month it came', () => {
    const income = incomeOf(
      invoice('Acme', '2026-01-10', 1000),
      invoice('Blue-Door', '2026-01-20', 500),
      invoice('Blue-Door', '2026-02-20', 700),
      payment('Blue-Door', '2026-02-03', 500),
      payment('Acme', '2026-02-05', 1000),
    );

    expect(income('2026-01')).toMatchObject({
      cash: 0,
      diffPct: 0,
      invoiced: 1500,
      received: 1500,
      unpaid: [],
      unusual: [],
    });
    expect(income('2026-02')).toMatchObject({
      cash: 1500,
      invoiced: 700,
      received: 0,
      unpaid: [
        {
          party: 'Blue-Door',
        },
      ],
    });
  });

  it('finds several invoices paid at once and one paid in parts', () => {
    const together = incomeOf(
      invoice('Acme', '2026-01-10', 1000),
      invoice('Acme', '2026-01-20', 500),
      payment('Acme', '2026-01-30', 1500),
    )('2026-01');
    const inParts = incomeOf(
      invoice('Acme', '2026-01-10', 1000),
      payment('Acme', '2026-01-15', 400),
      payment('Acme', '2026-01-25', 600),
    )('2026-01');

    for (const income of [
      together,
      inParts,
    ]) {
      expect(income.unpaid).toEqual([]);
      expect(income.unusual).toEqual([]);
      expect(income.received).toBe(income.invoiced);
    }
  });

  it('reports a difference however often it comes, until it is written down', () => {
    const rows = [
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
    ].flatMap((month) => [
      invoice('Acme', `${month}-01`, 1000),
      payment('Acme', `${month}-15`, month === '2026-04' ? 950 : 890),
    ]);
    const standing = (month: string, amount: number): Adjustment => ({
      amount,
      isShare: true,
      isStanding: true,
      month,
      party: 'Acme',
    });
    const explained = matchIncome({
      adjustments: [
        standing('2026-02', 0.11),
        standing('2026-04', 0.05),
      ],
      catalog,
      rows,
    });

    expect(incomeOf(...rows)('2026-03').unusual).toEqual([
      'received 11.0% less than expected for the invoice Acme 1000.00 (2026-03-01), explain it in Adjustments',
    ]);
    expect(explained('2026-01').unusual).toHaveLength(1);
    expect(explained('2026-02').unusual).toEqual([]);
    expect(explained('2026-02').diffPct).toBeCloseTo(-11);
    expect(explained('2026-02').fee).toBe(0);
    expect(explained('2026-04').unusual).toEqual([]);
  });

  it('reports money above the invoice and money without one', () => {
    const income = incomeOf(
      invoice('Acme', '2026-01-10', 1000),
      payment('Acme', '2026-01-15', 1100),
      payment('Blue-Door', '2026-01-16', 50),
    )('2026-01');

    expect(income.unusual).toEqual([
      'received 10.0% more than expected for the invoice Acme 1000.00 (2026-01-10), explain it in Adjustments',
    ]);
    expect(income.strays).toEqual([
      'no invoice for the payment Blue-Door 50.00 (2026-01-16)',
    ]);
    expect(income.received).toBe(1150);
  });

  it('counts an invoice in another currency as what was paid for it', () => {
    const income = incomeOf(
      inCurrency(invoice('Acme', '2026-01-10', 1000), 'EUR'),
      inCurrency(invoice('Blue-Door', '2026-01-11', 300), 'USD'),
      payment('Acme', '2026-01-15', 4250),
    )('2026-01');

    expect(income.invoiced).toBe(4250);
    expect(income.diffPct).toBeUndefined();
    expect(income.unusual).toEqual([]);
    expect(income.unpaid).toHaveLength(1);
  });

  it('leaves the month whose confirmation is missing unpaid, once the habit is known', () => {
    const paid = (month: string) => [
      invoice('Acme', `${month}-01`, 1000),
      payment('Acme', `${month}-15`, 1000),
    ];
    const income = incomeOf(
      ...paid('2026-01'),
      ...paid('2026-02'),
      ...paid('2026-03'),
      invoice('Acme', '2026-04-01', 1000),
      ...paid('2026-05'),
    );

    expect(income('2026-04').unpaid).toHaveLength(1);
    expect(income('2026-05').unpaid).toEqual([]);
  });

  it('follows a client who always pays a month and a half late', () => {
    const income = incomeOf(
      ...[
        '2026-01',
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
      ].map((month) => invoice('Acme', `${month}-01`, 1000)),
      ...[
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
      ].map((month) => payment('Acme', `${month}-15`, 1000)),
    );

    expect(income('2026-01').unpaid).toEqual([]);
    expect(income('2026-04').unpaid).toEqual([]);
    expect(income('2026-05').unpaid).toHaveLength(1);
  });

  it('takes no money for an invoice without an amount as a difference', () => {
    const income = incomeOf(
      {
        ...invoice('Acme', '2026-01-10', 0),
        amount: undefined,
      },
      payment('Acme', '2026-01-15', 400),
    )('2026-01');

    expect(income.unusual).toEqual([]);
    expect(income.diffPct).toBeUndefined();
  });
});
