import { describe, expect, it } from 'bun:test';

import type { RuleRow } from '../parse-rules.ts';
import { parseRules, RULE_HINTS, RULE_IS_FINE, ruleRowsOf } from '../parse-rules.ts';
import { KNOWN_TYPES, ruleOf, SAMPLE_RULE_CELLS, SAMPLE_RULES } from './settings.fixtures.ts';

const parse = (...rows: readonly Partial<RuleRow>[]) => parseRules(rows.map(ruleOf), KNOWN_TYPES);

const act: Partial<RuleRow> = {
  Document: 'Act',
  'Must contain': 'ACT OF WORK',
  Party: 'Acme',
};
const invoice: Partial<RuleRow> = {
  Document: 'Invoice',
  Party: 'Acme',
  'Written as': 'Acme Ltd',
};
const EXPECTED_PROBLEM = 'Expected is chosen from the list; the day and the month may be others';

describe('the documents the owner describes', () => {
  it('name their parties, tell what to wait for and how to recognise the rest', () => {
    const { rules, statuses } = parseRules(SAMPLE_RULES, KNOWN_TYPES);

    expect(statuses.every((status) => status.startsWith(RULE_IS_FINE))).toBe(true);
    expect(rules.parties.map(({ party }) => party)).toEqual([
      'Acme',
      'Office',
      'InFakt',
      'FlexiSpot',
    ]);
    expect(rules.awaited).toEqual([
      {
        day: '20',
        isOptional: false,
        party: 'Acme',
        type: 'Invoice',
      },
      {
        day: undefined,
        isOptional: true,
        party: 'Acme',
        type: 'Act',
      },
    ]);
    expect(rules.documents.find(({ type }) => type === 'Nonresident-Tax')).toMatchObject({
      folder: 'Annual',
      yearly: {
        due: '04-01',
        isOptional: false,
      },
    });
  });

  it('say where such a document is filed', () => {
    expect(
      parse(act, {
        ...act,
        Folder: 'Company/Papers',
      }).statuses,
    ).toEqual([
      '✓ filed in Contracts/Acme',
      '✓ filed in Company/Papers',
    ]);
  });

  it('may be none at all', () => {
    expect(parse({})).toEqual({
      rules: {
        awaited: [],
        documents: [],
        parties: [],
      },
      statuses: [
        '',
      ],
    });
  });

  it.each([
    {
      cells: {
        ...act,
        Document: '',
      },
      status: 'Document is one short name for files, such as Blue-Door',
    },
    {
      cells: {
        ...act,
        Party: 'Acme Ltd',
      },
      status: 'Party is one short name for files, such as Blue-Door',
    },
    {
      cells: {
        ...act,
        'Must contain': 'ab, ACT OF WORK',
      },
      status: '"ab" is too short to recognise anything by',
    },
    {
      cells: {
        ...act,
        'Must contain': '',
      },
      status: 'say in Must contain which words tell this document',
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
        Expected: 'Every year by 41 April',
      },
      status: EXPECTED_PROBLEM,
    },
    {
      cells: {
        ...act,
        Expected: 'Every month by 31',
      },
      status: EXPECTED_PROBLEM,
    },
    {
      cells: {
        ...act,
        Expected: 'sometimes',
      },
      status: EXPECTED_PROBLEM,
    },
    {
      cells: {
        ...invoice,
        'Must contain': 'Faktura',
      },
      status: 'Invoice is recognised by the engine, leave its words and folder empty',
    },
    {
      cells: {
        ...invoice,
        Expected: 'Every year by 1 April',
      },
      status:
        'of the documents the engine recognises only an Invoice can be waited for, every month',
    },
    {
      cells: {
        ...invoice,
        'Written as': '',
      },
      status: 'this row says nothing new: fill in Written as or Expected',
    },
  ])('say what is wrong: $status', ({ cells, status }) => {
    expect(parse(cells).statuses).toEqual([
      status,
    ]);
  });

  it('leave a wrong row out and keep the others', () => {
    const { rules } = parse(
      {
        ...act,
        Folder: 'Elsewhere',
      },
      act,
      {
        ...invoice,
        Document: 'Contract',
      },
    );

    expect(rules.documents).toHaveLength(1);
    expect(rules.parties).toHaveLength(1);
  });
});

describe('the cells of the sheet', () => {
  it('are read by their headers, and the row of hints is no rule', () => {
    expect(ruleRowsOf(SAMPLE_RULE_CELLS)).toEqual([
      ruleOf({}),
      ...SAMPLE_RULES,
    ]);
    expect(
      ruleRowsOf([
        [
          'Party',
          'Document',
        ],
        [
          ' Acme ',
        ],
      ]),
    ).toEqual([
      ruleOf({
        Party: 'Acme',
      }),
    ]);
    expect(ruleRowsOf([])).toEqual([]);
    expect(RULE_HINTS.Document).toContain('Invoice');
  });
});
