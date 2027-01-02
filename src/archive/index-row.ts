import type { Figures } from './figures.ts';

export interface IndexRow {
  readonly amount: number | undefined;
  readonly currency: string;
  readonly data: Figures | undefined;
  readonly date: string;
  readonly docType: string;
  readonly due: string;
  readonly fileId: string;
  readonly fileName: string;
  readonly folder: string;
  readonly group: string;
  readonly party: string;
  readonly period: string;
  readonly sha256: string;
  readonly status: string;
}

// Why: a known difference is a sum or a share of the invoice, of one month or of every month from the
// one it began in, such as a tax withheld abroad.
export interface Adjustment {
  readonly amount: number;
  readonly isShare: boolean;
  readonly isStanding: boolean;
  readonly month: string;
  readonly party: string;
}
