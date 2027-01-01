import { monthNumber } from '../calendar/month-names.ts';
import { padTwo } from '../calendar/pad-two.ts';
import { fileNamePart } from '../text/file-name-part.ts';
import { checkIsTitle, wordPattern } from '../text/word-pattern.ts';
import type { Client, Counterparty, OwnDocument, Rules } from './rules.ts';

export const RULE_COLUMNS = [
  'Words',
  'Type',
  'Party',
  'Folder',
  'Expected',
  'Difference %',
  'Status',
] as const;

export type RuleColumn = (typeof RULE_COLUMNS)[number];
export type RuleRow = Readonly<Record<Exclude<RuleColumn, 'Status'>, string>>;

// Why: the columns are found by their headers, so the owner may reorder them.
export function ruleRowsOf([header = [], ...rows]: readonly (readonly string[])[]): RuleRow[] {
  return rows.map((cells) => {
    const cell = (name: RuleColumn): string => (cells[header.indexOf(name)] ?? '').trim();
    return {
      'Difference %': cell('Difference %'),
      Expected: cell('Expected'),
      Folder: cell('Folder'),
      Party: cell('Party'),
      Type: cell('Type'),
      Words: cell('Words'),
    };
  });
}

export const ANNUAL_FOLDER = 'Annual';
export const RULE_IS_FINE = '✓';

const SHORTEST_WORD = 3;
const LONGEST_MONTH = 31;
const EXPECTED = /^(monthly|yearly by (\d{1,2}) (\p{L}+))(, ?optional)?$/iu;
const FOLDER = /^(?:Annual|(?:Company|Contracts)(?:\/[^/\\]+)+)$/;
const NUMBER_MARK = '#';
const NUMBERED = /-?#$/;

type Report = (problem: string) => void;

// Why: semicolons part what a document has to carry, and bars the ways to write one of them.
function parseWords(words: string, report: Report): string[][] {
  const parts = words
    .split(';')
    .map((part) =>
      part
        .split('|')
        .map((word) => word.trim())
        .filter((word) => word !== ''),
    )
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    report('Words are empty');
  }
  for (const word of parts.flat().filter(({ length }) => length < SHORTEST_WORD)) {
    report(`"${word}" is too short to tell a document by`);
  }
  return parts;
}

function parseExpected(expected: string, report: Report): OwnDocument['expected'] {
  if (expected === '') {
    return undefined;
  }
  const [, every = '', day, monthName = '', optional] = EXPECTED.exec(expected) ?? [];
  const isOptional = optional !== undefined;
  if (every.toLowerCase() === 'monthly') {
    return {
      every: 'month',
      isOptional,
    };
  }
  const month = monthNumber(monthName);
  if (month === undefined || Number(day) < 1 || Number(day) > LONGEST_MONTH) {
    report('Expected is "monthly" or "yearly by 1 April", and may end with ", optional"');
    return undefined;
  }
  return {
    due: `${padTwo(month)}-${padTwo(Number(day))}`,
    every: 'year',
    isOptional,
  };
}

function parseDifference(difference: string, report: Report): number {
  const value = Number(difference.replace('%', '').replace(',', '.').replace('−', '-'));
  if (Number.isNaN(value)) {
    report('Difference % is a number, such as -11');
    return 0;
  }
  return value;
}

// Why: a row without a type names a party, and the one a monthly invoice is expected for is the client.
function parseParty(row: RuleRow, report: Report): Client | Counterparty {
  const words = parseWords(row.Words, report).flat();
  const isClient = row.Expected.toLowerCase() === 'monthly';
  if (row.Expected !== '' && !isClient) {
    report('Expected of a party is "monthly", for the client invoiced every month');
  }
  if (row.Folder !== '') {
    report('Folder needs a Type');
  }
  const counterparty: Counterparty = {
    names: words.map((word) => wordPattern(word, false)),
    party: row.Party,
  };
  return isClient
    ? {
        ...counterparty,
        expectedDiffPct: parseDifference(row['Difference %'], report),
      }
    : counterparty;
}

function parseDocument(
  row: RuleRow,
  reservedTypes: ReadonlySet<string>,
  report: Report,
): OwnDocument {
  const words = parseWords(row.Words, report);
  const type = fileNamePart(row.Type.replace(NUMBERED, ''));
  if (reservedTypes.has(type)) {
    report(`${type} is read by the engine itself`);
  }
  if (type === '' || type.includes(NUMBER_MARK) || type.includes('_')) {
    report('Type is a name such as Act, or Act-# when the documents are numbered');
  }
  const isNumbered = NUMBERED.test(row.Type);
  if (isNumbered !== words.flat().some((word) => word.includes(NUMBER_MARK))) {
    report('# stands for the number both in Words and in Type, such as "Act No. #" and Act-#');
  }
  if (row.Folder !== '' && !FOLDER.test(row.Folder)) {
    report('Folder is empty, Annual, Company/… or Contracts/…');
  }
  return {
    expected: parseExpected(row.Expected, report),
    folder: row.Folder === '' ? undefined : row.Folder,
    isNumbered,
    party: row.Party,
    type,
    words: words.map((part) => part.map((word) => wordPattern(word, checkIsTitle(word)))),
  };
}

interface RowReading {
  readonly counterparty?: Client | Counterparty;
  readonly document?: OwnDocument;
  readonly problems: string[];
}

function parseRow(row: RuleRow, reservedTypes: ReadonlySet<string>): RowReading {
  const problems: string[] = [];
  const report: Report = (problem) => {
    problems.push(problem);
  };
  if (row.Party === '' || fileNamePart(row.Party).replaceAll('_', '-') !== row.Party) {
    report('Party is one short name for files, such as Blue-Door');
  }
  return row.Type === ''
    ? {
        counterparty: parseParty(row, report),
        problems,
      }
    : {
        document: parseDocument(row, reservedTypes, report),
        problems,
      };
}

const checkIsClient = (party: Client | Counterparty): party is Client => 'expectedDiffPct' in party;

const checkIsBlank = (row: RuleRow): boolean => Object.values(row).every((cell) => cell === '');

// Why: the checks follow one client, so of two rows that name one the first stands.
function reportOtherClients(readings: readonly RowReading[]): void {
  const [, ...others] = readings.filter(
    ({ counterparty }) => counterparty && checkIsClient(counterparty),
  );
  for (const { problems } of others) {
    problems.push('only one party can be expected monthly');
  }
}

export interface ParsedRules {
  readonly rules: Rules;
  readonly statuses: readonly string[];
}

// Why: a wrong row is left out and says why in its own Status, so one typo never stops the filing.
export function parseRules(
  rows: readonly RuleRow[],
  reservedTypes: ReadonlySet<string>,
): ParsedRules {
  const readings = rows.map((row) =>
    checkIsBlank(row) ? undefined : parseRow(row, reservedTypes),
  );
  reportOtherClients(readings.filter((reading) => reading !== undefined));
  const fine = readings.filter((reading) => reading?.problems.length === 0);
  const parties = fine.flatMap((reading) => reading?.counterparty ?? []);
  const client = parties.find(checkIsClient);
  return {
    rules: {
      client,
      documents: fine.flatMap((reading) => reading?.document ?? []),
      // Why: a payment to a vendor may quote the client, and hardly ever the other way round.
      vendors: [
        ...parties.filter((party) => party !== client),
        ...(client
          ? [
              client,
            ]
          : []),
      ],
    },
    statuses: readings.map((reading) =>
      reading ? reading.problems.join('; ') || RULE_IS_FINE : '',
    ),
  };
}
