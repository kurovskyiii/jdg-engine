import { describe, expect, it } from 'bun:test';

import type { IndexRow } from '../index-row.ts';
import { matchExpenses } from '../match-expenses.ts';
import { rowOf } from './index-row.fixtures.ts';

interface Purchase {
  readonly amount?: number;
  readonly party?: string;
}

const expense = (docType: string, date: string, { amount, party = 'Shop' }: Purchase): IndexRow =>
  rowOf({
    amount,
    date,
    docType,
    folder: `Periods/${date.slice(0, 7).replace('-', '/')}/Expenses`,
    party,
  });

describe('matchExpenses', () => {
  it('adds up what was paid in a month', () => {
    const expensesOf = matchExpenses([
      expense('Invoice', '2026-02-02', {
        amount: 100,
      }),
      expense('Payment', '2026-02-01', {
        amount: -100,
      }),
      expense('Proforma', '2026-02-01', {
        amount: 100,
      }),
      expense('Invoice', '2026-02-10', {
        amount: 20.5,
        party: 'Other',
      }),
      expense('Payment', '2026-02-11', {
        amount: -20.5,
        party: 'Other',
      }),
      rowOf({
        amount: 500,
        date: '2026-02-05',
        docType: 'Payment',
        folder: 'Periods/2026/02/Income',
      }),
    ]);

    expect(expensesOf('2026-02')).toEqual({
      issues: [],
      total: 120.5,
    });
    expect(expensesOf('2026-03')).toEqual({
      issues: [],
      total: 0,
    });
  });

  it('names a payment without its invoice and an invoice without its payment', () => {
    const expensesOf = matchExpenses([
      expense('Payment', '2026-02-01', {
        amount: -100,
      }),
      expense('Invoice', '2026-03-02', {
        amount: 70,
        party: 'Other',
      }),
      expense('Invoice', '2026-03-03', {
        party: 'Third',
      }),
    ]);

    expect(expensesOf('2026-02')).toEqual({
      issues: [
        'no invoice for the expense Shop 100.00 (2026-02-01)',
      ],
      total: 100,
    });
    expect(expensesOf('2026-03')).toEqual({
      issues: [
        'no payment for the expense Other 70.00 (2026-03-02)',
        'no payment for the expense Third (2026-03-03)',
      ],
      total: 0,
    });
  });

  it('counts an expense in the month of its payment, not of its invoice', () => {
    const expensesOf = matchExpenses([
      expense('Payment', '2026-02-28', {
        amount: -100,
      }),
      expense('Invoice', '2026-03-02', {
        amount: 100,
      }),
    ]);

    expect(expensesOf('2026-02').total).toBe(100);
    expect(expensesOf('2026-03')).toEqual({
      issues: [],
      total: 0,
    });
  });

  it('does not pair the same bill of two different years', () => {
    const expensesOf = matchExpenses([
      expense('Invoice', '2025-02-02', {
        amount: 100,
      }),
      expense('Payment', '2026-02-01', {
        amount: -100,
      }),
    ]);

    expect(expensesOf('2026-02').issues).toHaveLength(1);
    expect(expensesOf('2025-02').issues).toHaveLength(1);
  });

  it('gives an invoice without a readable total to the nearest payment', () => {
    const expensesOf = matchExpenses([
      expense('Payment', '2026-02-14', {
        amount: -90,
      }),
      expense('Payment', '2026-02-20', {
        amount: -70,
      }),
      expense('Invoice', '2026-02-16', {}),
      expense('Invoice', '2026-02-23', {}),
    ]);

    expect(expensesOf('2026-02')).toEqual({
      issues: [],
      total: 160,
    });
  });

  it('expects no invoice for a transfer that verifies an account', () => {
    const expensesOf = matchExpenses([
      {
        ...expense('Payment', '2026-02-01', {
          amount: -0.01,
        }),
        fileName: '2026-02-01_Shop_Payment_Verification.pdf',
      },
    ]);

    expect(expensesOf('2026-02')).toEqual({
      issues: [],
      total: 0.01,
    });
  });
});
