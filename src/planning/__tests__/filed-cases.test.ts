import { describe, expect, it } from 'bun:test';

import { EntryStatus } from '../../archive/entry-status.ts';
import { buildCatalog } from '../../catalog/build-catalog.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { planBatch } from '../plan-batch.ts';
import { FILED_CASES } from './filed-cases.fixtures.ts';

const catalog = buildCatalog(SAMPLE_SETTINGS);
const CHECK = 'check: ';

describe('a document that arrives in another form', () => {
  it.each(FILED_CASES)('files $title', (sample) => {
    const [file] = planBatch({
      catalog,
      documents: [
        {
          ext: sample.ext,
          fallbackDate: sample.fallbackDate,
          folderHint: '_Inbox',
          id: 'one',
          name: `one.${sample.ext}`,
          sha256: 'one',
          text: sample.text,
        },
      ],
      known: {
        declarations: [],
        groups: new Map(),
        hashes: new Map(),
        invoices: [],
        paid: new Set(),
        paths: new Set(),
      },
    });
    const doubts = (file?.notes ?? [])
      .filter((note) => note.startsWith(CHECK))
      .map((note) => note.slice(CHECK.length))
      .join('; ');

    expect({
      amount: sample.amount === undefined ? undefined : Math.abs(file?.amount ?? 0),
      currency: sample.currency === undefined ? undefined : file?.currency,
      doubts,
      path: file?.path,
      status: file?.status,
    }).toEqual({
      amount: sample.amount === undefined ? undefined : Math.abs(sample.amount),
      currency: sample.currency,
      doubts: sample.doubt ?? '',
      path: sample.path,
      status: sample.doubt === undefined ? EntryStatus.Filed : EntryStatus.Check,
    });
  });
});
