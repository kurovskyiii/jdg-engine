import { checkIsTitle, numberPattern, wordPattern } from '../text/word-pattern.ts';
import type { OwnerTable, Report, RowReading } from './owner-table.ts';
import { IS_FINE, readRows, rowsOf, STATUS_HINT, valuesOf } from './owner-table.ts';
import {
  checkIsName,
  listOf,
  MONTHLY_CHOICES,
  readExpected,
  wordsOf,
  YEARLY_CHOICES,
} from './read-cells.ts';
import type { OwnDocument, Wait } from './rules.ts';
import { Every } from './rules.ts';

export type DocumentColumn =
  | 'Document'
  | 'Expected'
  | 'Folder'
  | 'Must contain'
  | 'Number after'
  | 'Party'
  | 'Status';

export const DOCUMENTS: OwnerTable<DocumentColumn> = {
  choices: {
    Expected: [
      ...MONTHLY_CHOICES,
      ...YEARLY_CHOICES,
    ],
  },
  columns: [
    'Document',
    'Party',
    'Must contain',
    'Number after',
    'Expected',
    'Folder',
    'Status',
  ],
  hints: {
    Document: 'What to call it: Act, Certificate, Policy…',
    Expected: 'When to wait for it. Empty = never',
    Folder: 'Empty = Contracts/<Party>, or the year for a yearly one',
    'Must contain': 'Words it says: comma = or, plus = and',
    'Number after': 'If such documents are numbered: the words right before the number',
    Party: 'Who it is from or with',
    Status: STATUS_HINT,
  },
  widths: {
    Document: 170,
    Expected: 190,
    Folder: 170,
    'Must contain': 320,
    'Number after': 240,
    Party: 130,
    Status: 300,
  },
};

export const ANNUAL_FOLDER = 'Annual';

const CONTRACTS = 'Contracts';
const FOLDER = /^(?:Annual|(?:Company|Contracts)(?:\/[^/\\]+)+)$/;

const patternsOf = (words: readonly string[]): RegExp[] =>
  words.map((word) => wordPattern(word, checkIsTitle(word)));

interface DocumentRow {
  readonly document: OwnDocument;
  readonly wait: Wait | undefined;
}

const readDocument =
  (reservedTypes: ReadonlySet<string>) =>
  (row: Readonly<Record<DocumentColumn, string>>, report: Report): DocumentRow => {
    checkIsName('Document', row.Document, report);
    checkIsName('Party', row.Party, report);
    if (reservedTypes.has(row.Document)) {
      report(`${row.Document} is recognised without a row here`);
    }
    const words = listOf(row['Must contain'], '+').map((part) => wordsOf(part, report));
    const titles = wordsOf(row['Number after'], report);
    if (words.length === 0) {
      report('say in Must contain which words tell this document');
    }
    if (row.Folder !== '' && !FOLDER.test(row.Folder)) {
      report('Folder is empty, Annual, Company/… or Contracts/…');
    }
    const expected = readExpected(row.Expected, report);
    const isYearly = expected?.every === Every.Year;
    const folder = row.Folder || (isYearly ? ANNUAL_FOLDER : `${CONTRACTS}/${row.Party}`);
    return {
      document: {
        closesYear: isYearly || folder === ANNUAL_FOLDER,
        folder,
        party: row.Party,
        titles: titles.map((title) => numberPattern(title, checkIsTitle(title))),
        type: row.Document,
        words: words.map(patternsOf),
      },
      wait: expected && {
        ...expected,
        party: row.Party,
        type: row.Document,
      },
    };
  };

export interface ParsedDocuments {
  readonly awaited: readonly Wait[];
  readonly documents: readonly OwnDocument[];
  readonly readings: readonly RowReading<unknown>[];
}

export function parseDocuments(
  cells: readonly (readonly string[])[],
  reservedTypes: ReadonlySet<string>,
): ParsedDocuments {
  const readings = readRows(rowsOf(DOCUMENTS, cells), readDocument(reservedTypes));
  const values = valuesOf(readings);
  return {
    awaited: values.flatMap(({ wait }) => wait ?? []),
    documents: values.map(({ document }) => document),
    readings: readings.map(({ status, value }) => ({
      status: value ? `${IS_FINE} filed in ${value.document.folder}` : status,
      value,
    })),
  };
}
