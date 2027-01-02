import { describe, expect, it } from 'bun:test';

import { parseAdjustments } from '../parse-adjustments.ts';

const HEADER = [
  'period',
  'party',
  'type',
  'amount',
];

describe('parseAdjustments', () => {
  it('reads a sum of one month and a share of every month from one on', () => {
    expect(
      parseAdjustments([
        HEADER,
        [
          '2026-08',
          'Acme',
          'Bank fee',
          '1,020.00',
        ],
        [
          'from 2025-11',
          ' Acme ',
          'Tax withheld abroad',
          '11%',
        ],
      ]),
    ).toEqual([
      {
        amount: 1020,
        isShare: false,
        isStanding: false,
        month: '2026-08',
        party: 'Acme',
      },
      {
        amount: 0.11,
        isShare: true,
        isStanding: true,
        month: '2025-11',
        party: 'Acme',
      },
    ]);
  });

  it('leaves out a row without a month and counts an empty amount as nothing', () => {
    expect(
      parseAdjustments([
        HEADER,
        [],
        [
          'always',
          'Acme',
        ],
      ]),
    ).toEqual([]);
    expect(
      parseAdjustments([
        HEADER,
        [
          '2026-08',
        ],
      ])[0]?.amount,
    ).toBe(0);
    expect(parseAdjustments([])).toEqual([]);
  });
});
