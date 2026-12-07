import type { Settings } from '../settings/settings.ts';

const INBOX_MINUTES = 15;
const MONTHLY_DAY = 21;
const ANNUAL_DAY = 22;
const CHECK_HOUR = 9;

export enum EntryPoint {
  ProcessInbox = 'processInbox',
  MonthlyCheck = 'monthlyCheck',
  AnnualCheck = 'annualCheck',
}

export function scheduleTriggers({ timeZone }: Settings): void {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    ScriptApp.deleteTrigger(trigger);
  }
  ScriptApp.newTrigger(EntryPoint.ProcessInbox).timeBased().everyMinutes(INBOX_MINUTES).create();
  ScriptApp.newTrigger(EntryPoint.MonthlyCheck)
    .timeBased()
    .onMonthDay(MONTHLY_DAY)
    .atHour(CHECK_HOUR)
    .inTimezone(timeZone)
    .create();
  ScriptApp.newTrigger(EntryPoint.AnnualCheck)
    .timeBased()
    .onMonthDay(ANNUAL_DAY)
    .atHour(CHECK_HOUR)
    .inTimezone(timeZone)
    .create();
}
