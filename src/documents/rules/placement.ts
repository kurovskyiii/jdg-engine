import { yearOf } from '../../calendar/month.ts';
import type { Placement, Section } from '../document-rule.ts';

const MONTH = /^20\d\d-\d\d$/;

export const placeInPeriod =
  (section: Section) =>
  ({ date, period }: Placement): string => {
    const [year, month] = (period !== undefined && MONTH.test(period) ? period : date).split('-');
    return `Periods/${year}/${month}/${section}`;
  };

export const placeInYear = ({ date, period }: Placement): string =>
  `Periods/${period ?? yearOf(date)}/Annual`;

export const placeInFolder = (path: string) => (): string => path;
