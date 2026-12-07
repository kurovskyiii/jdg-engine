import { SettingsError } from './settings-error.ts';

export interface Counterparty {
  readonly party: string;
  readonly pattern: RegExp;
}

export interface Client {
  readonly contract: RegExp | undefined;
  readonly expectedDiffPct: number;
  readonly name: string;
  readonly pattern: RegExp;
  readonly taxCertificate: boolean;
  readonly tolerancePct: number;
}

export interface Owner {
  readonly nip: string;
  readonly surname: string;
}

export interface Settings {
  readonly client: Client | undefined;
  readonly emailReports: boolean;
  readonly firstMonth: string;
  readonly owner: Owner;
  readonly rootFolder: string;
  readonly timeZone: string;
  readonly vendors: readonly Counterparty[];
}

export type Environment = Readonly<Record<string, string | undefined>>;

const NIP = /^\d{10}$/u;
const MONTH = /^20\d\d-(?:0[1-9]|1[0-2])$/u;
const DEFAULT_TOLERANCE_PCT = 0.2;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/gu;

const escapeRegex = (text: string): string => text.replace(REGEX_SPECIAL, '\\$&');

const valueOr = (env: Environment, key: string, fallback: string): string => {
  const value = env[key];
  return value === undefined || value === '' ? fallback : value;
};

function compile(source: string, label: string, problems: string[]): RegExp {
  try {
    return new RegExp(source, 'i');
  } catch {
    problems.push(`${label} is not a valid regex`);
    return /$^/u;
  }
}

function parseVendors(list: string, problems: string[]): Counterparty[] {
  return list
    .split(';')
    .map((item) => item.trim())
    .filter((item) => item !== '')
    .map((item) => {
      const [party = '', ...pattern] = item.split('=');
      if (party.trim() === '' || pattern.length === 0) {
        problems.push(`JDG_VENDORS: "${item}" is not Party=regex`);
      }
      return {
        party: party.trim(),
        pattern: compile(pattern.join('='), `JDG_VENDORS: "${item}"`, problems),
      };
    });
}

function parseClient(env: Environment, problems: string[]): Client | undefined {
  const name = env.JDG_CLIENT_NAME;
  if (name === undefined || name === '') {
    return undefined;
  }
  const contract = env.JDG_CLIENT_CONTRACT;
  return {
    contract: contract ? new RegExp(escapeRegex(contract)) : undefined,
    expectedDiffPct: Number(valueOr(env, 'JDG_CLIENT_PAYMENT_DIFF_PCT', '0')),
    name,
    pattern: compile(
      valueOr(env, 'JDG_CLIENT_PATTERN', escapeRegex(name)),
      'JDG_CLIENT_PATTERN',
      problems,
    ),
    taxCertificate: env.JDG_CLIENT_TAX_CERTIFICATE === 'true',
    tolerancePct: Number(
      valueOr(env, 'JDG_CLIENT_PAYMENT_TOLERANCE_PCT', String(DEFAULT_TOLERANCE_PCT)),
    ),
  };
}

const REQUIRED: ReadonlyMap<string, RegExp> = new Map([
  [
    'JDG_OWNER_NIP',
    NIP,
  ],
  [
    'JDG_OWNER_SURNAME',
    /\S/,
  ],
  [
    'JDG_FIRST_MONTH',
    MONTH,
  ],
]);

const findMissing = (env: Environment): string[] =>
  [
    ...REQUIRED,
  ]
    .filter(([key, format]) => !format.test(env[key] ?? ''))
    .map(([key]) => `${key} is missing or invalid`);

/**
 * The settings of one archive, from its JDG_* variables.
 *
 * @throws {SettingsError} naming every missing or invalid variable.
 */
export function parseSettings(env: Environment): Settings {
  const problems = findMissing(env);
  const client = parseClient(env, problems);
  const vendors = parseVendors(valueOr(env, 'JDG_VENDORS', ''), problems);
  if (problems.length > 0) {
    throw new SettingsError(problems);
  }
  return {
    client,
    emailReports: env.JDG_EMAIL_REPORTS !== 'false',
    firstMonth: valueOr(env, 'JDG_FIRST_MONTH', ''),
    owner: {
      nip: valueOr(env, 'JDG_OWNER_NIP', ''),
      surname: valueOr(env, 'JDG_OWNER_SURNAME', ''),
    },
    rootFolder: valueOr(env, 'JDG_ROOT_FOLDER', 'JDG'),
    timeZone: valueOr(env, 'JDG_TIME_ZONE', 'Europe/Warsaw'),
    vendors: client
      ? [
          ...vendors,
          {
            party: client.name,
            pattern: client.pattern,
          },
        ]
      : vendors,
  };
}
