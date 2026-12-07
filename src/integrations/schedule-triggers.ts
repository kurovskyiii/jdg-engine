import type { ScheduledRun } from '../schedule/trigger-schedule.ts';
import {
  checkScheduleIsCurrent,
  fingerprintOf,
  TRIGGER_SCHEDULE,
} from '../schedule/trigger-schedule.ts';
import type { Settings } from '../settings/settings.ts';

const FINGERPRINT = 'TRIGGER_SCHEDULE';

function createTrigger({ entryPoint, timing }: ScheduledRun, timeZone: string): void {
  const builder = ScriptApp.newTrigger(entryPoint).timeBased();
  if ('everyMinutes' in timing) {
    builder.everyMinutes(timing.everyMinutes).create();
  } else if ('everyHours' in timing) {
    builder.everyHours(timing.everyHours).create();
  } else {
    builder.onMonthDay(timing.monthDay).atHour(timing.atHour).inTimezone(timeZone).create();
  }
}

// Why: a trigger shows its function but not its timing, so the triggers are rebuilt whole whenever
// they or the fingerprint of the schedule they were made with differ from the code.
export function rebuildStaleTriggers({ timeZone }: Settings): boolean {
  const properties = PropertiesService.getScriptProperties();
  const triggers = ScriptApp.getProjectTriggers();
  const isCurrent = checkScheduleIsCurrent(
    {
      entryPoints: triggers.map((trigger) => trigger.getHandlerFunction()),
      fingerprint: properties.getProperty(FINGERPRINT) ?? undefined,
    },
    {
      schedule: TRIGGER_SCHEDULE,
      timeZone,
    },
  );
  if (isCurrent) {
    return false;
  }
  for (const trigger of triggers) {
    ScriptApp.deleteTrigger(trigger);
  }
  for (const run of TRIGGER_SCHEDULE) {
    createTrigger(run, timeZone);
  }
  properties.setProperty(FINGERPRINT, fingerprintOf(TRIGGER_SCHEDULE, timeZone));
  return true;
}
