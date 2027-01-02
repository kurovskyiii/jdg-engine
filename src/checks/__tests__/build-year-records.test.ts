import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { Status } from '../../archive/status.ts';
import { SAMPLE_CATALOG } from '../../catalog/__tests__/sample-catalog.fixtures.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import type { YearRecord } from '../build-year-records.ts';
import { buildYearRecords } from '../build-year-records.ts';
import type { MonthRecord } from '../month-record.ts';
import { monthRecordOf } from './month-record.fixtures.ts';

const FIRM = {
  awaited: SAMPLE_SETTINGS.awaited,
  catalog: SAMPLE_CATALOG,
  firstMonth: SAMPLE_SETTINGS.firstMonth,
};

const monthsWith = (status: Status | undefined): MonthRecord[] =>
  status === undefined
    ? []
    : Array.from(
        {
          length: 12,
        },
        (_, index) => monthRecordOf(`2026-${String(index + 1).padStart(2, '0')}`, status),
      );

const DOCUMENTS: readonly IndexRow[] = [
  rowOf({
    date: '2026-03-01',
    docType: 'Invoice',
    folder: 'Periods/2026/03/Income',
    party: 'Acme',
  }),
  rowOf({
    docType: 'KPiR',
    period: '2026',
  }),
  rowOf({
    docType: 'Nonresident-Tax',
    party: 'Tax-Abroad',
    period: '2026',
  }),
  rowOf({
    docType: 'PIT-36',
    period: '2026',
  }),
  rowOf({
    docType: 'DRA',
    period: '2027-04',
  }),
];

const year2026 = (
  rows: readonly IndexRow[],
  today: string,
  monthRecords = monthsWith(Status.Ok),
): YearRecord | undefined =>
  buildYearRecords({
    ...FIRM,
    monthRecords,
    rows,
    today,
  }).find(({ year }) => year === '2026');

describe('buildYearRecords', () => {
  it('closes a year with every document', () => {
    const year = year2026(DOCUMENTS, '2027-06-01');

    expect(year?.statuses.status).toBe(Status.Ok);
    expect(year?.keepUntil).toBe('2032-12-31');
    expect(year?.months).toBe('12/12');
  });

  it('finds nothing due during the year', () => {
    const year = year2026([], '2026-12-22');

    expect(year?.statuses.status).toBe(Status.Pending);
    expect(year?.issues).toEqual([]);
  });

  it('names the documents still to come until each is filed', () => {
    const early = year2026(
      DOCUMENTS.filter(({ docType }) => docType !== 'PIT-36'),
      '2027-01-22',
    );

    expect(early?.pending).toEqual([
      'PIT-36 by 2027-04-30',
    ]);
    expect(year2026(DOCUMENTS, '2027-06-01')?.pending).toEqual([]);
  });

  it('reports each document only after its deadline', () => {
    const without = (docType: string): IndexRow[] =>
      DOCUMENTS.filter((row) => row.docType !== docType);

    expect(year2026(without('KPiR'), '2027-01-22')?.issues).toEqual([
      '2026: no KPiR',
    ]);
    expect(year2026(without('PIT-36'), '2027-04-30')?.issues).toEqual([]);
    expect(year2026(without('PIT-36'), '2027-05-01')?.issues).toEqual([
      '2026: no PIT-36',
    ]);
    expect(year2026(without('Nonresident-Tax'), '2027-04-02')?.documents).toContainEqual({
      label: 'Nonresident-Tax (Tax-Abroad)',
      status: Status.Warn,
    });
  });

  it('waits for no certificate for the years before the first one', () => {
    const later = DOCUMENTS.filter(({ docType }) => docType !== 'Nonresident-Tax').concat(
      rowOf({
        docType: 'Nonresident-Tax',
        party: 'Tax-Abroad',
        period: '2027',
      }),
    );

    expect(year2026(later, '2027-06-01')?.documents.map(({ label }) => label)).toEqual([
      'KPiR',
      'PIT-36',
      'DRA for April (annual health settlement)',
    ]);
  });

  it('waits for a certificate that never came from the year closed last', () => {
    const never = DOCUMENTS.filter(({ docType }) => docType !== 'Nonresident-Tax');

    expect(year2026(never, '2027-04-01')?.pending).toContain(
      'Nonresident-Tax (Tax-Abroad) by 2027-04-01',
    );
    expect(year2026(never, '2028-01-02')?.issues).toEqual([]);
  });

  it('counts the months that are not OK', () => {
    expect(year2026(DOCUMENTS, '2027-06-01', monthsWith(Status.Warn))?.issues).toEqual([
      '2026: months OK 0/12 (see Checklist)',
    ]);
    expect(year2026(DOCUMENTS, '2027-06-01', monthsWith(Status.Warn))?.statuses.months).toBe(
      Status.Warn,
    );
    expect(year2026(DOCUMENTS, '2027-06-01', monthsWith(undefined))?.statuses.months).toBe(
      Status.Bad,
    );
  });

  it('starts the first year at the first month', () => {
    const [first] = buildYearRecords({
      ...FIRM,
      monthRecords: [],
      rows: [],
      today: '2026-02-01',
    });

    expect(first?.months).toBe('0/12');
  });
});
