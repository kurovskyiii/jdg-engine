import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../../archive/__tests__/index-row.fixtures.ts';
import { Importance } from '../../../documents/document-kind.ts';
import {
  KNOWN_TYPES,
  ruleOf,
  SAMPLE_SETTINGS,
} from '../../../settings/__tests__/settings.fixtures.ts';
import { parseRules } from '../../../settings/parse-rules.ts';
import { ownDocumentsExtension } from '../own-documents-extension.ts';

const kindsOf = (settings: Parameters<typeof ownDocumentsExtension>[0]) =>
  ownDocumentsExtension(settings).kinds ?? [];

function read(type: string, text: string) {
  const kind = kindsOf(SAMPLE_SETTINGS).find(({ types }) => types.includes(type));
  return kind?.forms[0]?.extract?.({
    ext: 'pdf',
    text,
    tight: text,
  });
}

describe('a document the owner described', () => {
  it('takes its number from whichever title shows one, and doubts when none does', () => {
    expect(read('Act', 'АКТ № ПРИЙНЯТТЯ LICENSE RIGHTS NO. 2 7/2025')).toMatchObject({
      docType: 'Act-02',
      doubts: [],
    });
    expect(read('Act', 'АКТ № ПРИЙНЯТТЯ 7/2025')).toMatchObject({
      docType: 'Act',
      doubts: [
        'number not read',
      ],
    });
  });

  it.each([
    {
      date: '2026-10-31',
      text: 'dated October 28, 2025 Warsaw October 31, 2026',
    },
    {
      date: '2026-10-31',
      text: 'від 28.10.2025 м Харків «31» жовтня 2026 року',
    },
    {
      date: '2026-10-31',
      text: 'Umowa nr 5 zawarta w dniu 31.10.2026 r.',
    },
    {
      date: undefined,
      text: 'of 28.10.2025',
    },
  ])('is dated by where it was signed: $text', ({ date, text }) => {
    expect(read('License-Agreement', text)?.date).toBe(date);
  });

  it.each([
    {
      period: '2025',
      text: 'tax paid for the year 2025, Kyiv, 2 March 2026',
    },
    {
      period: '2025',
      text: 'за період 2025 рік',
    },
    {
      period: '2025',
      text: 'Kyiv, 2 March 2026',
    },
    {
      period: undefined,
      text: 'CERTIFICATE',
    },
  ])('closes the year it names or the one before its date: $text', ({ period, text }) => {
    expect(read('Nonresident-Tax', text)?.period).toBe(period);
  });

  it('goes to the folder of its row, or to the year it closes', () => {
    const { rules } = parseRules(
      [
        {
          Document: 'Policy',
          Folder: 'Company/Insurance',
          'Must contain': 'Polisa',
          Party: 'Umbrella',
        },
        {
          Document: 'Summary',
          Folder: 'Annual',
          'Must contain': 'Zestawienie roczne',
          Party: 'Office',
        },
      ].map(ruleOf),
      KNOWN_TYPES,
    );

    expect(
      kindsOf(rules).map(({ place }) =>
        place({
          date: '2027-01-10',
          party: undefined,
          period: '2026',
          section: undefined,
        }),
      ),
    ).toEqual([
      'Company/Insurance',
      'Periods/2026/Annual',
    ]);
  });

  it('is waited for from the first year it came for', () => {
    const [yearly] = kindsOf(SAMPLE_SETTINGS).flatMap((kind) => kind.yearly ?? []);
    const filed = rowOf({
      docType: 'Nonresident-Tax',
      period: '2026',
    });

    expect(yearly?.importance).toBe(Importance.Advised);
    expect(yearly?.isExpected?.([], '2025')).toBe(true);
    expect(
      [
        '2025',
        '2026',
        '2027',
      ].map((year) =>
        yearly?.isExpected?.(
          [
            filed,
          ],
          year,
        ),
      ),
    ).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('only informs when it is optional', () => {
    const { rules } = parseRules(
      [
        ruleOf({
          Document: 'Summary',
          Expected: 'Every year by 31 January, optional',
          'Must contain': 'Zestawienie roczne',
          Party: 'Office',
        }),
      ],
      KNOWN_TYPES,
    );

    expect(kindsOf(rules)[0]?.yearly?.importance).toBe(Importance.Informative);
  });
});
