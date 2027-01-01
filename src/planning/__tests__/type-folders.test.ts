import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { planTypeMoves, typeFolderOf } from '../type-folders.ts';

const acts = (count: number, fields: Partial<IndexRow> = {}): IndexRow[] =>
  Array.from(
    {
      length: count,
    },
    (_, index) =>
      rowOf({
        date: `2026-0${index + 1}-28`,
        docType: `Act-0${index + 1}`,
        fileId: `act-${index + 1}`,
        fileName: `act-${index + 1}.pdf`,
        folder: 'Contracts/Acme',
        ...fields,
      }),
  );

describe('typeFolderOf', () => {
  it.each([
    [
      'Act-15',
      'Acts',
    ],
    [
      'Addendum-02',
      'Addenda',
    ],
    [
      'Appendix-01',
      'Appendices',
    ],
    [
      'Application-Update',
      'Application-Updates',
    ],
    [
      'Privacy-Policy',
      'Privacy-Policies',
    ],
    [
      'Fax',
      'Faxes',
    ],
    [
      'Terms',
      'Terms',
    ],
    [
      'ZZA',
      'ZZA',
    ],
  ])('names the folder of %s %s', (docType, name) => {
    expect(typeFolderOf('Company/ZUS', docType)).toBe(`Company/ZUS/${name}`);
  });

  it('gives none to a month, to a type folder or to a file without a type', () => {
    expect(typeFolderOf('Periods/2026/01/ZUS', 'DRA')).toBeUndefined();
    expect(typeFolderOf('Contracts/Acme/Acts', 'Act-01')).toBeUndefined();
    expect(typeFolderOf('Contracts/Acme', '')).toBeUndefined();
  });
});

describe('planTypeMoves', () => {
  it('moves a type with more than five documents and leaves the others', () => {
    const agreement = rowOf({
      docType: 'License-Agreement',
      folder: 'Contracts/Acme',
    });

    const moves = planTypeMoves([
      ...acts(6),
      agreement,
    ]);

    expect(moves).toHaveLength(6);
    expect(moves[0]).toEqual({
      fileId: 'act-1',
      fileName: 'act-1.pdf',
      from: 'Contracts/Acme',
      to: 'Contracts/Acme/Acts',
    });
  });

  it('counts a document once, however many files it has', () => {
    expect(
      planTypeMoves([
        ...acts(5),
        ...acts(5),
      ]),
    ).toEqual([]);
  });

  it('counts only what is filed', () => {
    expect(
      planTypeMoves([
        ...acts(5),
        ...acts(6, {
          status: 'deleted',
        }),
      ]),
    ).toEqual([]);
  });
});
