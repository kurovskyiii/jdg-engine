import { describe, expect, it } from 'bun:test';

import type { RowReading } from '../owner-table.ts';
import { valuesOf } from '../owner-table.ts';
import type { AdjustmentColumn } from '../parse-adjustments.ts';
import { ADJUSTMENTS, parseAdjustments } from '../parse-adjustments.ts';
import type { DocumentColumn } from '../parse-documents.ts';
import { DOCUMENTS, parseDocuments } from '../parse-documents.ts';
import type { PartyColumn } from '../parse-parties.ts';
import { PARTIES, parseParties } from '../parse-parties.ts';
import { Every } from '../rules.ts';
import {
  cellsOf,
  RESERVED_TYPES,
  SAMPLE_DOCUMENT_CELLS,
  SAMPLE_PARTY_CELLS,
  SAMPLE_SETTINGS,
} from './settings.fixtures.ts';

const statusesOf = (readings: readonly RowReading<unknown>[]): string[] =>
  readings.slice(1).map(({ status }) => status);

const partiesOf = (...rows: readonly Partial<Record<PartyColumn, string>>[]) =>
  parseParties(cellsOf(PARTIES, rows));
const documentsOf = (...rows: readonly Partial<Record<DocumentColumn, string>>[]) =>
  parseDocuments(cellsOf(DOCUMENTS, rows), RESERVED_TYPES);
const adjustmentsOf = (...rows: readonly Partial<Record<AdjustmentColumn, string>>[]) =>
  parseAdjustments(cellsOf(ADJUSTMENTS, rows));

const act = {
  Document: 'Act',
  'Must contain': 'ACT OF WORK',
  Party: 'Acme',
};
const fee = {
  Amount: '1,020.00',
  Party: 'Acme',
  Period: '2026-08',
  Type: 'Bank fee',
};
const EXPECTED_PROBLEM = 'Expected is chosen from the list; the day and the month may be others';

describe('the samples', () => {
  it('have no row the engine does not understand', () => {
    expect(
      statusesOf(parseParties(SAMPLE_PARTY_CELLS).readings).every((status) => status === '✓'),
    ).toBe(true);
    expect(
      statusesOf(parseDocuments(SAMPLE_DOCUMENT_CELLS, RESERVED_TYPES).readings).every((status) =>
        status.startsWith('✓ filed in '),
      ),
    ).toBe(true);
    expect(SAMPLE_SETTINGS.awaited.map(({ party, type }) => `${type} of ${party}`)).toEqual([
      'Invoice of Acme',
      'Act of Acme',
      'Nonresident-Tax of Tax-Abroad',
    ]);
  });
});

describe('the sheet of parties', () => {
  it('says how each is named, when its invoice comes and what it keeps back', () => {
    const { awaited, parties } = partiesOf({
      'Invoice expected': 'every month by 5',
      'Keeps back': '11%',
      Party: 'Acme',
      Since: '2025-11',
      'Written as': 'Acme Ltd, ACME LIMITED',
    });

    expect(awaited).toEqual([
      {
        deadline: {
          day: '05',
          monthsLater: 0,
        },
        every: Every.Month,
        isOptional: false,
        party: 'Acme',
        type: 'Invoice',
      },
    ]);
    expect(parties[0]).toMatchObject({
      keptBack: [
        {
          amount: 0.11,
          isShare: true,
          since: '2025-11',
        },
      ],
      name: 'Acme',
    });
    expect(parties[0]?.writtenAs).toHaveLength(2);
  });

  it('joins the rows of one party, one for each change of its terms', () => {
    const { parties } = partiesOf(
      {
        'Keeps back': '11%',
        Party: 'Acme',
        Since: '2025-11',
        'Written as': 'Acme Ltd',
      },
      {
        'Keeps back': '20.00',
        Party: 'Acme',
        Since: '2026-05',
      },
    );

    expect(parties).toHaveLength(1);
    expect(parties[0]?.keptBack.map(({ amount, since }) => `${since} ${amount}`)).toEqual([
      '2025-11 0.11',
      '2026-05 20',
    ]);
  });

  it.each([
    {
      cells: {
        Party: 'Acme Ltd',
        'Written as': 'Acme Ltd',
      },
      status: 'Party is one short name for files, such as Blue-Door',
    },
    {
      cells: {
        Party: 'Acme',
      },
      status: 'this row says nothing yet: fill in Written as, Invoice expected or Keeps back',
    },
    {
      cells: {
        Party: 'Acme',
        'Written as': 'ab, Acme Ltd',
      },
      status: '"ab" is too short to recognise anything by',
    },
    {
      cells: {
        'Keeps back': '11%',
        Party: 'Acme',
      },
      status: 'Keeps back and Since go together; Since is a month such as 2026-08',
    },
    {
      cells: {
        'Keeps back': 'a tax',
        Party: 'Acme',
        Since: '2026-01',
      },
      status: 'Keeps back is a sum such as 20.00 or a share such as 11%',
    },
    {
      cells: {
        'Invoice expected': 'Every year by 1 April',
        Party: 'Acme',
      },
      status: 'an invoice can be expected every month only',
    },
  ])('says what is wrong: $status', ({ cells, status }) => {
    const { parties, readings } = partiesOf(cells);

    expect(statusesOf(readings)).toEqual([
      status,
    ]);
    expect(parties).toEqual([]);
  });
});

describe('the sheet of documents', () => {
  it('says what tells each, when it comes and where it is filed', () => {
    const { awaited, documents, readings } = documentsOf(
      act,
      {
        ...act,
        Folder: 'Company/Papers',
      },
      {
        ...act,
        Expected: 'Every year by 31 January, optional',
      },
    );

    expect(statusesOf(readings)).toEqual([
      '✓ filed in Contracts/Acme',
      '✓ filed in Company/Papers',
      '✓ filed in Annual',
    ]);
    expect(documents.map(({ closesYear }) => closesYear)).toEqual([
      false,
      false,
      true,
    ]);
    expect(awaited).toMatchObject([
      {
        deadline: {
          monthDay: '01-31',
        },
        isOptional: true,
      },
    ]);
  });

  it.each([
    {
      cells: {
        ...act,
        Document: '',
      },
      status: 'Document is one short name for files, such as Blue-Door',
    },
    {
      cells: {
        ...act,
        'Must contain': '',
      },
      status: 'say in Must contain which words tell this document',
    },
    {
      cells: {
        ...act,
        Folder: 'Periods/2026',
      },
      status: 'Folder is empty, Annual, Company/… or Contracts/…',
    },
    {
      cells: {
        ...act,
        Document: 'Invoice',
      },
      status: 'Invoice is recognised without a row here',
    },
    ...[
      'Every year by 41 April',
      'Every month by 31',
      'sometimes',
    ].map((Expected) => ({
      cells: {
        ...act,
        Expected,
      },
      status: EXPECTED_PROBLEM,
    })),
  ])('says what is wrong: $status', ({ cells, status }) => {
    const { documents, readings } = documentsOf(cells, act);

    expect(statusesOf(readings)[0]).toBe(status);
    expect(documents).toHaveLength(1);
  });
});

describe('the sheet of adjustments', () => {
  it('reads a sum, a share and money paid on top', () => {
    const readings = adjustmentsOf(
      fee,
      {
        ...fee,
        Amount: '5%',
      },
      {
        ...fee,
        Amount: '-12,50',
      },
    );

    expect(
      valuesOf(readings).map(({ amount, isShare }) => [
        amount,
        isShare,
      ]),
    ).toEqual([
      [
        1020,
        false,
      ],
      [
        0.05,
        true,
      ],
      [
        -12.5,
        false,
      ],
    ]);
  });

  it('takes one month only, since what is missing every month belongs to the party', () => {
    expect(
      statusesOf(
        adjustmentsOf(
          {
            ...fee,
            Period: 'from 2025-11',
          },
          {
            ...fee,
            Type: '',
          },
        ),
      ),
    ).toEqual([
      'Period is a month such as 2026-08',
      'say in Type what it is, such as Bank fee',
    ]);
  });
});

describe('a sheet of the owner', () => {
  it('is read by its headers in whatever order and letters, with empty rows left alone', () => {
    const readings = parseAdjustments([
      [
        'party',
        'PERIOD',
        'amount',
        'type',
      ],
      [],
      [
        ' Acme ',
        '2026-08',
        '20',
        'Bank fee',
      ],
    ]);

    expect(readings.map(({ status }) => status)).toEqual([
      '',
      '✓',
    ]);
    expect(valuesOf(readings)).toEqual([
      {
        amount: 20,
        isShare: false,
        month: '2026-08',
        party: 'Acme',
        type: 'Bank fee',
      },
    ]);
  });

  it('may be empty', () => {
    expect(parseAdjustments([])).toEqual([]);
  });
});
