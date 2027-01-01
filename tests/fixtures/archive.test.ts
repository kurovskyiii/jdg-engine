// Every file of the real archive, and every month of it arriving in the inbox, is filed exactly as
// plan.csv records. After an intended change: JDG_RECORD=1.
import { describe, expect, it } from 'bun:test';

import { buildDocumentRules } from '../../src/documents/build-document-rules.ts';
import { planBatch } from '../../src/planning/plan-batch.ts';
import type { KnownArchive, KnownInvoice } from '../../src/planning/plan-entry.ts';
import { parseSettings } from '../../src/settings/settings.ts';
import type { CorpusFile } from '../support/archive-fixtures.ts';
import {
  corpusDocuments,
  isRecording,
  planCsv,
  readCsv,
  readEnv,
  readFixture,
  readJsonFixture,
  record,
} from '../support/archive-fixtures.ts';

const MONTHS = [
  '2025-10',
  '2025-11',
  '2026-03',
  '2026-06',
  '2026-08',
  '2026-11',
];

describe('the real archive', () => {
  const rules = buildDocumentRules(parseSettings(readEnv('jdg.env')));
  const corpus = readJsonFixture<CorpusFile[]>('corpus.json');
  const expected = readCsv(readFixture('plan.csv'));
  const nothingKnown: KnownArchive = {
    declarations: [],
    groups: new Map(),
    hashes: new Map(),
    invoices: [],
    paid: new Set(),
    paths: new Set(),
  };

  it('every file gets its recorded name, folder and data', () => {
    const csv = planCsv(
      planBatch({
        documents: corpusDocuments(corpus),
        known: nothingKnown,
        rules,
      }),
    );

    if (isRecording()) {
      record('plan.csv', csv);
    }
    expect(readCsv(csv)).toEqual(expected);
  });

  it.each(MONTHS)('a month arriving in the inbox gets the same names: %s', (month) => {
    const prefix = `Activity/Monthly/${month}/`;
    const archived = expected.filter(({ old }) => !old.startsWith(prefix));
    const invoices: KnownInvoice[] = archived.flatMap((row) =>
      /Invoice|Proforma/.test(row.new) && row.amount
        ? [
            {
              amount: Number(row.amount),
              date: row.date,
              party: row.new.split('/').pop()?.split('_')[1] ?? '',
            },
          ]
        : [],
    );
    const hashes = new Map(
      archived.flatMap((row) => {
        const file = corpus.find(({ path }) => path === row.old);
        return file
          ? [
              [
                file.sha256,
                row.new,
              ] as const,
            ]
          : [];
      }),
    );
    const known: KnownArchive = {
      declarations: [],
      groups: new Map(),
      hashes,
      invoices,
      paid: new Set(),
      paths: new Set(archived.map((row) => row.new)),
    };
    const documents = corpusDocuments(
      corpus.filter(({ path }) => path.startsWith(prefix)),
      '_Inbox',
    );

    const planned = planBatch({
      documents,
      known,
      rules,
    });

    expect(
      Object.fromEntries(
        planned.map((file) => [
          file.id,
          file.path,
        ]),
      ),
    ).toEqual(
      Object.fromEntries(
        expected
          .filter(({ old }) => old.startsWith(prefix))
          .map((row) => [
            row.old,
            row.new,
          ]),
      ),
    );
  });
});
