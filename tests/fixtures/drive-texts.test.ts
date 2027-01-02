// The texts of real files as Drive reads them, which put the words of a page in another order than
// other programs do: each is recognised as the Index records it, one file of every form.
import { describe, expect, it } from 'bun:test';

import { EntryStatus } from '../../src/archive/entry-status.ts';
import { buildCatalog, typesWithMoney } from '../../src/catalog/build-catalog.ts';
import { planBatch } from '../../src/planning/plan-batch.ts';
import { parseDocuments } from '../../src/settings/parse-documents.ts';
import { parseParties } from '../../src/settings/parse-parties.ts';
import { parseSettings } from '../../src/settings/settings.ts';
import { parseMoney } from '../../src/text/parse-money.ts';
import { readEnv, readJsonFixture } from '../support/archive-fixtures.ts';

interface DriveText {
  readonly expected: Readonly<
    Record<'amount' | 'date' | 'docType' | 'folder' | 'party' | 'period', string>
  >;
  readonly isScan: boolean;
  readonly name: string;
  readonly text: string;
}

describe('a text as Drive reads it', () => {
  const settings = parseSettings(readEnv('jdg.env'));
  const book = readJsonFixture<Readonly<Record<'Documents' | 'Parties', string[][]>>>('book.json');
  const catalog = buildCatalog({
    ...settings,
    awaited: [],
    documents: parseDocuments(book.Documents, typesWithMoney(settings)).documents,
    parties: parseParties(book.Parties).parties,
  });

  const texts = readJsonFixture<DriveText[]>('drive.json');
  const planned = planBatch({
    catalog,
    documents: texts.map(({ expected, isScan, name, text }) => ({
      ext: 'pdf',
      fallbackDate: expected.date,
      folderHint: '_Inbox',
      id: name,
      isScan,
      name: 'file.pdf',
      sha256: name,
      text,
    })),
    known: {
      declarations: [],
      groups: new Map(),
      hashes: new Map(),
      invoices: [],
      paid: new Set(),
      paths: new Set(),
    },
  });

  it.each(texts)('$name', ({ expected, name }) => {
    const file = planned.find(({ id }) => id === name);

    expect({
      amount: file?.amount,
      date: file?.date,
      docType: file?.docType,
      folder: file?.folder,
      notes: file?.status === EntryStatus.Filed ? [] : file?.notes,
      party: file?.party,
      period: file?.period ?? '',
    }).toEqual({
      amount: expected.amount === '' ? undefined : parseMoney(expected.amount),
      date: expected.date,
      docType: expected.docType,
      folder: expected.folder.replace(/\/Acts$/, ''),
      notes: [],
      party: expected.party,
      period: expected.period,
    });
  });
});
