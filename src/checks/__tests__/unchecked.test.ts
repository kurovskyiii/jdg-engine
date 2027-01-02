import { describe, expect, it } from 'bun:test';

import { FEBRUARY, rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { Status } from '../../archive/status.ts';
import { joinInvoiceCopies } from '../../ledger/invoice-copies.ts';
import type { MonthRecord } from '../month-record.ts';
import { judgedMonth } from './month-record.fixtures.ts';

const february = (rows: readonly IndexRow[]): MonthRecord => judgedMonth('2026-02', rows);

const invoice = (fields: Partial<IndexRow>): IndexRow =>
  rowOf({
    amount: 100,
    date: '2026-02-10',
    docType: 'Invoice',
    folder: 'Periods/2026/02/Expenses',
    party: 'Shop',
    ...fields,
  });

describe('a file with a field to check', () => {
  it('turns its month yellow and names the file', () => {
    const record = february([
      ...FEBRUARY,
      rowOf({
        docType: 'RWS-Decision',
        fileName: 'rws.pdf',
        folder: 'Periods/2026/01/ZUS',
        status: 'check',
      }),
    ]);

    expect(record.statuses.status).toBe(Status.Warn);
    expect(record.issues).toEqual([
      'check rws.pdf (Index)',
    ]);
  });

  it('turns the expenses yellow when it is one of them, and red when one is unpaid too', () => {
    const paid = [
      invoice({
        fileName: 'shop.pdf',
        status: 'check',
      }),
      invoice({
        amount: -100,
        docType: 'Payment',
      }),
    ];

    const record = february([
      ...FEBRUARY,
      ...paid,
    ]);
    expect(record.statuses.expenses).toBe(Status.Warn);
    expect(record.issues).toEqual([
      'check shop.pdf (Index)',
    ]);

    const unpaid = february([
      ...FEBRUARY,
      ...paid.slice(0, 1),
    ]);
    expect(unpaid.statuses.expenses).toBe(Status.Bad);
  });

  it('leaves the months alone when it lies outside them', () => {
    const record = february([
      ...FEBRUARY,
      rowOf({
        docType: 'Letter',
        folder: 'Company/ZUS',
        status: 'check',
      }),
    ]);

    expect(record.statuses.status).toBe(Status.Ok);
  });
});

describe('joinInvoiceCopies', () => {
  it('counts the PDF and the XML of one invoice once, with the amount of the XML', () => {
    const rows = joinInvoiceCopies([
      invoice({
        amount: undefined,
        fileName: 'a.pdf',
      }),
      invoice({
        fileName: 'a.xml',
      }),
    ]);

    expect(rows.map(({ fileName, amount }) => `${fileName} ${amount}`)).toEqual([
      'a.pdf 100',
    ]);
  });

  it('keeps an XML that has no PDF, and invoices that differ', () => {
    expect(
      joinInvoiceCopies([
        invoice({
          amount: 90,
          fileName: 'a.pdf',
        }),
        invoice({
          fileName: 'b.xml',
        }),
      ]),
    ).toHaveLength(2);
  });
});
