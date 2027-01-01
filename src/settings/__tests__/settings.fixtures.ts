import type { RuleRow } from '../parse-rules.ts';
import { parseRules, RULE_COLUMNS, RULE_HINTS } from '../parse-rules.ts';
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

export const ruleOf = (cells: Partial<RuleRow>): RuleRow => ({
  Document: '',
  Expected: '',
  Folder: '',
  'Must contain': '',
  'Number after': '',
  Party: '',
  'Written as': '',
  ...cells,
});

export const SAMPLE_RULES: readonly RuleRow[] = [
  {
    Document: 'Invoice',
    Expected: 'Every month by 20',
    Party: 'Acme',
    'Written as': 'Acme Ltd',
  },
  {
    Document: 'Contract',
    Party: 'Office',
    'Written as': 'Virtual Office',
  },
  {
    Document: 'Invoice',
    Party: 'InFakt',
    'Written as': 'INFAKT Sp. z o.o.',
  },
  {
    Document: 'Invoice',
    Party: 'FlexiSpot',
    'Written as': 'Flexispot',
  },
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
].map(ruleOf);

// Why: the cells of the sheet, for a test that runs the whole engine.
export const SAMPLE_RULE_CELLS: readonly (readonly string[])[] = [
  RULE_COLUMNS,
  RULE_COLUMNS.map((column) => RULE_HINTS[column]),
  ...SAMPLE_RULES.map((rule) =>
    RULE_COLUMNS.map((column) => (column === 'Status' ? '' : rule[column])),
  ),
];

export const KNOWN_TYPES = {
  all: new Set([
    'Contract',
    'Invoice',
    'Payment',
  ]),
  withMoney: new Set([
    'Invoice',
    'Payment',
  ]),
};

export const SAMPLE_SETTINGS: Profile = {
  ...parseSettings(SAMPLE_ENVIRONMENT),
  ...parseRules(SAMPLE_RULES, KNOWN_TYPES).rules,
};

// Why: an owner who described nothing, for whom everything has to work as well.
export const BARE_SETTINGS: Profile = {
  ...parseSettings(SAMPLE_ENVIRONMENT),
  ...NO_RULES,
};
