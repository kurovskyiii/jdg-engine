import type { Figures } from '../documents/figures.ts';

export interface IndexRow {
  readonly amount: number | undefined;
  readonly data: Figures | undefined;
  readonly date: string;
  readonly docType: string;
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

export const checkIsConfirmationOrCopy = ({ fileName }: Pick<IndexRow, 'fileName'>): boolean =>
  /_UP[OP]|InFakt-Copy/.test(fileName);

export const checkIsCorrection = ({ fileName }: Pick<IndexRow, 'fileName'>): boolean =>
  /Correction/.test(fileName);
