import { describe, expect, it } from 'bun:test';

import { FEBRUARY, rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { SAMPLE_CATALOG } from '../../catalog/__tests__/sample-catalog.fixtures.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import type { MonthlyWait } from '../../settings/rules.ts';
import { paperTypes } from '../awaited-documents.ts';
import { buildMonthRecords } from '../build-month-records.ts';
import { Status } from '../status.ts';

const ACT: MonthlyWait = {
  day: undefined,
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

const february = (awaited: readonly MonthlyWait[], today: string, rows: readonly IndexRow[]) =>
  buildMonthRecords({
    adjustments: [],
    catalog: SAMPLE_CATALOG,
    months: [
      '2026-02',
    ],
    rows,
    settings: {
      ...SAMPLE_SETTINGS,
      awaited,
    },
    today,
  })[0];

describe('what the owner waits for every month', () => {
  it('warns once it is late', () => {
    const waiting = [
      ACT,
    ];

    expect(february(waiting, '2026-03-20', withoutAct)?.statuses.status).toBe(Status.Pending);
    const late = february(waiting, '2026-03-21', withoutAct);
    expect(late?.statuses.status).toBe(Status.Warn);
    expect(late?.issues).toContain('no Act (Acme)');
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

    expect(late?.statuses).toMatchObject({
      papers: Status.Bad,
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
      )?.statuses.papers,
    ).toBe(Status.NotApplicable);
  });

  it('has a column of its own unless it is an invoice', () => {
    expect(paperTypes(SAMPLE_SETTINGS.awaited)).toEqual([
      'Act',
    ]);
  });
});
