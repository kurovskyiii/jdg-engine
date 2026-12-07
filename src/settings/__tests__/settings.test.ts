import { describe, expect, it } from 'bun:test';

import { parseSettings } from '../settings.ts';
import { SettingsError } from '../settings-error.ts';
import {
  environmentOf,
  SAMPLE_ENTRIES,
  SAMPLE_SETTINGS,
  SETTINGS_WITHOUT_CLIENT,
} from './settings.fixtures.ts';

describe('parseSettings', () => {
  it('reads the owner, the client and the vendors with the client last', () => {
    expect(SAMPLE_SETTINGS.owner).toEqual({
      nip: '1234567890',
      surname: 'KOWALSKI',
    });
    expect(SAMPLE_SETTINGS.client?.expectedDiffPct).toBe(-10);
    expect(SAMPLE_SETTINGS.client?.contract?.test('No. 7/2025')).toBe(true);
    expect(SAMPLE_SETTINGS.vendors.map(({ party }) => party)).toEqual([
      'Office',
      'InFakt',
      'FlexiSpot',
      'Acme',
    ]);
  });

  it('fills the defaults when optional variables are missing or empty', () => {
    const settings = parseSettings(
      environmentOf([
        ...SAMPLE_ENTRIES,
        [
          'JDG_ROOT_FOLDER',
          '',
        ],
        [
          'JDG_CLIENT_PATTERN',
          '',
        ],
      ]),
    );

    expect(settings.rootFolder).toBe('JDG');
    expect(settings.timeZone).toBe('Europe/Warsaw');
    expect(settings.emailReports).toBe(true);
    expect(settings.client?.tolerancePct).toBe(0.2);
    expect(settings.client?.pattern.test('ACME')).toBe(true);
  });

  it('leaves the client out when no client is named', () => {
    expect(SETTINGS_WITHOUT_CLIENT.client).toBeUndefined();
    expect(SETTINGS_WITHOUT_CLIENT.vendors).toEqual([]);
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
            'JDG_CLIENT_NAME',
            'Acme',
          ],
          [
            'JDG_CLIENT_PATTERN',
            '(',
          ],
          [
            'JDG_FIRST_MONTH',
            '2026-13',
          ],
          [
            'JDG_VENDORS',
            'Nobody;Bad=(',
          ],
        ]),
      );

    expect(parse).toThrow(SettingsError);
    expect(parse).toThrow(
      'Settings: JDG_OWNER_NIP is missing or invalid; JDG_OWNER_SURNAME is missing or invalid; ' +
        'JDG_FIRST_MONTH is missing or invalid; JDG_CLIENT_PATTERN is not a valid regex; ' +
        'JDG_VENDORS: "Nobody" is not Party=regex; JDG_VENDORS: "Bad=(" is not a valid regex',
    );
  });
});
