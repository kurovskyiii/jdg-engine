import { describe, expect, it } from 'bun:test';

import type { IndexRow } from '../../archive/index-row.ts';
import { Section } from '../../archive/section.ts';
import { Status } from '../../archive/status.ts';
import type { Adjustment } from '../../settings/parse-adjustments.ts';
import type { KeptBack, Party } from '../../settings/rules.ts';
import { ledgerOf, paper } from './ledger.fixtures.ts';

const invoice = paper('Invoice', Section.Income);
const payment = paper('Payment', Section.Income);

const acme = (...keptBack: readonly KeptBack[]): Party => ({
  keptBack,
  name: 'Acme',
  writtenAs: [],
});
const share = (since: string, amount: number): KeptBack => ({
  amount,
  isShare: true,
  since,
});
const once = (fields: Partial<Adjustment> = {}): Adjustment => ({
  amount: 20,
  isShare: false,
  month: '2026-01',
  party: 'Acme',
  type: 'Bank fee',
  ...fields,
});

const month = (number: string, paid: number, owed = 1000): IndexRow[] => [
  invoice({
    amount: owed,
    date: `2026-${number}-01`,
  }),
  payment({
    amount: paid,
    date: `2026-${number}-15`,
  }),
];

describe('what a party keeps back as agreed', () => {
  it('is no difference from the month it was agreed, and a later term replaces it', () => {
    const ledger = ledgerOf(
      [
        ...month('01', 890),
        ...month('02', 890),
        ...month('03', 890),
        ...month('04', 950),
      ],
      {
        parties: [
          acme(share('2026-04', 0.05), share('2026-02', 0.11)),
        ],
      },
    );
    const statusOf = (number: string): Status =>
      ledger.month(Section.Income, `2026-${number}`).status;

    expect(statusOf('01')).toBe(Status.Bad);
    expect(statusOf('02')).toBe(Status.Ok);
    expect(statusOf('03')).toBe(Status.Ok);
    expect(statusOf('04')).toBe(Status.Ok);
    expect(ledger.month(Section.Income, '2026-02').differencePct).toBeCloseTo(-11);
    expect(ledger.month(Section.Income, '2026-02').explained).toBe(0);
  });

  it('may be rounded when it is a share, and is exact when it is a sum', () => {
    const judged = (terms: KeptBack, paid: number): Status =>
      ledgerOf(month('01', paid, 1005), {
        parties: [
          acme(terms),
        ],
      }).month(Section.Income, '2026-01').status;
    const sum: KeptBack = {
      amount: 110,
      isShare: false,
      since: '2026-01',
    };

    expect(judged(share('2026-01', 0.11), 895)).toBe(Status.Ok);
    expect(judged(share('2026-01', 0.11), 893)).toBe(Status.Bad);
    expect(judged(sum, 895)).toBe(Status.Ok);
    expect(judged(sum, 894.5)).toBe(Status.Bad);
  });

  it('tells which of two invoices was paid, and two paid at once', () => {
    const two = [
      invoice({
        amount: 1000,
        date: '2026-01-01',
      }),
      invoice({
        amount: 2000,
        date: '2026-01-02',
      }),
    ];
    const terms = {
      parties: [
        acme(share('2026-01', 0.11)),
      ],
    };
    const paid = (amount: number): IndexRow =>
      payment({
        amount,
        date: '2026-01-15',
      });

    expect(
      ledgerOf(
        [
          ...two,
          paid(1780),
        ],
        terms,
      ).month(Section.Income, '2026-01').issues,
    ).toEqual([
      'no payment for Acme 1000.00 (2026-01-01)',
    ]);
    expect(
      ledgerOf(
        [
          ...two,
          paid(2670),
        ],
        terms,
      ).month(Section.Income, '2026-01').status,
    ).toBe(Status.Ok);
  });
});

describe('what happened once', () => {
  it('explains what is missing beside what is always kept back', () => {
    const ledger = ledgerOf(month('01', 870), {
      adjustments: [
        once(),
      ],
      parties: [
        acme(share('2026-01', 0.11)),
      ],
    });

    expect(ledger.month(Section.Income, '2026-01')).toMatchObject({
      explained: 20,
      issues: [],
      status: Status.Ok,
    });
    expect(ledger.idle).toEqual([]);
  });

  it('works the same for a shop, ZUS and the tax office', () => {
    const shop = [
      paper(
        'Invoice',
        Section.Expenses,
      )({
        amount: 100,
        date: '2026-01-10',
      }),
      paper(
        'Payment',
        Section.Expenses,
        -1,
      )({
        amount: 80,
        date: '2026-01-11',
      }),
    ];
    const office = (
      party: string,
      [asked, paid]: readonly [
        string,
        string,
      ],
      section: Section,
    ) => {
      const fields = {
        date: '2026-02-10',
        party,
        period: '2026-01',
      };
      return [
        paper(
          asked,
          section,
        )({
          ...fields,
          amount: 100,
        }),
        paper(
          paid,
          section,
          -1,
        )({
          ...fields,
          amount: 80,
        }),
      ];
    };
    const ledger = ledgerOf(
      [
        ...shop,
        ...office(
          'ZUS',
          [
            'DRA',
            'Payment',
          ],
          Section.Zus,
        ),
        ...office(
          'US',
          [
            'PIT-5',
            'PIT-Payment',
          ],
          Section.Pit,
        ),
      ],
      {
        adjustments: [
          'Acme',
          'ZUS',
          'US',
        ].map((party) =>
          once({
            party,
          }),
        ),
      },
    );

    expect(ledger.month(Section.Expenses, '2026-01').status).toBe(Status.Ok);
    expect(ledger.month(Section.Zus, '2026-02').status).toBe(Status.Ok);
    expect(ledger.month(Section.Pit, '2026-02').status).toBe(Status.Ok);
  });

  it('belongs to the one debt it fits, and a share to each of the month', () => {
    const rows = [
      ...month('01', 1000),
      invoice({
        amount: 500,
        date: '2026-01-03',
      }),
      payment({
        amount: 480,
        date: '2026-01-20',
      }),
    ];
    const explainedBy = (adjustments: readonly Adjustment[]): number[] =>
      ledgerOf(rows, {
        adjustments,
      })
        .month(Section.Income, '2026-01')
        .debts.map(({ explained }) => explained);

    expect(
      explainedBy([
        once(),
      ]),
    ).toEqual([
      0,
      20,
    ]);
    expect(
      explainedBy([
        once({
          amount: 15,
        }),
      ]),
    ).toEqual([
      0,
      15,
    ]);
    expect(
      explainedBy([
        once({
          amount: 0.1,
          isShare: true,
        }),
      ]),
    ).toEqual([
      100,
      50,
    ]);
  });

  it('may settle a whole debt without a payment, and waits for its debt when there is none', () => {
    const [owed] = month('01', 0);
    const rows = owed
      ? [
          owed,
        ]
      : [];
    const other = once({
      month: '2026-07',
    });
    const ledger = ledgerOf(rows, {
      adjustments: [
        once({
          amount: 1000,
        }),
        other,
      ],
    });

    expect(ledger.month(Section.Income, '2026-01').status).toBe(Status.Ok);
    expect(ledger.idle).toEqual([
      other,
    ]);
  });
});
