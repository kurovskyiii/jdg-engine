import { yearOf } from '../../calendar/month.ts';
import type { Placement } from '../document-rule.ts';
import { Section } from '../document-rule.ts';

const MONTH = /^20\d\d-\d\d$/;
const YEAR = /^20\d\d$/;

export const placeInPeriod =
  (section: Section) =>
  ({ date, period }: Placement): string => {
    const [year, month] = (period !== undefined && MONTH.test(period) ? period : date).split('-');
    return `Periods/${year}/${month}/${section}`;
  };

export const placeInYear = ({ date, period }: Placement): string =>
  `Periods/${period ?? yearOf(date)}/Annual`;

// Why: the tax of a whole year is paid once the year is closed and stands beside its PIT-36.
export const placeBySection = (found: Placement): string =>
  YEAR.test(found.period ?? '')
    ? placeInYear(found)
    : placeInPeriod(found.section ?? Section.Expenses)(found);

export const placeInFolder = (path: string) => (): string => path;
