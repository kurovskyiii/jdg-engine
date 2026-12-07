/* Entry points: run from the editor or by the triggers created in setup(). */

function setup() {
  const root = Archive.root(true);
  for (const path of [FOLDER.unsorted, FOLDER.system]) Archive.folder(path, true);
  const book = Archive.indexBook();
  prepareIndexBook(book);
  scheduleTriggers();
  Logger.log('Ready. Root: %s  Index: %s', root.getUrl(), book.getUrl());
}

/** Every 15 minutes. */
function processInbox() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    Inbox.process();
  } finally {
    lock.releaseLock();
  }
}

/** On the 21st: each month up to the last one, integrity of every file, e-mail. */
function monthlyCheck() {
  const book = Archive.indexBook();
  const all = IndexStore.withFigures(IndexStore.rows());
  const lastMonth = Month.previous(today());
  const records = monthRecords(IndexStore.filed(all), lastMonth);
  const tracked = Checks.tracked(all);
  const integrity = Checks.integrity(tracked, Archive.checksums(tracked.map(r => String(r.fileId))));
  const unsorted = Archive.files(Archive.folder(FOLDER.unsorted)).length;

  Views.writeMonthly(book, records, { unsorted, integrity });
  Views.writeSummary(book, records);
  Views.formatIndex();
  Views.formatAdjustments();
  if (CONFIG.emailReports) {
    sendMail(Checks.monthlyReport({ records, month: lastMonth, unsorted, integrity, link: sheetLink(book, SHEET.monthly) }));
  }
}

/** On the 22nd: annual documents of every year. E-mails only when something is overdue. */
function annualCheck() {
  const book = Archive.indexBook();
  const filed = IndexStore.filed(IndexStore.withFigures(IndexStore.rows()));
  const date = today();
  const years = Checks.annual(filed, monthRecords(filed, Month.previous(date)), date);
  Views.writeAnnual(book, years);
  const report = Checks.annualReport({ years, link: sheetLink(book, SHEET.annual) });
  if (CONFIG.emailReports && report) sendMail(report);
}

/** After deleting files in Drive on purpose: stop reporting them as missing. */
function forgetTrashed() {
  const count = IndexStore.markTrashed();
  Views.formatIndex();
  Logger.log('Marked %s trashed files as deleted.', count);
}

const today = () => Utilities.formatDate(new Date(), CONFIG.timeZone, 'yyyy-MM-dd');

const monthRecords = (filed, lastMonth) => Checks.monthly(filed, IndexStore.adjustments(), Month.range(CONFIG.firstMonth, lastMonth));

const sheetLink = (book, name) => `${book.getUrl()}#gid=${book.getSheetByName(name).getSheetId()}`;

const sendMail = ({ subject, body }) => MailApp.sendEmail(Session.getEffectiveUser().getEmail(), subject, body);

const prepareIndexBook = book => {
  const headers = {
    [SHEET.index]: INDEX_COLUMNS,
    [SHEET.log]: ['time', 'action', 'from', 'to', 'notes'],
    [SHEET.adjustments]: ['period', 'party', 'type', 'amount', 'comment', 'document link'],
  };
  Object.values(SHEET).forEach(name => {
    const sh = book.getSheetByName(name) || book.insertSheet(name);
    if (headers[name] && sh.getLastRow() === 0) {
      sh.appendRow(headers[name]);
      sh.setFrozenRows(1);
    }
  });
  for (const sh of book.getSheets().filter(sh => /^(Sheet|Лист|Arkusz)1$/.test(sh.getName()))) book.deleteSheet(sh);
  book.getSheetByName(SHEET.index).getRange('C:C').setNumberFormat('@');
  book.getSheetByName(SHEET.log).getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
  book.setSpreadsheetLocale('en_GB');
  book.setSpreadsheetTimeZone(CONFIG.timeZone);
};

const scheduleTriggers = () => {
  for (const trigger of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(trigger);
  ScriptApp.newTrigger('processInbox').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('monthlyCheck').timeBased().onMonthDay(21).atHour(9).inTimezone(CONFIG.timeZone).create();
  ScriptApp.newTrigger('annualCheck').timeBased().onMonthDay(22).atHour(9).inTimezone(CONFIG.timeZone).create();
};
