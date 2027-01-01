import { monthOf, nextMonth } from '../calendar/month.ts';

export enum Section {
  Zus = 'ZUS',
  Pit = 'PIT',
  Income = 'Income',
  Expenses = 'Expenses',
}

const SECTIONS: readonly Section[] = Object.values(Section);
const PERIOD_FOLDER = /^Periods\/(\d{4})\/(\d\d)\/([^/]+)$/;

export interface PeriodFolder {
  readonly month: string;
  readonly section: Section;
}

export const periodFolder = ({ month, section }: PeriodFolder): string =>
  `Periods/${monthOf(month).replace('-', '/')}/${section}`;

export const yearFolder = (year: string): string => `Periods/${year}/Annual`;

export function readPeriodFolder(folder: string): PeriodFolder | undefined {
  const [, year, month, name] = PERIOD_FOLDER.exec(folder) ?? [];
  const section = SECTIONS.find((candidate) => candidate === name);
  return section
    ? {
        month: `${year}-${month}`,
        section,
      }
    : undefined;
}

// Why: the contributions and the tax of a month are declared and paid in the next one, so that is the
// month they are checked in.
export const monthChecked = ({ month, section }: PeriodFolder): string =>
  section === Section.Zus || section === Section.Pit ? nextMonth(month) : month;
