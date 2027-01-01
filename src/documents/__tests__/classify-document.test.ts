import { describe, expect, it } from 'bun:test';

import { buildCatalog } from '../../catalog/build-catalog.ts';
import {
  SAMPLE_SETTINGS,
  SETTINGS_WITHOUT_CLIENT,
} from '../../settings/__tests__/settings.fixtures.ts';
import { classifyDocument } from '../classify-document.ts';
import { Confidence } from '../document-kind.ts';
import { placeOf } from '../placement.ts';
import { DOCUMENT_CASES } from './document-cases.fixtures.ts';

const catalog = buildCatalog(SAMPLE_SETTINGS);

describe('classifyDocument', () => {
  it.each(DOCUMENT_CASES)('reads %s', (_title, document, expected) => {
    const found = classifyDocument(
      {
        ext: document.ext,
        fallbackDate: document.fallbackDate,
        isScan: document.isScan === true,
        name: document.name ?? 'scan.pdf',
        text: document.text,
      },
      catalog,
    );
    const folder =
      found &&
      placeOf(found, {
        date: found.date ?? '',
        party: found.party,
        period: found.period,
        section: found.section,
      });

    expect({
      ...found,
      folder,
      rule: found?.form.id,
    }).toMatchObject(expected);
  });

  it('leaves a document no rule recognises unclassified', () => {
    expect(
      classifyDocument(
        {
          ext: 'pdf',
          fallbackDate: '2026-01-01',
          name: 'a.pdf',
          text: 'a photo',
        },
        catalog,
      ),
    ).toBeUndefined();
  });

  it('takes the date of the file when the text has none, and notes it', () => {
    const found = classifyDocument(
      {
        ext: 'pdf',
        fallbackDate: '2026-04-13',
        name: 'pit.pdf',
        text: 'PIT-36 (33)',
      },
      catalog,
    );

    expect(found?.notes).toEqual([
      'date from file metadata',
    ]);
    expect(found?.confidence).toBe(Confidence.High);
  });

  it('notes a document with no date at all', () => {
    const found = classifyDocument(
      {
        ext: 'pdf',
        fallbackDate: undefined,
        name: 'x.pdf',
        text: 'Raport podatnika e-Urząd Skarbowy',
      },
      catalog,
    );

    expect(found?.notes).toEqual([
      'no date',
    ]);
    expect(found?.confidence).toBe(Confidence.Low);
  });

  it('knows no client documents when no client is set', () => {
    const plain = buildCatalog(SETTINGS_WITHOUT_CLIENT).forms.map(({ form }) => form.id);

    expect(plain).not.toContain('CLIENT_INVOICE');
    expect(plain).not.toContain('CLIENT_CONTRACT_DOCS');
  });
});
