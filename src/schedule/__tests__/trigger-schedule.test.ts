import { describe, expect, it } from 'bun:test';

import {
  checkScheduleIsCurrent,
  EntryPoint,
  fingerprintOf,
  TRIGGER_SCHEDULE,
} from '../trigger-schedule.ts';

const ZONE = 'Europe/Warsaw';
const EXPECTED = {
  schedule: TRIGGER_SCHEDULE,
  timeZone: ZONE,
};
const ALL = TRIGGER_SCHEDULE.map(({ entryPoint }) => entryPoint);

describe('checkScheduleIsCurrent', () => {
  it('accepts the triggers made from this schedule in any order', () => {
    expect(
      checkScheduleIsCurrent(
        {
          entryPoints: [
            ...ALL,
          ].reverse(),
          fingerprint: fingerprintOf(TRIGGER_SCHEDULE, ZONE),
        },
        EXPECTED,
      ),
    ).toBe(true);
  });

  it('rejects triggers made before the schedule or the time zone changed', () => {
    expect(
      checkScheduleIsCurrent(
        {
          entryPoints: ALL,
          fingerprint: undefined,
        },
        EXPECTED,
      ),
    ).toBe(false);
    expect(
      checkScheduleIsCurrent(
        {
          entryPoints: ALL,
          fingerprint: fingerprintOf(TRIGGER_SCHEDULE, 'UTC'),
        },
        EXPECTED,
      ),
    ).toBe(false);
  });

  it('rejects a missing, an extra or a doubled trigger', () => {
    const fingerprint = fingerprintOf(TRIGGER_SCHEDULE, ZONE);

    expect(
      checkScheduleIsCurrent(
        {
          entryPoints: ALL.slice(1),
          fingerprint,
        },
        EXPECTED,
      ),
    ).toBe(false);
    expect(
      checkScheduleIsCurrent(
        {
          entryPoints: [
            ...ALL,
            'old',
          ],
          fingerprint,
        },
        EXPECTED,
      ),
    ).toBe(false);
    expect(
      checkScheduleIsCurrent(
        {
          entryPoints: [
            ...ALL.slice(1),
            EntryPoint.SyncTriggers,
          ],
          fingerprint,
        },
        EXPECTED,
      ),
    ).toBe(false);
  });
});
