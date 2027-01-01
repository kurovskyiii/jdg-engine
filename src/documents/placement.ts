import { periodFolder, Section, yearFolder } from '../archive/section.ts';
import { yearOf } from '../calendar/month.ts';
import type { Classification, Placement } from './document-kind.ts';

const MONTH = /^20\d\d-\d\d$/;
const YEAR = /^20\d\d$/;

export const placeInPeriod =
  (section: Section) =>
  ({ date, period }: Placement): string =>
    periodFolder({
      month: period !== undefined && MONTH.test(period) ? period : date,
      section,
    });

export const placeInYear = ({ date, period }: Placement): string =>
  yearFolder(period ?? yearOf(date));

// Why: the tax of a whole year is paid once the year is closed and stands beside its PIT-36.
export const placeBySection = (found: Placement): string =>
  YEAR.test(found.period ?? '')
    ? placeInYear(found)
    : placeInPeriod(found.section ?? Section.Expenses)(found);

export const placeInFolder = (path: string) => (): string => path;

export const placeOf = ({ form, kind }: Classification, found: Placement): string =>
  (form.place ?? kind.place)(found);
