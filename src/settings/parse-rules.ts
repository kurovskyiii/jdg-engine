import { monthNumber } from '../calendar/month-names.ts';
import { padTwo } from '../calendar/pad-two.ts';
import { fileNamePart } from '../text/file-name-part.ts';
import { checkIsTitle, numberPattern, wordPattern } from '../text/word-pattern.ts';
import type { Counterparty, MonthlyWait, OwnDocument, Rules, YearlyWait } from './rules.ts';

export const RULE_COLUMNS = [
  'Document',
  'Party',
  'Written as',
  'Must contain',
  'Number after',
  'Expected',
  'Folder',
  'Status',
] as const;

export type RuleColumn = (typeof RULE_COLUMNS)[number];
export type RuleRow = Readonly<Record<Exclude<RuleColumn, 'Status'>, string>>;

// Why: the second row of the sheet tells what to write in each column, so it is no rule.
export const RULE_HINTS: Readonly<Record<RuleColumn, string>> = {
  Document: 'What it is: Invoice, Act, Certificate…',
  Expected: 'When to wait for it. Empty = never',
  Folder: 'Empty = Contracts/<Party>, or the year for a yearly one',
  'Must contain':
    'Words the document says: comma = or, plus = and. Empty for an Invoice, it is recognised anyway',
  'Number after': 'If such documents are numbered: the words right before the number',
  Party: 'Short name of the other side, for files and folders',
  Status: 'Filled in by the engine: ✓ or what to correct',
  'Written as': 'How documents and bank transfers name this party, separated by commas',
};

export const ANNUAL_FOLDER = 'Annual';
export const RULE_IS_FINE = '✓';
export const EXPECTED_CHOICES: readonly string[] = [
  'Every month',
  'Every month, optional',
  'Every month by 20',
  'Every year by 1 April',
  'Every year by 1 April, optional',
];

const INVOICE = 'Invoice';
const CONTRACTS = 'Contracts';
const SHORTEST_WORD = 3;
const LONGEST_MONTH = 31;
const SHORTEST_MONTH = 28;
const EXPECTED = /^every (?:(month)(?: by (\d{1,2}))?|year by (\d{1,2}) (\p{L}+))(, ?optional)?$/iu;
const FOLDER = /^(?:Annual|(?:Company|Contracts)(?:\/[^/\\]+)+)$/;

// Why: the columns are found by their headers, so the owner may reorder them.
export function ruleRowsOf([header = [], ...rows]: readonly (readonly string[])[]): RuleRow[] {
  return rows.map((cells) => {
    const cell = (name: RuleColumn): string => {
      const text = (cells[header.indexOf(name)] ?? '').trim();
      return text === RULE_HINTS[name] ? '' : text;
    };
    return {
      Document: cell('Document'),
      Expected: cell('Expected'),
      Folder: cell('Folder'),
      'Must contain': cell('Must contain'),
      'Number after': cell('Number after'),
      Party: cell('Party'),
      'Written as': cell('Written as'),
    };
  });
}

type Report = (problem: string) => void;

const listOf = (cell: string, separator: string): string[] =>
  cell
    .split(separator)
    .map((word) => word.trim())
    .filter((word) => word !== '');

function wordsOf(cell: string, report: Report): string[] {
  const words = listOf(cell, ',');
  for (const word of words.filter(({ length }) => length < SHORTEST_WORD)) {
    report(`"${word}" is too short to recognise anything by`);
  }
  return words;
}

const patternsOf = (words: readonly string[]): RegExp[] =>
  words.map((word) => wordPattern(word, checkIsTitle(word)));

interface Expected {
  readonly monthly?: Pick<MonthlyWait, 'day' | 'isOptional'>;
  readonly yearly?: YearlyWait;
}

const checkIsDay = (day: string | undefined, last: number): boolean =>
  Number(day) >= 1 && Number(day) <= last;

function parseExpected(expected: string, report: Report): Expected {
  if (expected === '') {
    return {};
  }
  const [, monthly, monthDay, day, monthName = '', optional] = EXPECTED.exec(expected) ?? [];
  const isOptional = optional !== undefined;
  if (monthly !== undefined && (monthDay === undefined || checkIsDay(monthDay, SHORTEST_MONTH))) {
    return {
      monthly: {
        day: monthDay && padTwo(Number(monthDay)),
        isOptional,
      },
    };
  }
  const month = monthNumber(monthName);
  if (month !== undefined && checkIsDay(day, LONGEST_MONTH)) {
    return {
      yearly: {
        due: `${padTwo(month)}-${padTwo(Number(day))}`,
        isOptional,
      },
    };
  }
  report('Expected is chosen from the list; the day and the month may be others');
  return {};
}

interface RowReading {
  readonly awaited?: MonthlyWait | undefined;
  readonly document?: OwnDocument;
  readonly party: Counterparty;
  readonly problems: string[];
}

const nameOf = (cell: string): string => fileNamePart(cell).replaceAll('_', '-');

// Why: a kind the engine reads by itself needs no words, and its row only names the party or says to
// wait for it.
function parseKnown(row: RuleRow, { monthly, yearly }: Expected, report: Report): void {
  if (row['Must contain'] !== '' || row['Number after'] !== '' || row.Folder !== '') {
    report(`${row.Document} is recognised by the engine, leave its words and folder empty`);
  }
  if (yearly || (monthly && row.Document !== INVOICE)) {
    report('of the documents the engine recognises only an Invoice can be waited for, every month');
  }
  if (row['Written as'] === '' && !monthly) {
    report('this row says nothing new: fill in Written as or Expected');
  }
}

function parseOwn(row: RuleRow, { yearly }: Expected, report: Report): OwnDocument {
  const words = listOf(row['Must contain'], '+').map((part) => wordsOf(part, report));
  const titles = wordsOf(row['Number after'], report);
  if (words.length === 0) {
    report('say in Must contain which words tell this document');
  }
  if (row.Folder !== '' && !FOLDER.test(row.Folder)) {
    report('Folder is empty, Annual, Company/… or Contracts/…');
  }
  return {
    folder: row.Folder || (yearly ? ANNUAL_FOLDER : `${CONTRACTS}/${row.Party}`),
    party: row.Party,
    titles: titles.map((title) => numberPattern(title, checkIsTitle(title))),
    type: row.Document,
    words: words.map(patternsOf),
    yearly,
  };
}

export interface KnownTypes {
  readonly all: ReadonlySet<string>;
  readonly withMoney: ReadonlySet<string>;
}

function parseRow(row: RuleRow, known: KnownTypes): RowReading {
  const problems: string[] = [];
  const report: Report = (problem) => {
    problems.push(problem);
  };
  for (const column of [
    'Document',
    'Party',
  ] as const) {
    if (row[column] === '' || nameOf(row[column]) !== row[column]) {
      report(`${column} is one short name for files, such as Blue-Door`);
    }
  }
  const expected = parseExpected(row.Expected, report);
  const reading: RowReading = {
    awaited: expected.monthly && {
      ...expected.monthly,
      party: row.Party,
      type: row.Document,
    },
    party: {
      names: wordsOf(row['Written as'], report).map((name) => wordPattern(name, false)),
      party: row.Party,
    },
    problems,
  };
  const isKnown =
    known.withMoney.has(row.Document) ||
    (known.all.has(row.Document) && row['Must contain'] === '');
  if (isKnown) {
    parseKnown(row, expected, report);
    return reading;
  }
  return {
    ...reading,
    document: parseOwn(row, expected, report),
  };
}

const checkIsBlank = (row: RuleRow): boolean => Object.values(row).every((cell) => cell === '');

const statusOf = ({ document, problems }: RowReading): string =>
  problems.join('; ') || (document ? `${RULE_IS_FINE} filed in ${document.folder}` : RULE_IS_FINE);

export interface ParsedRules {
  readonly rules: Rules;
  readonly statuses: readonly string[];
}

// Why: a wrong row is left out and says why in its own Status, so one typo never stops the filing.
export function parseRules(rows: readonly RuleRow[], known: KnownTypes): ParsedRules {
  const readings = rows.map((row) => (checkIsBlank(row) ? undefined : parseRow(row, known)));
  const fine = readings.filter((reading) => reading !== undefined && reading.problems.length === 0);
  return {
    rules: {
      awaited: fine.flatMap((reading) => reading?.awaited ?? []),
      documents: fine.flatMap((reading) => reading?.document ?? []),
      parties: fine.flatMap((reading) => (reading?.party.names.length ? reading.party : [])),
    },
    statuses: readings.map((reading) => (reading ? statusOf(reading) : '')),
  };
}
