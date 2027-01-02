import { describe, expect, it } from 'bun:test';

import type { IndexRow } from '../../archive/index-row.ts';
import { Section } from '../../archive/section.ts';
import { Status } from '../../archive/status.ts';
import type { LedgerMonth } from '../build-ledger.ts';
import { ledgerOf, paper } from './ledger.fixtures.ts';

const income = (rows: readonly IndexRow[], month = '2026-01'): LedgerMonth =>
  ledgerOf(rows).month(Section.Income, month);
const expenses = (rows: readonly IndexRow[], month = '2026-01'): LedgerMonth =>
  ledgerOf(rows).month(Section.Expenses, month);

// Why: a client and a shop are two sides of one trade, so each of them is settled by the same rules.
describe.each([
  {
    sign: 1,
    section: Section.Income,
  },
  {
    sign: -1,
    section: Section.Expenses,
  },
] as const)('the debts of $section', ({ section, sign }) => {
  const invoice = paper('Invoice', section);
  const payment = paper('Payment', section, sign);
  const settled = (...rows: readonly IndexRow[]): LedgerMonth =>
    ledgerOf(rows).month(section, '2026-01');

  it('are settled by a payment in whatever month it came', () => {
    const rows = [
      invoice({
        amount: 500,
        date: '2026-01-20',
      }),
      payment({
        amount: 500,
        date: '2026-02-03',
      }),
    ];

    expect(settled(...rows)).toMatchObject({
      cash: 0,
      issues: [],
      owed: 500,
      paid: 500,
      status: Status.Ok,
    });
    expect(ledgerOf(rows).month(section, '2026-02')).toMatchObject({
      cash: 500,
      owed: 0,
      paid: 0,
      status: Status.NotApplicable,
    });
  });

  it('may be paid several at once, or one in parts', () => {
    const first = invoice({
      amount: 1000,
      date: '2026-01-10',
    });
    const second = invoice({
      amount: 500,
      date: '2026-01-20',
    });
    const pay = (date: string, amount: number): IndexRow =>
      payment({
        amount,
        date,
      });

    for (const rows of [
      [
        first,
        second,
        pay('2026-01-30', 1500),
      ],
      [
        first,
        second,
        pay('2026-01-15', 400),
        pay('2026-01-20', 500),
        pay('2026-01-25', 600),
      ],
      [
        first,
        pay('2026-01-11', 300),
        pay('2026-01-12', 300),
        pay('2026-01-13', 400),
      ],
    ]) {
      const month = settled(...rows);

      expect(month.issues).toEqual([]);
      expect(month.paid).toBe(month.owed);
      expect(month.status).toBe(Status.Ok);
    }
  });

  it('are late only after the term of the invoice and a few days for the bank', () => {
    const rows = [
      invoice({
        amount: 300,
        date: '2026-01-20',
        due: '2026-04-20',
      }),
    ];
    const on = (today: string): LedgerMonth =>
      ledgerOf(rows, {
        today,
      }).month(section, '2026-01');

    expect(on('2026-04-25').status).toBe(Status.Pending);
    expect(on('2026-04-26').status).toBe(Status.Bad);
    expect(on('2026-04-26').issues).toEqual([
      'no payment for Acme 300.00 (2026-01-20)',
    ]);
  });

  it('warn of a part while there is time, and tell what is missing or too much', () => {
    const owed = invoice({
      amount: 1000,
      date: '2026-01-10',
    });
    const paid = (amount: number): IndexRow =>
      payment({
        amount,
        date: '2026-01-15',
      });
    const short = [
      owed,
      paid(900),
    ];

    expect(
      ledgerOf(short, {
        today: '2026-02-20',
      }).month(section, '2026-01').status,
    ).toBe(Status.Warn);
    expect(settled(...short)).toMatchObject({
      issues: [
        'Acme 1000.00 (2026-01-10): 100.00 is missing, if it has a reason, write it in Adjustments',
      ],
      status: Status.Bad,
    });
    expect(settled(owed, paid(1100)).issues).toEqual([
      'Acme 1000.00 (2026-01-10): paid 100.00 too much, if it has a reason, write it in Adjustments',
    ]);
  });

  it('change with a correction of the invoice, and with money given back', () => {
    const correction = paper('Invoice-Correction', section);
    const back = paper(
      'Payment',
      section === Section.Income ? Section.Expenses : Section.Income,
      section === Section.Income ? -1 : 1,
    );
    const owed = invoice({
      amount: 1000,
      date: '2026-01-10',
    });
    const cheaper = correction({
      amount: -200,
      date: '2026-01-12',
    });
    const paid = payment({
      amount: 1000,
      date: '2026-01-11',
    });
    const returned = back({
      amount: 200,
      date: '2026-01-14',
    });

    expect(settled(owed, cheaper, paid, returned)).toMatchObject({
      cash: 800,
      issues: [],
      owed: 800,
      paid: 800,
      status: Status.Ok,
    });
    expect(settled(owed, paid, returned).issues).toEqual([
      'Acme 1000.00 (2026-01-10): 200.00 came back, but its correction is not filed',
    ]);
    expect(
      settled(
        correction({
          amount: -200,
          date: '2026-01-12',
        }),
      ).owed,
    ).toBe(-200);
  });

  it('in another currency are worth what was paid for them', () => {
    const month = settled(
      invoice({
        amount: 1000,
        currency: 'EUR',
        date: '2026-01-10',
      }),
      payment({
        amount: 4250,
        date: '2026-01-15',
      }),
    );

    expect(month).toMatchObject({
      differencePct: undefined,
      owed: 4250,
      status: Status.Ok,
    });
    expect(
      settled(
        invoice({
          amount: 300,
          currency: 'USD',
          date: '2026-01-11',
        }),
      ).status,
    ).toBe(Status.Bad);
  });

  it('without a readable sum are settled by any payment', () => {
    const unread = invoice({
      amount: undefined,
      date: '2026-01-10',
    });

    expect(
      settled(
        unread,
        payment({
          amount: 400,
          date: '2026-01-15',
        }),
      ),
    ).toMatchObject({
      differencePct: undefined,
      owed: 400,
      status: Status.Ok,
    });
    expect(settled(unread).issues).toEqual([
      'no payment for Acme (2026-01-10)',
    ]);
  });

  it('are not paid by the same bill of another year', () => {
    const rows = [
      invoice({
        amount: 100,
        date: '2025-01-02',
      }),
      payment({
        amount: 100,
        date: '2026-01-01',
      }),
    ];

    expect(settled(...rows).issues).toEqual([
      'no invoice for the payment Acme 100.00 (2026-01-01)',
    ]);
    expect(ledgerOf(rows).month(section, '2025-01').issues).toHaveLength(1);
  });
});

describe('the habit of a party', () => {
  const invoice = paper('Invoice', Section.Income);
  const payment = paper('Payment', Section.Income);
  const sale = (date: string): IndexRow =>
    invoice({
      amount: 1000,
      date,
    });
  const received = (date: string): IndexRow =>
    payment({
      amount: 1000,
      date,
    });

  it('tells which month lacks its payment once it is known', () => {
    const rows = [
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-05',
    ].flatMap((month) => [
      sale(`${month}-01`),
      received(`${month}-15`),
    ]);

    expect(
      income(
        [
          ...rows,
          sale('2026-04-01'),
        ],
        '2026-04',
      ).status,
    ).toBe(Status.Bad);
    expect(
      income(
        [
          ...rows,
          sale('2026-04-01'),
        ],
        '2026-05',
      ).status,
    ).toBe(Status.Ok);
  });

  it('may be to pay a month and a half late', () => {
    const rows = [
      ...[
        '2026-01',
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
      ].map((month) => sale(`${month}-01`)),
      ...[
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
      ].map((month) => received(`${month}-15`)),
    ];

    expect(income(rows, '2026-01').status).toBe(Status.Ok);
    expect(income(rows, '2026-04').status).toBe(Status.Ok);
    expect(income(rows, '2026-05').status).toBe(Status.Bad);
  });

  it('is to pay a shop at once, so a bill of every month is paid by its own card payment', () => {
    const bill = paper('Invoice', Section.Expenses);
    const card = paper('Payment', Section.Expenses, -1);
    const rows = [
      bill({
        amount: 20,
        date: '2026-01-05',
      }),
      bill({
        amount: 20,
        date: '2026-02-05',
      }),
      card({
        amount: 20,
        date: '2026-02-06',
      }),
    ];

    expect(expenses(rows).status).toBe(Status.Bad);
    expect(expenses(rows, '2026-02').status).toBe(Status.Ok);
  });
});

describe('a payment without an invoice', () => {
  const sold = paper('Payment', Section.Income);
  const bought = paper('Payment', Section.Expenses, -1);

  it('waits for it until the month closes, then a cost is wrong and a sale worth a look', () => {
    const rows = [
      sold({
        amount: 50,
        date: '2026-01-16',
        party: 'Blue-Door',
      }),
      bought({
        amount: 70,
        date: '2026-01-16',
        party: 'Shop',
      }),
    ];
    const early = ledgerOf(rows, {
      today: '2026-02-20',
    });

    expect(early.month(Section.Income, '2026-01').status).toBe(Status.Pending);
    expect(early.month(Section.Expenses, '2026-01').status).toBe(Status.Pending);
    expect(income(rows)).toMatchObject({
      issues: [
        'no invoice for the payment Blue-Door 50.00 (2026-01-16)',
      ],
      paid: 50,
      status: Status.Warn,
    });
    expect(expenses(rows).status).toBe(Status.Bad);
  });

  it('is fine when it only verifies an account, and settles nothing', () => {
    const rows = [
      bought({
        amount: 0.01,
        date: '2026-01-01',
        fileName: '2026-01-01_Acme_Payment_Verification.pdf',
      }),
      paper(
        'Invoice',
        Section.Expenses,
      )({
        amount: 100,
        date: '2026-01-02',
      }),
    ];

    expect(expenses(rows)).toMatchObject({
      issues: [
        'no payment for Acme 100.00 (2026-01-02)',
      ],
      paid: 0.01,
    });
  });

  it('whose payee is hidden pays the invoice of the same sum, and no other', () => {
    const bill = paper(
      'Invoice',
      Section.Expenses,
    )({
      amount: 100,
      date: '2026-01-02',
    });
    const hidden = (amount: number): IndexRow =>
      bought({
        amount,
        date: '2026-01-03',
        party: 'Unknown',
      });

    expect(
      expenses([
        bill,
        hidden(100),
      ]).status,
    ).toBe(Status.Ok);
    expect(
      expenses([
        bill,
        hidden(99),
      ]).issues,
    ).toHaveLength(2);
  });

  it('is not made up for by an offer', () => {
    const offer = paper('Proforma', Section.Expenses);

    expect(
      expenses([
        offer({
          amount: 100,
          date: '2026-01-02',
        }),
        bought({
          amount: 100,
          date: '2026-01-03',
        }),
      ]).issues,
    ).toEqual([
      'no invoice for the payment Acme 100.00 (2026-01-03)',
    ]);
  });
});
