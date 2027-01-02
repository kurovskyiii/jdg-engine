import { describe, expect, it } from 'bun:test';

import { FEBRUARY, rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { Adjustment, IndexRow } from '../../archive/index-row.ts';
import { SAMPLE_CATALOG } from '../../catalog/__tests__/sample-catalog.fixtures.ts';
import { buildCatalog } from '../../catalog/build-catalog.ts';
import { BARE_SETTINGS, SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { buildMonthRecords } from '../build-month-records.ts';
import type { MonthRecord } from '../month-record.ts';
import { Status } from '../status.ts';

// Why: long after every due date, so a missing document counts as missing.
const LONG_AFTER = '2099-01-01';

const BARE_CATALOG = buildCatalog(BARE_SETTINGS);

const monthOf = (
  rows: readonly IndexRow[],
  month: string,
  adjustments: readonly Adjustment[] = [],
): MonthRecord => {
  const [record] = buildMonthRecords({
    catalog: SAMPLE_CATALOG,
    adjustments,
    months: [
      month,
    ],
    rows,
    settings: SAMPLE_SETTINGS,
    today: LONG_AFTER,
  });
  if (!record) {
    throw new Error('no record');
  }
  return record;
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
    expect(record.income.diffPct).toBe(0);
  });

  it('reports every missing document of an empty month', () => {
    const record = monthOf([], '2026-03');

    expect(record.issues).toEqual([
      'no DRA for 2026-02',
      'no ZUS payment for 2026-02',
    ]);
    expect(record.statuses).toMatchObject({
      invoice: Status.NotApplicable,
      pit: Status.NotApplicable,
      received: Status.NotApplicable,
      upp: Status.NotApplicable,
    });
  });

  it('waits for no invoice before the first one, nor when nobody asked it to', () => {
    expect(monthOf(FEBRUARY, '2026-01').statuses.invoice).toBe(Status.NotApplicable);
    const [record] = buildMonthRecords({
      catalog: BARE_CATALOG,
      adjustments: [],
      months: [
        '2026-03',
      ],
      rows: [],
      settings: BARE_SETTINGS,
      today: LONG_AFTER,
    });
    expect(record?.statuses.invoice).toBe(Status.NotApplicable);
    expect(record?.statuses.papers).toBe(Status.NotApplicable);
  });

  it('reports an unpaid invoice and a declaration without its confirmation', () => {
    const rows = FEBRUARY.filter(
      ({ docType, fileName }) => docType !== 'Payment' || fileName.includes('UPP'),
    ).filter(({ fileName }) => !fileName.includes('UPP'));

    expect(monthOf(rows, '2026-02').issues).toEqual([
      'no payment for the invoice Acme 10000.00 (2026-02-01)',
      'no UPP for DRA 2026-01',
      'no ZUS payment for 2026-01',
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
      'ZUS paid 600.00 vs DRA 1000.00',
    ]);
  });

  it('takes an offset from Adjustments as part of the ZUS payment', () => {
    const record = monthOf(
      replaced(checkIsZusPayment, {
        amount: -600,
      }),
      '2026-02',
      [
        {
          amount: 400,
          isShare: false,
          isStanding: false,
          month: '2026-01',
          party: 'ZUS',
        },
      ],
    );

    expect(record.statuses.zus).toBe(Status.Ok);
    expect(record.issues).toEqual([
      'ZUS offset 400.00 (Adjustments)',
    ]);
    expect(record.statuses.offset).toBe(Status.Info);
  });

  it('explains a bank fee from Adjustments in the difference of a client payment', () => {
    const short = replaced(({ docType, party }) => docType === 'Payment' && party === 'Acme', {
      amount: 9980,
    });
    const record = monthOf(short, '2026-02', [
      {
        amount: 20,
        isShare: false,
        isStanding: false,
        month: '2026-02',
        party: 'Acme',
      },
    ]);

    expect(record.income.fee).toBe(20);
    expect(record.statuses.diff).toBe(Status.Ok);
    expect(record.issues).toEqual([
      'bank fee 20.00 (Adjustments)',
    ]);
  });

  it('flags a client payment off the usual difference', () => {
    const record = monthOf(
      replaced(({ docType, party }) => docType === 'Payment' && party === 'Acme', {
        amount: 8000,
      }),
      '2026-02',
    );

    expect(record.statuses.diff).toBe(Status.Warn);
    expect(record.issues).toEqual([
      'received 20.0% less than expected for the invoice Acme 10000.00 (2026-02-01), explain it in Adjustments',
    ]);
  });

  it('reports a PIT payment missing or off the PIT-5', () => {
    const unpaid = FEBRUARY.filter(({ docType }) => docType !== 'PIT-Payment');

    expect(monthOf(unpaid, '2026-02').issues).toEqual([
      'no PIT payment for 2026-01',
    ]);
    expect(
      monthOf(
        replaced(({ docType }) => docType === 'PIT-Payment', {
          amount: -900,
        }),
        '2026-02',
      ).issues,
    ).toEqual([
      'PIT paid 900 vs PIT-5 1000',
    ]);
  });

  it('needs no ZUS payment for a month of contribution holiday', () => {
    const rows = [
      ...FEBRUARY.filter((row) => !checkIsZusPayment(row)),
      rowOf({
        docType: 'RWS-Decision',
        period: '2026-01',
      }),
    ];

    expect(monthOf(rows, '2026-02').statuses.zus).toBe(Status.NotApplicable);
  });

  it('sums the DRA files when the declaration figures are unknown', () => {
    const rows = replaced(({ docType }) => docType === 'DRA', {
      data: undefined,
    });

    expect(monthOf(rows, '2026-02').dra).toBe(1000);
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

  it('accepts the minimum health contribution on an income below it', () => {
    const dra = rowOf({
      data: {
        health: 432.54,
        healthBase: 4806,
        total: 432.54,
      },
      docType: 'DRA',
      fileName: 'x.xml',
      period: '2026-04',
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
          pit5('2026-02', 5000),
          pit5('2026-03', 6000),
        ],
        '2026-05',
      ).statuses.health,
    ).toBe(Status.Ok);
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

    expect(record.dra).toBe(1);
    expect(record.health.status).toBe(Status.NotApplicable);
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

    expect(record.statuses.papers).toBe(Status.Bad);
    expect(record.statuses.status).toBe(Status.Ok);
    expect(record.issues).toEqual([]);
  });

  it('counts what is missing before its due date as still to come', () => {
    const [record] = buildMonthRecords({
      catalog: SAMPLE_CATALOG,
      adjustments: [],
      months: [
        '2026-03',
      ],
      rows: [],
      settings: SAMPLE_SETTINGS,
      today: '2026-03-19',
    });

    expect(record?.issues).toEqual([]);
    expect(record?.statuses).toMatchObject({
      dra: Status.Pending,
      invoice: Status.Pending,
      status: Status.Pending,
      zus: Status.Pending,
    });
  });

  it('gives a month until the 20th of the next one for its act, but none for a wrong payment', () => {
    const rows = replaced(checkIsZusPayment, {
      amount: -600,
    }).filter(({ docType }) => docType !== 'Act-04');
    const [record] = buildMonthRecords({
      catalog: SAMPLE_CATALOG,
      adjustments: [],
      months: [
        '2026-02',
      ],
      rows,
      settings: SAMPLE_SETTINGS,
      today: '2026-02-10',
    });

    expect(record?.statuses.papers).toBe(Status.Pending);
    expect(record?.statuses.zus).toBe(Status.Bad);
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
      'no invoice for the expense Shop 50.00 (2026-02-05)',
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

    expect(record.expenses.total).toBe(50);
    expect(record.statuses.expenses).toBe(Status.Ok);
    expect(record.statuses.status).toBe(Status.Ok);
  });

  it('waits for a payment until the date on the invoice, and warns of money without an invoice', () => {
    const fields = {
      date: '2026-02-20',
      docType: 'Invoice',
      folder: 'Periods/2026/02/Income',
      party: 'Blue-Door',
    };
    const judged = (today: string, row: IndexRow): MonthRecord | undefined =>
      buildMonthRecords({
        adjustments: [],
        catalog: SAMPLE_CATALOG,
        months: [
          '2026-02',
        ],
        rows: [
          ...FEBRUARY,
          row,
        ],
        settings: SAMPLE_SETTINGS,
        today,
      })[0];
    const unpaid = rowOf({
      ...fields,
      amount: 300,
      due: '2026-04-20',
    });
    const stray = rowOf({
      ...fields,
      amount: 300,
      docType: 'Payment',
    });

    expect(judged('2026-04-25', unpaid)?.statuses.received).toBe(Status.Pending);
    expect(judged('2026-04-26', unpaid)?.statuses.received).toBe(Status.Bad);
    expect(judged('2026-04-26', stray)?.statuses.received).toBe(Status.Warn);
    expect(judged('2026-04-26', stray)?.issues).toEqual([
      'no invoice for the payment Blue-Door 300.00 (2026-02-20)',
    ]);
  });
});
