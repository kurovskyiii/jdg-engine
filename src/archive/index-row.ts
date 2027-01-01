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

export interface Adjustment {
  readonly amount: number;
  readonly month: string;
  readonly party: string;
}
