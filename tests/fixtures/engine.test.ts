// The built Code.gs on a copy of the real Index: every scenario writes exactly the sheets and e-mails
// engine.json records. After an intended change: JDG_RECORD=1.
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';

import { bundle } from '../../scripts/build.ts';
import type { FileMeta } from '../support/apps-script-fake.ts';
import { AppsScriptFake } from '../support/apps-script-fake.ts';
import type { CorpusFile } from '../support/archive-fixtures.ts';
import {
  corpusDocuments,
  isRecording,
  readEnv,
  readJsonFixture,
  record,
} from '../support/archive-fixtures.ts';
import type { Value } from '../support/fake-sheet.ts';
import { dropIntoInbox, snapshotOf } from '../support/scenarios.ts';

type Book = Readonly<Record<string, Value[][] | undefined>>;

describe('the engine on the real Index', () => {
  const rules = readJsonFixture<Value[][]>('rules.json');
  const book: Book = {
    ...readJsonFixture<Book>('book.json'),
    Documents: rules,
  };
  const corpus = readJsonFixture<CorpusFile[]>('corpus.json');
  const recorded = readJsonFixture<Readonly<Record<string, unknown>>>('engine.json');
  const results: Record<string, unknown> = {};
  let code = '';

  beforeAll(async () => {
    code = await bundle(readEnv('jdg.env'));
  });

  const index = (): Value[][] => book.Index ?? [];
  const column = (name: string): number => index()[0]?.indexOf(name) ?? -1;

  function withBook(now: string, trashed: readonly string[] = []): AppsScriptFake {
    const copy: Record<string, Value[][]> = Object.fromEntries(
      [
        'Index',
        'Adjustments',
        'Log',
        'Documents',
      ].map((name) => [
        name,
        structuredClone(book[name] ?? []),
      ]),
    );
    const meta: Record<string, FileMeta> = Object.fromEntries(
      index()
        .slice(1)
        .map((row) => [
          String(row[column('fileId')]),
          {
            sha256Checksum: String(row[column('sha256')]),
            trashed:
              row[column('status')] === 'deleted' ||
              trashed.includes(String(row[column('fileId')])),
          },
        ]),
    );
    return new AppsScriptFake({
      book: copy,
      meta,
      now,
    }).load(code);
  }

  const scenarios: Record<string, () => unknown> = {
    annualOverdue: () => {
      const fake = withBook('2027-05-22T09:00:00+02:00');
      fake.run('annualCheck');
      return snapshotOf(fake, []);
    },
    annualToday: () => {
      const fake = withBook('2026-12-22T09:00:00+01:00');
      fake.run('annualCheck');
      return snapshotOf(fake, []);
    },
    forgetTrashed: () => {
      const fake = withBook('2026-12-07T14:00:00+01:00', [
        String(index()[5]?.[column('fileId')]),
      ]);
      fake.run('forgetTrashed');
      return snapshotOf(fake, [
        'Index',
      ]);
    },
    inboxIntoArchive: () => {
      const fake = withBook('2026-12-07T14:00:00+01:00');
      const sheet = fake.book()?.getSheetByName('Index');
      if (sheet) {
        const [header = []] = sheet.grid;
        sheet.grid = sheet.grid.filter(
          (row, rowIndex) =>
            rowIndex === 0 || !String(row[header.indexOf('fileName')]).includes('for-2026-10'),
        );
        for (const folder of new Set(
          sheet.grid.slice(1).map((row) => String(row[header.indexOf('folder')])),
        )) {
          fake.drive.folderAt(`JDG/${folder}`);
        }
      }
      dropIntoInbox(
        fake,
        corpusDocuments(
          corpus.filter(({ path }) => /Activity\/Monthly\/2026-10\/(ZUS|PIT)/.test(path)),
          '_Inbox',
        ),
      );
      fake.run('processInbox');
      fake.run('processInbox');
      return {
        ...snapshotOf(fake, [
          'Index',
          'Log',
        ]),
        placed: fake.placedFiles(),
      };
    },
    inboxIntoEmptyArchive: () => {
      const fake = new AppsScriptFake({
        book: {
          Index: [
            index()[0] ?? [],
          ],
          Log: [
            book.Log?.[0] ?? [],
          ],
          Documents: structuredClone(rules),
        },
        now: '2026-12-07T14:00:00+01:00',
      });
      const prefixes = [
        'Activity/Monthly/2026-11/',
        'Activity/Monthly/2026-06/',
        'Updates/2026-04/',
      ];
      dropIntoInbox(
        fake,
        corpusDocuments(
          corpus.filter(({ path }) => prefixes.some((prefix) => path.startsWith(prefix))),
          '_Inbox',
        ),
      );
      fake.load(code);
      for (let run = 0; run < 4; run += 1) {
        fake.run('processInbox');
      }
      return {
        ...snapshotOf(fake, [
          'Index',
          'Log',
        ]),
        placed: fake.placedFiles(),
      };
    },
    monthlyNextJanuary: () => {
      const fake = withBook('2027-01-21T09:00:00+01:00');
      fake.run('monthlyCheck');
      return snapshotOf(fake, [
        'Checklist',
        'Summary',
      ]);
    },
    monthlyToday: () => {
      const fake = withBook('2026-12-07T14:00:00+01:00');
      fake.run('monthlyCheck');
      return snapshotOf(fake, [
        'Checklist',
        'Summary',
        'Index',
      ]);
    },
  };

  it.each(Object.keys(scenarios))('%s', (name) => {
    results[name] = scenarios[name]?.();

    expect(results[name]).toEqual(isRecording() ? results[name] : recorded[name]);
  });

  afterAll(() => {
    if (isRecording()) {
      record('engine.json', JSON.stringify(results, null, 1));
    }
  });
});
