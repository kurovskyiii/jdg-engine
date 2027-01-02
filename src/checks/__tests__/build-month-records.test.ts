import { describe, expect, it } from 'bun:test';

import { FEBRUARY, rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { Section } from '../../archive/section.ts';
import { Status } from '../../archive/status.ts';
import { BARE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import type { Adjustment } from '../../settings/parse-adjustments.ts';
import type { MonthRecord } from '../month-record.ts';
import { judgedMonth } from './month-record.fixtures.ts';

const monthOf = (
  rows: readonly IndexRow[],
  month: string,
  adjustments: readonly Adjustment[] = [],
): MonthRecord =>
  judgedMonth(month, rows, {
    adjustments,
  });

const OFFSET: Adjustment = {
  amount: 400,
  isShare: false,
  month: '2026-01',
  party: 'ZUS',
  type: 'Overpayment offset',
};

const replaced = (test: (row: IndexRow) => boolean, fields: Partial<IndexRow>): IndexRow[] =>
  FEBRUARY.map((row) =>
    test(row)
      ? {
          ...row,
          ...fields,
        }
      : row,
  );

const checkIsZusPayment = ({ party, docType }: IndexRow): boolean =>
  party === 'ZUS' && docType === 'Payment';

describe('buildMonthRecords', () => {
  it('finds a complete month OK', () => {
    const record = monthOf(FEBRUARY, '2026-02');

    expect(record.statuses.status).toBe(Status.Ok);
    expect(record.issues).toEqual([]);
    expect(record.ledgers[Section.Income].differencePct).toBe(0);
  });

  it('reports every missing document of an empty month', () => {
    const record = monthOf([], '2026-03');

    expect(record.issues).toEqual([
      'no DRA for 2026-02',
    ]);
    expect(record.statuses).toMatchObject({
      zus: Status.Bad,
      invoice: Status.NotApplicable,
      pit: Status.NotApplicable,
      received: Status.NotApplicable,
      upp: Status.NotApplicable,
    });
  });

  it('waits for no invoice before the first one, nor when nobody asked it to', () => {
    expect(monthOf(FEBRUARY, '2026-01').statuses.invoice).toBe(Status.NotApplicable);
    const record = judgedMonth('2026-03', [], {
      awaited: BARE_SETTINGS.awaited,
    });
    expect(record.statuses.invoice).toBe(Status.NotApplicable);
    expect(record.statuses.papers).toBe(Status.NotApplicable);
  });

  it('reports an unpaid invoice and a declaration without its confirmation', () => {
    const rows = FEBRUARY.filter(
      ({ docType, fileName }) => docType !== 'Payment' || fileName.includes('UPP'),
    ).filter(({ fileName }) => !fileName.includes('UPP'));

    expect(monthOf(rows, '2026-02').issues).toEqual([
      'no UPP for DRA 2026-01',
      'no payment for Acme 10000.00 (2026-02-01)',
      'no payment for ZUS 1000.00 for 2026-01',
    ]);
  });

  it('reports a ZUS payment that does not match the DRA', () => {
    expect(
      monthOf(
        replaced(checkIsZusPayment, {
          amount: -600,
        }),
        '2026-02',
      ).issues,
    ).toEqual([
      'ZUS 1000.00 for 2026-01: 400.00 is missing, if it has a reason, write it in Adjustments',
    ]);
  });

  it('takes an offset from Adjustments as part of the ZUS payment', () => {
    const record = monthOf(
      replaced(checkIsZusPayment, {
        amount: -600,
      }),
      '2026-02',
      [
        OFFSET,
      ],
    );

    expect(record.statuses.zus).toBe(Status.Ok);
    expect(record.issues).toEqual([
      'ZUS: Overpayment offset 400.00 (Adjustments)',
    ]);
    expect(record.statuses.offset).toBe(Status.Info);
  });

  it('names what Adjustments explain in the difference of a client, a sum or a share', () => {
    const short = replaced(({ docType, party }) => docType === 'Payment' && party === 'Acme', {
      amount: 9980,
    });
    const explainedBy = (fields: Partial<Adjustment>): MonthRecord =>
      monthOf(short, '2026-02', [
        {
          ...OFFSET,
          month: '2026-02',
          party: 'Acme',
          type: 'Bank fee',
          ...fields,
        },
      ]);

    const fee = explainedBy({
      amount: 20,
    });
    expect(fee.statuses.diff).toBe(Status.Ok);
    expect(fee.issues).toEqual([
      'Acme: Bank fee 20.00 (Adjustments)',
    ]);
    expect(
      explainedBy({
        amount: 0.002,
        isShare: true,
      }).issues,
    ).toEqual([
      'Acme: Bank fee 0.2% (Adjustments)',
    ]);
  });

  it('reports a PIT payment missing or off the PIT-5', () => {
    const unpaid = FEBRUARY.filter(({ docType }) => docType !== 'PIT-Payment');

    expect(monthOf(unpaid, '2026-02').issues).toEqual([
      'no payment for US 1000.00 for 2026-01',
    ]);
    expect(
      monthOf(
        replaced(({ docType }) => docType === 'PIT-Payment', {
          amount: -900,
        }),
        '2026-02',
      ).issues,
    ).toEqual([
      'US 1000.00 for 2026-01: 100.00 is missing, if it has a reason, write it in Adjustments',
    ]);
  });

  it('checks the health base against the income of the month before', () => {
    const dra = rowOf({
      data: {
        health: 900,
        healthBase: 10_000,
        total: 1000,
      },
      docType: 'DRA',
      fileName: 'x.xml',
      period: '2026-02',
    });
    const pit5 = (period: string, inc: number): IndexRow =>
      rowOf({
        data: {
          cost: 0,
          inc,
          rev: inc,
          soc: 0,
        },
        docType: 'PIT-5',
        period,
      });

    expect(
      monthOf(
        [
          dra,
          pit5('2026-01', 10_000),
        ],
        '2026-03',
      ).statuses.health,
    ).toBe(Status.Ok);
    expect(
      monthOf(
        [
          dra,
          {
            ...dra,
            data: {
              health: 720,
              healthBase: 8000,
              total: 820,
            },
            period: '2026-03',
          },
          pit5('2026-01', 9000),
        ],
        '2026-03',
      ).issues,
    ).toContain('health base in DRA 10000.00 ≠ income of 2026-01 9000.00');
    expect(
      monthOf(
        [
          dra,
        ],
        '2026-03',
      ).statuses.health,
    ).toBe(Status.NotApplicable);
  });

  it.each([
    {
      others: [],
      status: Status.Ok,
      title: 'takes a base above the income for the minimum of its year',
    },
    {
      others: [
        [
          '2030-03',
          4806,
        ],
        [
          '2030-05',
          9000,
        ],
      ],
      status: Status.Ok,
      title: 'takes it for the minimum beside months with the same base or a higher one',
    },
    {
      others: [
        [
          '2030-03',
          4000,
        ],
      ],
      status: Status.Warn,
      title: 'doubts it once a month of the same year was declared on less',
    },
    {
      others: [
        [
          '2030-01',
          4000,
        ],
      ],
      status: Status.Ok,
      title: 'knows that January still has the minimum of the year before',
    },
  ] as const)('$title', ({ others, status }) => {
    const declared = (period: string, healthBase: number): IndexRow =>
      rowOf({
        data: {
          health: 1,
          healthBase,
          total: 1,
        },
        docType: 'DRA',
        fileName: 'x.xml',
        period,
      });
    const pit5 = (period: string, inc: number): IndexRow =>
      rowOf({
        data: {
          cost: 0,
          inc,
          rev: inc,
          soc: 0,
        },
        docType: 'PIT-5',
        period,
      });
    const rows = [
      declared('2030-04', 4806),
      ...others.map(([period, base]) => declared(period, base)),
      pit5('2030-02', 5000),
      pit5('2030-03', 6000),
    ];

    expect(monthOf(rows, '2030-05').statuses.health).toBe(status);
  });

  it('prefers the declaration XML to its copy in the UPP zip, and the last PIT-5 of a period', () => {
    const rows = [
      rowOf({
        data: {
          health: 1,
          healthBase: 1,
          total: 1,
        },
        docType: 'DRA',
        fileName: 'x.xml',
        period: '2026-02',
      }),
      rowOf({
        data: {
          health: 2,
          healthBase: 2,
          total: 2,
        },
        docType: 'DRA',
        fileName: 'x_UPP.zip',
        period: '2026-02',
      }),
      rowOf({
        data: {
          cost: 0,
          inc: 1,
          rev: 1,
          soc: 0,
        },
        docType: 'PIT-5',
        period: '2026-01',
      }),
      rowOf({
        docType: 'PIT-5',
        period: '2026-01',
      }),
    ];

    const record = monthOf(rows, '2026-03');

    expect(record.ledgers[Section.Zus].owed).toBe(1);
    expect(record.statuses.health).toBe(Status.NotApplicable);
  });

  it('shows a missing act of an invoiced month without failing the month', () => {
    const record = monthOf(
      [
        ...FEBRUARY.filter(({ docType }) => docType !== 'Act-04'),
        rowOf({
          date: '2026-01-31',
          docType: 'Act-03',
          party: 'Acme',
        }),
      ],
      '2026-02',
    );

    expect(record.statuses.papers).toBe(Status.Warn);
    expect(record.statuses.status).toBe(Status.Ok);
    expect(record.issues).toEqual([]);
  });

  it('counts what is missing before its due date as still to come', () => {
    const record = judgedMonth('2026-03', [], {
      today: '2026-03-20',
    });

    expect(record.issues).toEqual([]);
    expect(record.statuses).toMatchObject({
      dra: Status.Pending,
      invoice: Status.Pending,
      status: Status.Pending,
      zus: Status.Pending,
    });
  });

  it('gives a month until the 20th of the next one for its act', () => {
    const rows = FEBRUARY.filter(({ docType }) => docType !== 'Act-04').concat(
      rowOf({
        date: '2026-01-31',
        docType: 'Act-03',
        party: 'Acme',
      }),
    );
    const papersOn = (today: string): Status =>
      judgedMonth('2026-02', rows, {
        today,
      }).statuses.papers;

    expect(papersOn('2026-03-20')).toBe(Status.Pending);
    expect(papersOn('2026-03-21')).toBe(Status.Warn);
  });

  it('links each document to its file, a declaration to its PDF first', () => {
    const rows = [
      ...FEBRUARY,
      rowOf({
        docType: 'DRA',
        fileId: 'dra-pdf',
        fileName: 'x_DRA_for-2026-01.pdf',
        period: '2026-01',
      }),
    ];

    const { links } = monthOf(rows, '2026-02');

    expect(links.papers).toBe('https://drive.google.com/file/d/act-file/view');
    expect(links.dra).toBe('https://drive.google.com/file/d/dra-pdf/view');
    expect(monthOf([], '2026-03').links).toEqual({});
  });

  it('fails a month with an expense that lacks a document', () => {
    const expense = rowOf({
      amount: -50,
      date: '2026-02-05',
      docType: 'Payment',
      folder: 'Periods/2026/02/Expenses',
      party: 'Shop',
    });

    const record = monthOf(
      [
        ...FEBRUARY,
        expense,
      ],
      '2026-02',
    );

    expect(record.statuses.expenses).toBe(Status.Bad);
    expect(record.statuses.status).toBe(Status.Bad);
    expect(record.issues).toEqual([
      'no invoice for the payment Shop 50.00 (2026-02-05)',
    ]);
    expect(monthOf(FEBRUARY, '2026-02').statuses.expenses).toBe(Status.NotApplicable);
  });

  it('finds an expense with both documents OK', () => {
    const fields = {
      date: '2026-02-05',
      folder: 'Periods/2026/02/Expenses',
      party: 'Shop',
    };

    const record = monthOf(
      [
        ...FEBRUARY,
        rowOf({
          ...fields,
          amount: -50,
          docType: 'Payment',
        }),
        rowOf({
          ...fields,
          amount: 50,
          docType: 'Invoice',
        }),
      ],
      '2026-02',
    );

    expect(record.ledgers[Section.Expenses].paid).toBe(50);
    expect(record.statuses.expenses).toBe(Status.Ok);
    expect(record.statuses.status).toBe(Status.Ok);
  });
});
