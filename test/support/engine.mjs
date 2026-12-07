// The engine's pure modules in a fresh context, with the given settings as ENV.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = path.resolve(import.meta.dirname, '../../src');

export function loadEngine(env) {
  const ctx = vm.createContext({ console, ENV: env });
  for (const file of fs
    .readdirSync(SRC)
    .filter(f => f.endsWith('.js'))
    .sort()) {
    vm.runInContext(fs.readFileSync(path.join(SRC, file), 'utf8'), ctx, { filename: file });
  }
  const get = name => vm.runInContext(name, ctx);
  return Object.fromEntries(['CONFIG', 'Text', 'Month', 'Rules', 'Classifier', 'Planner', 'Checks'].map(n => [n, get(n)]));
}

/** A value from the engine's context as a plain value of this one (arrays and objects of another realm do not deep-equal). */
export const plain = v => JSON.parse(JSON.stringify(v));

export const SAMPLE_ENV = {
  JDG_OWNER_NIP: '1234567890',
  JDG_OWNER_SURNAME: 'KOWALSKI',
  JDG_FIRST_MONTH: '2026-01',
  JDG_CLIENT_NAME: 'Acme',
  JDG_CLIENT_PATTERN: 'Acme Ltd',
  JDG_CLIENT_CONTRACT: '7/2025',
  JDG_CLIENT_PAYMENT_DIFF_PCT: '-10',
  JDG_CLIENT_TAX_CERTIFICATE: 'true',
  JDG_VENDORS: 'Office=Virtual Office Sp\\. z o\\.o\\.;InFakt=INFAKT Sp\\. z o\\.o\\.',
};
