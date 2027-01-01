import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import { buildCatalog } from '../../catalog/build-catalog.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { knowArchive } from '../know-archive.ts';

describe('knowArchive', () => {
  it('learns the paths, checksums, groups and invoices of the Index', () => {
    const known = knowArchive(
      [
        rowOf({
          date: '2026-02-14',
          fileName: 'dra.xml',
          folder: 'Z',
          group: 'DRA|2026-01|01',
          sha256: 'h1',
        }),
        rowOf({
          fileName: 'dra_UPP.pdf',
          folder: 'Z',
          group: 'DRA|2026-01|01',
        }),
        rowOf({
          amount: 10,
          date: '2026-01-02',
          docType: 'Invoice',
          fileName: 'i.pdf',
          folder: 'Periods/2026/01/Income',
          party: 'Acme',
        }),
        rowOf({
          docType: 'Invoice',
          fileName: 'j.pdf',
          folder: 'Periods/2026/01/Income',
          group: 'G',
          status: 'duplicate',
        }),
        rowOf({
          amount: 20,
          docType: 'Invoice',
          fileName: 'gone.pdf',
          folder: 'Periods/2026/01/Income',
          party: 'Acme',
          sha256: 'h2',
          status: 'deleted',
        }),
      ],
      buildCatalog(SAMPLE_SETTINGS),
    );

    expect([
      ...known.paths,
    ]).toEqual([
      'Z/dra.xml',
      'Z/dra_UPP.pdf',
      'Periods/2026/01/Income/i.pdf',
      'Periods/2026/01/Income/j.pdf',
    ]);
    expect(known.hashes.get('h1')).toBe('Z/dra.xml');
    expect(known.hashes.has('h2')).toBe(false);
    expect(known.groups).toEqual(
      new Map([
        [
          'DRA|2026-01|01',
          {
            base: 'dra',
            date: '2026-02-14',
            folder: 'Z',
          },
        ],
      ]),
    );
    expect(known.invoices).toEqual([
      {
        amount: 10,
        currency: 'PLN',
        date: '2026-01-02',
        party: 'Acme',
      },
    ]);
  });
});
