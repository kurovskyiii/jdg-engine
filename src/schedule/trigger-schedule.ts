export enum EntryPoint {
  ProcessInbox = 'processInbox',
  MonthlyCheck = 'monthlyCheck',
  AnnualCheck = 'annualCheck',
  SyncTriggers = 'syncTriggers',
}

export type Timing =
  | {
      readonly everyHours: number;
    }
  | {
      readonly everyMinutes: number;
    }
  | {
      readonly atHour: number;
      readonly monthDay: number;
    };

export interface ScheduledRun {
  readonly entryPoint: EntryPoint;
  readonly timing: Timing;
}

const INBOX_MINUTES = 15;
const SYNC_HOURS = 1;
const MONTHLY_DAY = 21;
const ANNUAL_DAY = 22;
const CHECK_HOUR = 9;

export const TRIGGER_SCHEDULE: readonly ScheduledRun[] = [
  {
    entryPoint: EntryPoint.ProcessInbox,
    timing: {
      everyMinutes: INBOX_MINUTES,
    },
  },
  {
    entryPoint: EntryPoint.MonthlyCheck,
    timing: {
      atHour: CHECK_HOUR,
      monthDay: MONTHLY_DAY,
    },
  },
  {
    entryPoint: EntryPoint.AnnualCheck,
    timing: {
      atHour: CHECK_HOUR,
      monthDay: ANNUAL_DAY,
    },
  },
  {
    entryPoint: EntryPoint.SyncTriggers,
    timing: {
      everyHours: SYNC_HOURS,
    },
  },
];

// Why: a trigger tells its function but not its timing, so the timing the triggers were made with is
// kept beside them as this fingerprint.
export const fingerprintOf = (schedule: readonly ScheduledRun[], timeZone: string): string =>
  JSON.stringify({
    schedule,
    timeZone,
  });

export interface ProjectTriggers {
  readonly entryPoints: readonly string[];
  readonly fingerprint: string | undefined;
}

export function checkScheduleIsCurrent(
  { entryPoints, fingerprint }: ProjectTriggers,
  expected: {
    readonly schedule: readonly ScheduledRun[];
    readonly timeZone: string;
  },
): boolean {
  const wanted = expected.schedule.map(({ entryPoint }) => entryPoint).sort();
  const present = [
    ...entryPoints,
  ].sort();
  return (
    fingerprint === fingerprintOf(expected.schedule, expected.timeZone) &&
    present.length === wanted.length &&
    present.every((entryPoint, index) => entryPoint === wanted[index])
  );
}
