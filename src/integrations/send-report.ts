import type { Report } from '../checks/report.ts';

export const sendReport = ({ subject, body }: Report): void => {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), subject, body);
};

export const sheetLink = (book: GoogleAppsScript.Spreadsheet.Spreadsheet, name: string): string =>
  `${book.getUrl()}#gid=${book.getSheetByName(name)?.getSheetId() ?? ''}`;
