import type { HealthBase } from './health-base.ts';
import type { Status } from './status.ts';

export interface MonthFigures {
  readonly diffPct: number | undefined;
  readonly dra: number;
  readonly fee: number;
  readonly hasDra: boolean;
  readonly hasUpp: boolean;
  readonly health: HealthBase;
  readonly invoiced: number;
  readonly isHoliday: boolean;
  readonly month: string;
  readonly offset: number;
  readonly period: string;
  readonly pit5: number;
  readonly pitPaid: number;
  readonly received: number;
  readonly zusPaid: number;
}

export interface MonthStatuses {
  readonly diff: Status;
  readonly dra: Status;
  readonly health: Status;
  readonly invoice: Status;
  readonly offset: Status;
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
