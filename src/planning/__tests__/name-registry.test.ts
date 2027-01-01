import { describe, expect, it } from 'bun:test';

import { EntryStatus } from '../../archive/entry-status.ts';
import { createNameRegistry } from '../name-registry.ts';
import { newEntry } from '../new-entry.ts';
import type { WorkEntry } from '../plan-entry.ts';

const entryOf = (id: string): WorkEntry => ({
  ...newEntry({
    ext: 'pdf',
    fallbackDate: undefined,
    folderHint: '_Inbox',
    id,
    name: 'a.pdf',
    sha256: id,
    text: '',
  }),
  fileName: 'Invoice.pdf',
  folder: 'F',
  status: EntryStatus.Filed,
});

describe('documents of one name', () => {
  it('are numbered from 1 in the order they come', () => {
    const names = createNameRegistry(new Set());
    const entries = [
      '1',
      '2',
      '3',
      '4',
    ].map(entryOf);
    entries.forEach(names.claim);

    expect(entries.map(({ fileName }) => fileName)).toEqual([
      'Invoice_1.pdf',
      'Invoice_2.pdf',
      'Invoice_3.pdf',
      'Invoice_4.pdf',
    ]);
  });

  it('go on from the numbers already in the archive', () => {
    const names = createNameRegistry(
      new Set([
        'F/Invoice_1.pdf',
        'F/Invoice_2.pdf',
      ]),
    );
    const entry = entryOf('3');
    names.claim(entry);

    expect(entry.fileName).toBe('Invoice_3.pdf');
  });
});
