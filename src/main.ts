import { fileInbox } from './entrypoints/file-inbox.ts';
import { forgetTrashedFiles, runAnnualCheck, runMonthlyCheck } from './entrypoints/run-checks.ts';
import { setUpArchive } from './entrypoints/set-up-archive.ts';
import { rebuildStaleTriggers } from './integrations/schedule-triggers.ts';
import type { Settings } from './settings/settings.ts';
import { parseSettings } from './settings/settings.ts';

declare const JDG_ENV: Readonly<Record<string, string>>;

const LOCK_WAIT_MS = 1000;

const settings = (): Settings => parseSettings(JDG_ENV);

/** Run once from the editor: creates the folders, the JDG Index spreadsheet and the triggers. */
export function setup(): void {
  setUpArchive(settings());
}

/** Every 15 minutes: files the documents dropped into _Inbox. */
export function processInbox(): void {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) {
    return;
  }
  try {
    fileInbox(settings());
  } finally {
    lock.releaseLock();
  }
}

/** On the 21st: the Monthly and Summary sheets, the integrity of every file, an e-mail. */
export function monthlyCheck(): void {
  runMonthlyCheck(settings());
}

/** On the 22nd: the Annual sheet, and an e-mail when a year-end document is overdue. */
export function annualCheck(): void {
  runAnnualCheck(settings());
}

/** Run from the editor after deleting files in Drive on purpose: stops reporting them as missing. */
export function forgetTrashed(): void {
  forgetTrashedFiles(settings());
}

/** Every hour: rebuilds the triggers when they differ from the schedule in the code. */
export function syncTriggers(): void {
  if (rebuildStaleTriggers(settings())) {
    Logger.log('Triggers rebuilt from the schedule.');
  }
}
