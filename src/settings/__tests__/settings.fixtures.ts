import type { Environment, Settings } from '../settings.ts';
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
    'JDG_CLIENT_CONTRACT',
    '7/2025',
  ],
  [
    'JDG_CLIENT_NAME',
    'Acme',
  ],
  [
    'JDG_CLIENT_PATTERN',
    'Acme Ltd',
  ],
  [
    'JDG_CLIENT_PAYMENT_DIFF_PCT',
    '-10',
  ],
  [
    'JDG_CLIENT_TAX_CERTIFICATE',
    'true',
  ],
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
  [
    'JDG_VENDORS',
    String.raw`Office=Virtual Office Sp\. z o\.o\.;InFakt=INFAKT Sp\. z o\.o\.;FlexiSpot=Flexispot`,
  ],
];

export const SAMPLE_ENVIRONMENT: Readonly<Record<string, string>> =
  Object.fromEntries(SAMPLE_ENTRIES);

export const SAMPLE_SETTINGS: Settings = parseSettings(SAMPLE_ENVIRONMENT);

export const SETTINGS_WITHOUT_CLIENT: Settings = parseSettings(
  environmentOf([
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
  ]),
);
