import { describe, expect, it } from 'bun:test';

import { FEBRUARY, rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { Status } from '../../archive/status.ts';
import { MONTH_CLOSES } from '../../calendar/deadline.ts';
import type { Wait } from '../../settings/rules.ts';
import { Every } from '../../settings/rules.ts';
import type { MonthRecord } from '../month-record.ts';
import { judgedMonth } from './month-record.fixtures.ts';

const ACT: Wait = {
  deadline: MONTH_CLOSES,
  every: Every.Month,
  isOptional: false,
  party: 'Acme',
  type: 'Act',
};
const JANUARY_ACT = rowOf({
  date: '2026-01-31',
  docType: 'Act-03',
  party: 'Acme',
});
const withoutAct = [
  JANUARY_ACT,
  ...FEBRUARY.filter(({ docType }) => !docType.startsWith(ACT.type)),
];

const february = (
  awaited: readonly Wait[],
  today: string,
  rows: readonly IndexRow[],
): MonthRecord =>
  judgedMonth('2026-02', rows, {
    awaited,
    today,
  });

describe('what the owner waits for every month', () => {
  it('warns once it is late', () => {
    const waiting = [
      ACT,
    ];

    expect(february(waiting, '2026-03-20', withoutAct).statuses.status).toBe(Status.Pending);
    const late = february(waiting, '2026-03-21', withoutAct);
    expect(late.statuses.status).toBe(Status.Warn);
    expect(late.issues).toContain('no Act (Acme)');
  });

  it('is shown but touches no month when it is optional', () => {
    const late = february(
      [
        {
          ...ACT,
          isOptional: true,
        },
      ],
      '2026-04-01',
      withoutAct,
    );

    expect(late.statuses).toMatchObject({
      papers: Status.Warn,
      status: Status.Ok,
    });
  });

  it('is not missing in the months before the first one', () => {
    const march = rowOf({
      date: '2026-03-31',
      docType: 'Act-05',
      party: 'Acme',
    });

    expect(
      february(
        [
          ACT,
        ],
        '2026-06-01',
        [
          ...withoutAct.slice(1),
          march,
        ],
      ).statuses.papers,
    ).toBe(Status.NotApplicable);
  });

  it('may be an invoice of a shop, which is missed among the expenses', () => {
    const bill = (date: string): IndexRow =>
      rowOf({
        amount: 50,
        date,
        docType: 'Invoice',
        folder: `Periods/${date.slice(0, 7).replace('-', '/')}/Expenses`,
        party: 'Shop',
      });
    const waiting = [
      {
        ...ACT,
        party: 'Shop',
        type: 'Invoice',
      },
    ];
    const late = february(waiting, '2026-03-21', [
      ...FEBRUARY,
      bill('2026-01-10'),
    ]);

    expect(late.issues).toEqual([
      'no Invoice (Shop)',
    ]);
    expect(late.statuses).toMatchObject({
      expenses: Status.Warn,
      invoice: Status.Ok,
      papers: Status.NotApplicable,
    });
  });
});
