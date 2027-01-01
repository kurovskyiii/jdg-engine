import type { IndexRow } from '../index-row.ts';

export const rowOf = (fields: Partial<IndexRow>): IndexRow => ({
  amount: undefined,
  currency: 'PLN',
  data: undefined,
  date: '',
  docType: '',
  due: '',
  fileId: '',
  fileName: 'file.pdf',
  folder: '',
  group: '',
  party: '',
  period: '',
  sha256: '',
  status: 'filed',
  ...fields,
});

export const FEBRUARY: readonly IndexRow[] = [
  rowOf({
    amount: 10_000,
    date: '2026-02-01',
    docType: 'Invoice',
    folder: 'Periods/2026/02/Income',
    party: 'Acme',
  }),
  rowOf({
    amount: 10_000,
    date: '2026-02-15',
    docType: 'Payment',
    folder: 'Periods/2026/02/Income',
    party: 'Acme',
  }),
  rowOf({
    date: '2026-02-28',
    docType: 'Act-04',
    fileId: 'act-file',
    party: 'Acme',
  }),
  rowOf({
    amount: 1000,
    data: {
      health: 900,
      healthBase: 10_000,
      total: 1000,
    },
    docType: 'DRA',
    folder: 'Periods/2026/01/ZUS',
    fileName: 'x_DRA_for-2026-01.xml',
    party: 'ZUS',
    period: '2026-01',
  }),
  rowOf({
    docType: 'DRA',
    folder: 'Periods/2026/01/ZUS',
    fileName: 'x_DRA_for-2026-01_UPP.pdf',
    party: 'ZUS',
    period: '2026-01',
  }),
  rowOf({
    amount: -1000,
    docType: 'Payment',
    folder: 'Periods/2026/01/ZUS',
    party: 'ZUS',
    period: '2026-01',
  }),
  rowOf({
    amount: 1000,
    docType: 'PIT-5',
    folder: 'Periods/2026/01/PIT',
    party: 'US',
    period: '2026-01',
  }),
  rowOf({
    amount: -1000,
    docType: 'PIT-Payment',
    folder: 'Periods/2026/01/PIT',
    party: 'US',
    period: '2026-01',
  }),
];
