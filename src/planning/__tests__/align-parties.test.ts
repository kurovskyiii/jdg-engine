import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import { Section } from '../../archive/section.ts';
import { BARE_CATALOG, paper } from '../../ledger/__tests__/ledger.fixtures.ts';
import { alignParties } from '../align-parties.ts';

const purchase = paper('Invoice', Section.Expenses);
const hidden = paper(
  'Payment',
  Section.Expenses,
  -1,
)({
  amount: 100,
  date: '2026-01-10',
  party: 'Unknown',
});

describe('the Index', () => {
  it('learns whom a card paid once the invoice comes, and nothing else changes', () => {
    const rows = [
      {
        ...hidden,
        fileId: 'late',
      },
      {
        ...purchase({
          amount: 100,
          date: '2026-01-12',
          party: 'Shop',
        }),
        fileId: 'invoice',
      },
      rowOf({
        ...hidden,
        fileId: 'gone',
        status: 'deleted',
      }),
    ];

    expect([
      ...alignParties(rows, {
        catalog: BARE_CATALOG,
        parties: [],
      }),
    ]).toEqual([
      [
        'late',
        'Shop',
      ],
    ]);
  });
});
