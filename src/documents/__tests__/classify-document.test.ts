import { describe, expect, it } from 'bun:test';

import {
  SAMPLE_SETTINGS,
  SETTINGS_WITHOUT_CLIENT,
} from '../../settings/__tests__/settings.fixtures.ts';
import { buildDocumentRules } from '../build-document-rules.ts';
import { classifyDocument } from '../classify-document.ts';
import { Confidence } from '../document-rule.ts';
import { DOCUMENT_CASES } from './document-cases.fixtures.ts';

const rules = buildDocumentRules(SAMPLE_SETTINGS);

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
      rules,
    );
    const folder = found?.rule.place({
      date: found.date ?? '',
      party: found.party,
      period: found.period,
      section: found.section,
    });

    expect({
      ...found,
      folder,
      rule: found?.rule.id,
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
        rules,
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
      rules,
    );

    expect(found?.notes).toEqual([
      'date from file metadata',
      'tax year = previous year of filing date',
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
      rules,
    );

    expect(found?.notes).toEqual([
      'no date',
    ]);
    expect(found?.confidence).toBe(Confidence.Low);
  });

  it('knows no client documents when no client is set', () => {
    const plain = buildDocumentRules(SETTINGS_WITHOUT_CLIENT).map(({ id }) => id);

    expect(plain).not.toContain('CLIENT_INVOICE');
    expect(plain).not.toContain('CLIENT_CONTRACT_DOCS');
  });
});
