import { describe, expect, it } from 'bun:test';

import { parseSettings } from '../settings.ts';
import { SettingsError } from '../settings-error.ts';
import { environmentOf, SAMPLE_ENTRIES } from './settings.fixtures.ts';

describe('parseSettings', () => {
  it('fills the defaults when optional variables are missing or empty', () => {
    expect(
      parseSettings(
        environmentOf([
          ...SAMPLE_ENTRIES,
          [
            'JDG_ROOT_FOLDER',
            '',
          ],
        ]),
      ),
    ).toEqual({
      emailReports: true,
      firstMonth: '2026-01',
      owner: {
        nip: '1234567890',
        surname: 'KOWALSKI',
      },
      rootFolder: 'JDG',
      timeZone: 'Europe/Warsaw',
    });
  });

  it('turns the reports off only when told to', () => {
    expect(
      parseSettings(
        environmentOf([
          ...SAMPLE_ENTRIES,
          [
            'JDG_EMAIL_REPORTS',
            'false',
          ],
        ]),
      ).emailReports,
    ).toBe(false);
  });

  it('names every missing or invalid variable at once', () => {
    const parse = () =>
      parseSettings(
        environmentOf([
          [
            'JDG_FIRST_MONTH',
            '2026-13',
          ],
        ]),
      );

    expect(parse).toThrow(SettingsError);
    expect(parse).toThrow(
      'Settings: JDG_OWNER_NIP is missing or invalid; JDG_OWNER_SURNAME is missing or invalid; ' +
        'JDG_FIRST_MONTH is missing or invalid',
    );
  });
});
