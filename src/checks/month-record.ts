import type { Unchecked } from './find-unchecked.ts';
import type { HealthBase } from './health-base.ts';
import type { MonthExpenses } from './match-expenses.ts';
import type { Status } from './status.ts';

export type DocumentKey =
  | 'dra'
  | 'invoice'
  | 'papers'
  | 'pit5'
  | 'pitPaid'
  | 'received'
  | 'upp'
  | 'zus';

export type DocumentLinks = Readonly<Partial<Record<DocumentKey, string>>>;

export interface MonthFigures {
  readonly diffPct: number | undefined;
  readonly dra: number;
  readonly expenses: MonthExpenses;
  readonly fee: number;
  readonly hasDra: boolean;
  readonly hasUpp: boolean;
  readonly health: HealthBase;
  readonly invoiced: number;
  readonly isHoliday: boolean;
  readonly links: DocumentLinks;
  readonly month: string;
  readonly offset: number;
  // Why: the types of the owner's own monthly papers the month has.
  readonly papers: readonly string[];
  readonly period: string;
  readonly pit5: number;
  readonly pitPaid: number;
  readonly received: number;
  readonly unchecked: Unchecked;
  readonly zusPaid: number;
}

export interface MonthStatuses {
  readonly diff: Status;
  readonly dra: Status;
  readonly expenses: Status;
  readonly health: Status;
  readonly invoice: Status;
  readonly offset: Status;
  readonly papers: Status;
  readonly pit: Status;
  readonly received: Status;
  readonly status: Status;
  readonly upp: Status;
  readonly zus: Status;
}

export interface MonthRecord extends MonthFigures {
  readonly issues: readonly string[];
  readonly statuses: MonthStatuses;
}
