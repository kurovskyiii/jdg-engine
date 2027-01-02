import { wordPattern } from '../text/word-pattern.ts';
import type { OwnerTable, Report, RowReading } from './owner-table.ts';
import { readRows, rowsOf, STATUS_HINT, valuesOf } from './owner-table.ts';
import {
  checkIsName,
  MONTHLY_CHOICES,
  readDifference,
  readExpected,
  readMonth,
  wordsOf,
} from './read-cells.ts';
import type { Party, Wait } from './rules.ts';
import { Every } from './rules.ts';

export type PartyColumn =
  | 'Comment'
  | 'Invoice expected'
  | 'Keeps back'
  | 'Party'
  | 'Since'
  | 'Status'
  | 'Written as';

export const PARTIES: OwnerTable<PartyColumn> = {
  choices: {
    'Invoice expected': MONTHLY_CHOICES,
  },
  columns: [
    'Party',
    'Written as',
    'Invoice expected',
    'Keeps back',
    'Since',
    'Comment',
    'Status',
  ],
  hints: {
    Comment: 'For yourself',
    'Invoice expected': 'When to wait for an invoice to or from it. Empty = never',
    'Keeps back':
      'What is missing from every payment, as agreed: a share such as 11%, or a sum such as 20.00',
    Party: 'Short name for files and folders',
    Since: 'The first month it is kept back, such as 2026-01. When it changes, add one more row',
    Status: STATUS_HINT,
    'Written as': 'How documents and bank transfers name it, separated by commas',
  },
  widths: {
    Comment: 300,
    'Invoice expected': 170,
    'Keeps back': 130,
    Party: 130,
    Since: 110,
    Status: 260,
    'Written as': 300,
  },
};

interface PartyRow {
  readonly party: Party;
  readonly wait: Wait | undefined;
}

function readParty(row: Readonly<Record<PartyColumn, string>>, report: Report): PartyRow {
  checkIsName('Party', row.Party, report);
  const expected = readExpected(row['Invoice expected'], report);
  if (expected && expected.every !== Every.Month) {
    report('an invoice can be expected every month only');
  }
  if ((row['Keeps back'] === '') !== (row.Since === '')) {
    report('Keeps back and Since go together');
  }
  if (
    [
      row['Written as'],
      row['Invoice expected'],
      row['Keeps back'],
    ].every((cell) => cell === '')
  ) {
    report('this row says nothing yet: fill in Written as, Invoice expected or Keeps back');
  }
  return {
    party: {
      keptBack:
        row['Keeps back'] === ''
          ? []
          : [
              {
                ...readDifference('Keeps back', row['Keeps back'], report),
                since: readMonth('Since', row.Since, report),
              },
            ],
      name: row.Party,
      writtenAs: wordsOf(row['Written as'], report).map((word) => wordPattern(word, false)),
    },
    wait: expected && {
      ...expected,
      party: row.Party,
      type: 'Invoice',
    },
  };
}

// Why: a party has one row for each change of its terms, and all of them are one party.
function joinParties(rows: readonly Party[]): Party[] {
  const joined = new Map<string, Party>();
  for (const { keptBack, name, writtenAs } of rows) {
    const known = joined.get(name);
    joined.set(name, {
      keptBack: [
        ...(known?.keptBack ?? []),
        ...keptBack,
      ],
      name,
      writtenAs: [
        ...(known?.writtenAs ?? []),
        ...writtenAs,
      ],
    });
  }
  return [
    ...joined.values(),
  ];
}

export interface ParsedParties {
  readonly awaited: readonly Wait[];
  readonly parties: readonly Party[];
  readonly readings: readonly RowReading<unknown>[];
}

export function parseParties(cells: readonly (readonly string[])[]): ParsedParties {
  const readings = readRows(rowsOf(PARTIES, cells), readParty);
  const values = valuesOf(readings);
  return {
    awaited: values.flatMap(({ wait }) => wait ?? []),
    parties: joinParties(values.map(({ party }) => party)),
    readings,
  };
}
