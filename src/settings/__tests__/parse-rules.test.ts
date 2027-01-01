import { describe, expect, it } from 'bun:test';

import type { RuleRow } from '../parse-rules.ts';
import { parseRules, RULE_IS_FINE, ruleRowsOf } from '../parse-rules.ts';
import { ruleOf, SAMPLE_RULES } from './settings.fixtures.ts';

const RESERVED = new Set([
  'Invoice',
]);

const statusOf = (cells: Partial<RuleRow>): string | undefined =>
  parseRules(
    [
      ruleOf(cells),
    ],
    RESERVED,
  ).statuses[0];

const act: Partial<RuleRow> = {
  Party: 'Acme',
  Type: 'Act',
  Words: 'ACT OF WORK',
};
const acme: Partial<RuleRow> = {
  Party: 'Acme',
  Words: 'Acme Ltd',
};

describe('the rules of the owner', () => {
  it('name the parties, with the client last, and describe the documents', () => {
    const { rules, statuses } = parseRules(SAMPLE_RULES, RESERVED);

    expect(new Set(statuses)).toEqual(
      new Set([
        RULE_IS_FINE,
      ]),
    );
    expect(rules.client?.party).toBe('Acme');
    expect(rules.client?.expectedDiffPct).toBe(-10);
    expect(rules.vendors.map(({ party }) => party)).toEqual([
      'Office',
      'InFakt',
      'FlexiSpot',
      'Acme',
    ]);
    expect(rules.documents.find(({ type }) => type === 'Act')).toMatchObject({
      expected: {
        every: 'month',
        isOptional: true,
      },
      isNumbered: true,
    });
    expect(rules.documents.find(({ type }) => type === 'Nonresident-Tax')?.expected).toEqual({
      due: '04-01',
      every: 'year',
      isOptional: false,
    });
  });

  it('read an empty sheet as no rules, and say nothing of an empty row', () => {
    expect(
      parseRules(
        [
          ruleOf({}),
        ],
        RESERVED,
      ),
    ).toEqual({
      rules: {
        client: undefined,
        documents: [],
        vendors: [],
      },
      statuses: [
        '',
      ],
    });
  });

  it('read a difference as a person writes it', () => {
    for (const written of [
      '-11',
      '-11%',
      '−11,0 %',
    ]) {
      expect(
        parseRules(
          [
            ruleOf({
              ...acme,
              'Difference %': written,
              Expected: 'Monthly',
            }),
          ],
          RESERVED,
        ).rules.client?.expectedDiffPct,
      ).toBe(-11);
    }
  });

  it.each([
    {
      cells: {
        Party: 'Acme',
      },
      status: 'Words are empty',
    },
    {
      cells: {
        ...acme,
        Words: 'A | Acme Ltd',
      },
      status: '"A" is too short to tell a document by',
    },
    {
      cells: {
        Words: 'Acme Ltd',
      },
      status: 'Party is one short name for files, such as Blue-Door',
    },
    {
      cells: {
        ...acme,
        Party: 'Acme Ltd',
      },
      status: 'Party is one short name for files, such as Blue-Door',
    },
    {
      cells: {
        ...acme,
        Expected: 'yearly by 1 April',
      },
      status: 'Expected of a party is "monthly", for the client invoiced every month',
    },
    {
      cells: {
        ...acme,
        Folder: 'Annual',
      },
      status: 'Folder needs a Type',
    },
    {
      cells: {
        ...acme,
        'Difference %': 'some',
        Expected: 'monthly',
      },
      status: 'Difference % is a number, such as -11',
    },
    {
      cells: {
        ...act,
        Type: 'Invoice',
      },
      status: 'Invoice is read by the engine itself',
    },
    {
      cells: {
        ...act,
        Type: '_',
      },
      status: 'Type is a name such as Act, or Act-# when the documents are numbered',
    },
    {
      cells: {
        ...act,
        Type: 'Act-#',
      },
      status: '# stands for the number both in Words and in Type, such as "Act No. #" and Act-#',
    },
    {
      cells: {
        ...act,
        Folder: 'Periods/2026',
      },
      status: 'Folder is empty, Annual, Company/… or Contracts/…',
    },
    {
      cells: {
        ...act,
        Expected: 'yearly by 41 April',
      },
      status: 'Expected is "monthly" or "yearly by 1 April", and may end with ", optional"',
    },
    {
      cells: {
        ...act,
        Expected: 'sometimes',
      },
      status: 'Expected is "monthly" or "yearly by 1 April", and may end with ", optional"',
    },
  ])('say what is wrong: $status', ({ cells, status }) => {
    expect(statusOf(cells)).toBe(status);
  });

  it('leave a wrong row out and keep the others', () => {
    const { rules, statuses } = parseRules(
      [
        {
          ...acme,
          Expected: 'monthly',
        },
        {
          Expected: 'monthly',
          Party: 'Blue-Door',
          Words: 'Blue Door',
        },
        {
          ...act,
          Folder: 'Elsewhere',
        },
        act,
      ].map(ruleOf),
      RESERVED,
    );

    expect(statuses[1]).toBe('only one party can be expected monthly');
    expect(rules.client?.party).toBe('Acme');
    expect(rules.vendors).toHaveLength(1);
    expect(rules.documents).toHaveLength(1);
  });
});

describe('the cells of the Rules sheet', () => {
  it('are read by their headers, whatever the order of the columns', () => {
    expect(
      ruleRowsOf([
        [
          'Party',
          'Words',
        ],
        [
          ' Acme ',
          'Acme Ltd',
        ],
        [
          'Blue-Door',
        ],
      ]),
    ).toEqual([
      ruleOf(acme),
      ruleOf({
        Party: 'Blue-Door',
      }),
    ]);
    expect(ruleRowsOf([])).toEqual([]);
  });
});
