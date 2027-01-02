import type { OwnerTable } from '../owner-table.ts';
import { DOCUMENTS, parseDocuments } from '../parse-documents.ts';
import { PARTIES, parseParties } from '../parse-parties.ts';
import type { Profile } from '../rules.ts';
import { NO_RULES } from '../rules.ts';
import type { Environment } from '../settings.ts';
import { parseSettings } from '../settings.ts';

export const environmentOf = (
  entries: readonly (readonly [
    string,
    string,
  ])[],
): Environment => Object.fromEntries(entries);

export const SAMPLE_ENTRIES: readonly (readonly [
  string,
  string,
])[] = [
  [
    'JDG_FIRST_MONTH',
    '2026-01',
  ],
  [
    'JDG_OWNER_NIP',
    '1234567890',
  ],
  [
    'JDG_OWNER_SURNAME',
    'KOWALSKI',
  ],
];

export const SAMPLE_ENVIRONMENT: Readonly<Record<string, string>> =
  Object.fromEntries(SAMPLE_ENTRIES);

type Cells<TColumn extends string> = Partial<Record<TColumn, string>>;

// Why: the cells of a sheet as the engine leaves it: the header, the hints and the rows of the owner.
export const cellsOf = <TColumn extends string>(
  { columns, hints }: OwnerTable<TColumn>,
  rows: readonly Cells<TColumn>[],
): string[][] => [
  [
    ...columns,
  ],
  columns.map((column) => hints[column]),
  ...rows.map((row) => columns.map((column) => row[column] ?? '')),
];

export const SAMPLE_PARTY_CELLS = cellsOf(PARTIES, [
  {
    'Invoice expected': 'Every month by 20',
    Party: 'Acme',
    'Written as': 'Acme Ltd',
  },
  {
    Party: 'Office',
    'Written as': 'Virtual Office',
  },
  {
    Party: 'InFakt',
    'Written as': 'INFAKT Sp. z o.o.',
  },
  {
    Party: 'FlexiSpot',
    'Written as': 'Flexispot',
  },
]);

export const SAMPLE_DOCUMENT_CELLS = cellsOf(DOCUMENTS, [
  {
    Document: 'Addendum',
    'Must contain': '7/2025',
    'Number after': 'ADDENDUM No., ДОДАТКОВА УГОДА №',
    Party: 'Acme',
  },
  {
    Document: 'Appendix',
    'Must contain': '7/2025',
    'Number after': 'APPENDIX No., ДОДАТОК №',
    Party: 'Acme',
  },
  {
    Document: 'Act',
    Expected: 'Every month, optional',
    'Must contain': '7/2025',
    'Number after': 'LICENSE RIGHTS No., АКТ №',
    Party: 'Acme',
  },
  {
    Document: 'Acceptance-Certificate',
    'Must contain': '7/2025 + ACCEPTANCE AND TRANSFER, АКТ ПРИЙМАННЯ',
    Party: 'Acme',
  },
  {
    Document: 'License-Agreement',
    'Must contain': '7/2025 + LICENSE AGREEMENT',
    Party: 'Acme',
  },
  {
    Document: 'Nonresident-Tax',
    Expected: 'Every year by 1 April',
    'Must contain': 'CERTIFICATE + tax withheld from a non-resident',
    Party: 'Tax-Abroad',
  },
]);

export const RESERVED_TYPES: ReadonlySet<string> = new Set([
  'Invoice',
  'Payment',
]);

const PARTIES_OF_OWNER = parseParties(SAMPLE_PARTY_CELLS);
const DOCUMENTS_OF_OWNER = parseDocuments(SAMPLE_DOCUMENT_CELLS, RESERVED_TYPES);

export const SAMPLE_SETTINGS: Profile = {
  ...parseSettings(SAMPLE_ENVIRONMENT),
  awaited: [
    ...PARTIES_OF_OWNER.awaited,
    ...DOCUMENTS_OF_OWNER.awaited,
  ],
  documents: DOCUMENTS_OF_OWNER.documents,
  parties: PARTIES_OF_OWNER.parties,
};

// Why: an owner who described nothing, for whom everything has to work as well.
export const BARE_SETTINGS: Profile = {
  ...parseSettings(SAMPLE_ENVIRONMENT),
  ...NO_RULES,
};
