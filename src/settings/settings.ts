import { SettingsError } from './settings-error.ts';

export interface Owner {
  readonly nip: string;
  readonly surname: string;
}

export interface Settings {
  readonly emailReports: boolean;
  readonly firstMonth: string;
  readonly owner: Owner;
  readonly rootFolder: string;
  readonly timeZone: string;
}

export type Environment = Readonly<Record<string, string | undefined>>;

const NIP = /^\d{10}$/u;
const MONTH = /^20\d\d-(?:0[1-9]|1[0-2])$/u;

const valueOr = (env: Environment, key: string, fallback: string): string => {
  const value = env[key];
  return value === undefined || value === '' ? fallback : value;
};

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
  if (problems.length > 0) {
    throw new SettingsError(problems);
  }
  return {
    emailReports: env.JDG_EMAIL_REPORTS !== 'false',
    firstMonth: valueOr(env, 'JDG_FIRST_MONTH', ''),
    owner: {
      nip: valueOr(env, 'JDG_OWNER_NIP', ''),
      surname: valueOr(env, 'JDG_OWNER_SURNAME', ''),
    },
    rootFolder: valueOr(env, 'JDG_ROOT_FOLDER', 'JDG'),
    timeZone: valueOr(env, 'JDG_TIME_ZONE', 'Europe/Warsaw'),
  };
}
