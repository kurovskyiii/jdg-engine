import type { RuleRow } from '../parse-rules.ts';
import { parseRules, RULE_COLUMNS } from '../parse-rules.ts';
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
  'Difference %': '',
  Expected: '',
  Folder: '',
  Party: '',
  Type: '',
  Words: '',
  ...cells,
});

export const SAMPLE_RULES: readonly RuleRow[] = [
  {
    'Difference %': '-10',
    Expected: 'monthly',
    Party: 'Acme',
    Words: 'Acme Ltd',
  },
  {
    Party: 'Office',
    Words: 'Virtual Office Sp. z o.o.',
  },
  {
    Party: 'InFakt',
    Words: 'INFAKT Sp. z o.o.',
  },
  {
    Party: 'FlexiSpot',
    Words: 'Flexispot',
  },
  {
    Party: 'Acme',
    Type: 'Addendum-#',
    Words: '7/2025; ADDENDUM No. # | ДОДАТКОВА УГОДА № #',
  },
  {
    Party: 'Acme',
    Type: 'Appendix-#',
    Words: '7/2025; APPENDIX No. # | ДОДАТОК № # до',
  },
  {
    Expected: 'monthly, optional',
    Party: 'Acme',
    Type: 'Act-#',
    Words: '7/2025; LICENSE RIGHTS No. # | АКТ № #',
  },
  {
    Party: 'Acme',
    Type: 'Acceptance-Certificate',
    Words: '7/2025; ACCEPTANCE AND TRANSFER | АКТ ПРИЙМАННЯ',
  },
  {
    Party: 'Acme',
    Type: 'License-Agreement',
    Words: '7/2025; LICENSE AGREEMENT',
  },
  {
    Expected: 'yearly by 1 April',
    Party: 'Tax-Abroad',
    Type: 'Nonresident-Tax',
    Words: 'CERTIFICATE; tax withheld from a non-resident',
  },
].map(ruleOf);

export const SAMPLE_RULE_CELLS: readonly (readonly string[])[] = [
  RULE_COLUMNS,
  ...SAMPLE_RULES.map((rule) =>
    RULE_COLUMNS.map((column) => (column === 'Status' ? '' : rule[column])),
  ),
];

export const SAMPLE_SETTINGS: Profile = {
  ...parseSettings(SAMPLE_ENVIRONMENT),
  ...parseRules(SAMPLE_RULES, new Set()).rules,
};

export const SETTINGS_WITHOUT_CLIENT: Profile = {
  ...parseSettings(SAMPLE_ENVIRONMENT),
  ...NO_RULES,
};
