import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { readSettings } from '../../scripts/build.mjs';

const envFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jdg-')), '.env');
fs.writeFileSync(envFile, 'JDG_OWNER_NIP=1234567890\nJDG_OWNER_SURNAME=KOWALSKI\nJDG_FIRST_MONTH=2025-01\nJDG_TIME_ZONE=Europe/Warsaw\n');

describe('settings', () => {
  test('a variable wins over the env file', () => {
    assert.equal(readSettings(envFile, { JDG_FIRST_MONTH: '2026-03' }).JDG_FIRST_MONTH, '2026-03');
  });

  test('an unset variable, empty in CI, keeps the env file value', () => {
    assert.equal(readSettings(envFile, { JDG_TIME_ZONE: '' }).JDG_TIME_ZONE, 'Europe/Warsaw');
  });

  test('incomplete settings are rejected', () => {
    assert.throws(() => readSettings('/nonexistent', {}), /JDG_OWNER_NIP is missing/);
  });
});
