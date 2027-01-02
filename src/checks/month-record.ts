import type { Section } from '../archive/section.ts';
import type { Status } from '../archive/status.ts';
import type { LedgerMonth } from '../ledger/build-ledger.ts';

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

// Why: a month only shows what the ledgers and the expectations say of it and holds no rule of its
// own.
export interface MonthRecord {
  readonly issues: readonly string[];
  readonly ledgers: Readonly<Record<Section, LedgerMonth>>;
  readonly links: DocumentLinks;
  readonly month: string;
  // Why: the month whose contributions and tax are declared and paid in this one.
  readonly period: string;
  readonly statuses: MonthStatuses;
}
