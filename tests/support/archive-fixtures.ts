// A copy of a real archive, kept out of the repository: JDG_FIXTURES names a folder with corpus.json,
// audit.json, plan.csv, book.json, engine.json, rules.json (the cells of the Rules sheet) and jdg.env.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { SourceDocument } from '../../src/documents/source-document.ts';
import type { PlannedFile } from '../../src/planning/plan-entry.ts';

export interface CorpusFile {
  readonly ext: string;
  readonly mtime?: string;
  readonly path: string;
  readonly sha256: string;
  readonly text?: string;
}

interface AuditEntry {
  readonly cdate?: string;
  readonly file: string;
}

const folder = (): string => {
  const fixtures = process.env.JDG_FIXTURES;
  if (!fixtures) {
    throw new Error('Set JDG_FIXTURES to the folder of the archive fixtures');
  }
  return path.resolve(fixtures);
};

export const fixturePath = (name: string): string => path.join(folder(), name);

export const readFixture = (name: string): string => readFileSync(fixturePath(name), 'utf8');

export function readJsonFixture<TValue>(name: string): TValue {
  // biome-ignore lint/nursery/noUnsafeTypeAssertion: the fixtures are recordings of this repository's own scripts.
  return JSON.parse(readFixture(name)) as TValue;
}

export const isRecording = (): boolean => process.env.JDG_RECORD === '1';

export const record = (name: string, text: string): void => {
  writeFileSync(fixturePath(name), text);
};

export function readEnv(name: string): Record<string, string> {
  return Object.fromEntries(
    readFixture(name)
      .split('\n')
      .flatMap((line) => {
        const match = /^\s*(JDG_\w+)\s*=\s*(.*?)\s*$/.exec(line);
        return match?.[1] === undefined
          ? []
          : [
              [
                match[1],
                match[2] ?? '',
              ],
            ];
      }),
  );
}

// Why: a document whose text states no date takes the creation date of its PDF.
function fallbackDates(): Map<string, string> {
  const dates = new Map<string, string>();
  for (const { file, cdate } of readJsonFixture<AuditEntry[]>('audit.json')) {
    const match = /D:(20\d\d)(\d\d)(\d\d)/.exec(cdate ?? '');
    if (match) {
      dates.set(file, `${match[1]}-${match[2]}-${match[3]}`);
    }
  }
  return dates;
}

export function corpusDocuments(
  files: readonly CorpusFile[],
  folderHint?: string,
): SourceDocument[] {
  const dates = fallbackDates();
  return files.map((file) => ({
    ext: file.ext,
    fallbackDate: dates.get(file.path) ?? file.mtime,
    folderHint: folderHint ?? path.dirname(file.path),
    id: file.path,
    name: path.basename(file.path),
    sha256: file.sha256,
    text: file.text ?? '',
  }));
}

const PLAN_COLUMNS = [
  'old',
  'new',
  'rule',
  'date',
  'period',
  'amount',
  'currency',
  'confidence',
  'notes',
] as const;

const csvCell = (value: unknown): string => {
  const text = value === undefined || value === null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const planCsv = (plan: readonly PlannedFile[]): string =>
  [
    PLAN_COLUMNS.join(','),
    ...plan.map((file) =>
      [
        file.id,
        file.path,
        file.rule,
        file.date,
        file.period,
        file.amount,
        file.currency,
        file.confidence,
        file.notes.join('; '),
      ]
        .map(csvCell)
        .join(','),
    ),
  ].join('\n');

export type PlanRow = Readonly<Record<(typeof PLAN_COLUMNS)[number], string>>;

export function readCsv(text: string): PlanRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let isQuoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (isQuoted && char === '"' && text[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      isQuoted = !isQuoted;
    } else if (!isQuoted && char === ',') {
      row.push(cell);
      cell = '';
    } else if (!isQuoted && char === '\n') {
      rows.push([
        ...row,
        cell,
      ]);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell || row.length > 0) {
    rows.push([
      ...row,
      cell,
    ]);
  }
  const [header = [], ...body] = rows;
  return body.map((values) => {
    const cell = (name: (typeof PLAN_COLUMNS)[number]): string =>
      values[header.indexOf(name)] ?? '';
    return {
      amount: cell('amount'),
      confidence: cell('confidence'),
      currency: cell('currency'),
      date: cell('date'),
      new: cell('new'),
      notes: cell('notes'),
      old: cell('old'),
      period: cell('period'),
      rule: cell('rule'),
    };
  });
}
