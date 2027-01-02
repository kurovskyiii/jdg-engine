import { describe, expect, it } from 'bun:test';

import { FEBRUARY, rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import { SAMPLE_CATALOG } from '../../catalog/__tests__/sample-catalog.fixtures.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { buildMonthRecords } from '../build-month-records.ts';
import type { YearRecord } from '../build-year-records.ts';
import { findIntegrityProblems } from '../find-integrity-problems.ts';
import { writeAnnualReport } from '../write-annual-report.ts';
import { writeMonthlyReport } from '../write-monthly-report.ts';
import { yearRecordOf } from './year-record.fixtures.ts';

// Why: long after every due date, so a missing document counts as missing.
const LONG_AFTER = '2099-01-01';

describe('findIntegrityProblems', () => {
  it('reports files missing, trashed and changed, but not those deleted on purpose', () => {
    const rows = [
      'a',
      'b',
      'c',
      'd',
      'e',
    ].map((fileId) =>
      rowOf({
        fileId,
        fileName: `${fileId}.pdf`,
        folder: 'F',
        sha256: '1',
        status: fileId === 'd' ? 'deleted' : 'filed',
      }),
    );
    const states = new Map([
      [
        'b',
        {
          isMissing: false,
          isTrashed: true,
          sha256: '1',
        },
      ],
      [
        'c',
        {
          isMissing: false,
          isTrashed: false,
          sha256: '2',
        },
      ],
      [
        'e',
        {
          isMissing: false,
          isTrashed: false,
          sha256: '1',
        },
      ],
    ]);

    expect(findIntegrityProblems(rows, states)).toEqual([
      'MISSING: F/a.pdf',
      'in trash: F/b.pdf',
      'CHANGED: F/c.pdf',
    ]);
  });
});

describe('writeMonthlyReport', () => {
  const records = buildMonthRecords({
    catalog: SAMPLE_CATALOG,
    adjustments: [],
    months: [
      '2026-02',
    ],
    rows: FEBRUARY,
    settings: SAMPLE_SETTINGS,
    today: LONG_AFTER,
  });

  it('marks a month without issues OK', () => {
    const report = writeMonthlyReport({
      integrity: [],
      link: 'L',
      month: '2026-02',
      records,
      unchecked: 0,
      unsorted: 0,
    });

    expect(report.subject).toBe('✅ JDG - Monthly / 2026-02');
    expect(report.body).toBe(
      'Status: ✅\nPeriod: 2026-02\nUnsorted files: 0\nFiles to check: 0\nIntegrity problems: -\n\nChecklist: L',
    );
  });

  it('counts unsorted files, integrity problems and the issues of the month', () => {
    const report = writeMonthlyReport({
      integrity: [
        'MISSING: x',
      ],
      link: 'L',
      month: '2026-03',
      records,
      unchecked: 1,
      unsorted: 2,
    });

    expect(report.subject).toBe('❌ JDG - Monthly / 2026-03 · 4 issues');
    expect(report.body).toContain('Issues:\n- no data for 2026-03');
    expect(report.body).toContain('Integrity:\n- MISSING: x');
  });

  it('leaves out what Adjustments explain', () => {
    const offset = buildMonthRecords({
      catalog: SAMPLE_CATALOG,
      adjustments: [
        {
          amount: 1,
          isShare: false,
          isStanding: false,
          month: '2026-01',
          party: 'ZUS',
        },
      ],
      months: [
        '2026-02',
      ],
      rows: FEBRUARY,
      settings: SAMPLE_SETTINGS,
      today: LONG_AFTER,
    });

    expect(
      writeMonthlyReport({
        integrity: [],
        link: 'L',
        month: '2026-02',
        records: offset,
        unchecked: 0,
        unsorted: 0,
      }).body,
    ).toContain('Issues:\n- ZUS paid 1000.00 + offset 1.00 vs DRA 1000.00');
  });

  it('counts one issue in the singular', () => {
    expect(
      writeMonthlyReport({
        integrity: [],
        link: 'L',
        month: '2026-02',
        records,
        unchecked: 0,
        unsorted: 1,
      }).subject,
    ).toBe('❌ JDG - Monthly / 2026-02 · 1 issue');
  });
});

describe('writeAnnualReport', () => {
  const yearWith = (issues: readonly string[]): YearRecord => yearRecordOf('2026', issues);

  it('sends nothing when nothing is overdue', () => {
    expect(
      writeAnnualReport(
        [
          yearWith([]),
        ],
        'L',
      ),
    ).toBeUndefined();
  });

  it('lists every overdue document', () => {
    expect(
      writeAnnualReport(
        [
          yearWith([
            'a',
            'b',
          ]),
        ],
        'L',
      )?.subject,
    ).toBe('❌ JDG - Annual / 2026 · 2 issues');
  });
});
