import { describe, expect, it } from 'bun:test';

import type { IndexRow } from '../../archive/index-row.ts';
import { Section } from '../../archive/section.ts';
import { Status } from '../../archive/status.ts';
import { ledgerOf, paper } from './ledger.fixtures.ts';

const PERIOD = {
  date: '2026-02-10',
  party: 'ZUS',
  period: '2026-01',
} as const;
const dra = (amount: number | undefined, fields: Partial<IndexRow> = {}): IndexRow =>
  paper(
    'DRA',
    Section.Zus,
  )({
    ...PERIOD,
    fileName: 'x_DRA_for-2026-01.xml',
    ...fields,
    amount,
  });
const contribution = (amount: number): IndexRow =>
  paper(
    'Payment',
    Section.Zus,
    -1,
  )({
    ...PERIOD,
    amount,
  });
const tax = (docType: string, amount: number, fields: Partial<IndexRow> = {}): IndexRow =>
  paper(
    docType,
    Section.Pit,
    docType === 'PIT-5' ? 1 : -1,
  )({
    ...PERIOD,
    party: 'US',
    ...fields,
    amount,
  });

const zus = (...rows: readonly IndexRow[]) => ledgerOf(rows).month(Section.Zus, '2026-02');
const pit = (...rows: readonly IndexRow[]) => ledgerOf(rows).month(Section.Pit, '2026-02');

describe('the debt to ZUS', () => {
  it('is what the DRA declares, paid in the next month in one or more transfers', () => {
    expect(zus(dra(1000), contribution(1000))).toMatchObject({
      issues: [],
      owed: 1000,
      paid: 1000,
      status: Status.Ok,
    });
    expect(zus(dra(1000), contribution(600), contribution(400)).status).toBe(Status.Ok);
    expect(zus(dra(1000), contribution(1000), contribution(50)).issues).toEqual([
      'ZUS 1000.00 for 2026-01: paid 50.00 too much, if it has a reason, write it in Adjustments',
    ]);
  });

  it('is read from the figures of the DRA, then from its XML, then from any copy', () => {
    const figures = {
      health: 900,
      healthBase: 10_000,
      total: 1100,
    };
    const printed = dra(7, {
      fileName: 'x_DRA_for-2026-01.pdf',
    });

    expect(
      zus(
        dra(1000, {
          data: figures,
        }),
      ).owed,
    ).toBe(1100);
    expect(zus(dra(1000), printed).owed).toBe(1000);
    expect(zus(printed).owed).toBe(7);
    expect(zus(dra(undefined), contribution(5)).status).toBe(Status.Ok);
  });

  it('is nothing in a month free of contributions, and only the health one is left then', () => {
    expect(zus(dra(0)).status).toBe(Status.Ok);
    expect(zus(dra(432.54)).issues).toEqual([
      'no payment for ZUS 432.54 for 2026-01',
    ]);
  });

  it('grows with a correction that raises it, and keeps what was paid after one that lowers it', () => {
    const corrected = (amount: number): IndexRow =>
      dra(amount, {
        fileName: 'x_DRA_for-2026-01_Correction-02.xml',
      });

    expect(zus(dra(1000), corrected(1050), contribution(1000), contribution(50)).status).toBe(
      Status.Ok,
    );
    expect(zus(dra(1000), corrected(900), contribution(1000)).status).toBe(Status.Ok);
  });

  it('is not touched by money ZUS gives back for a year, which the cash shows', () => {
    const refund = paper(
      'Refund',
      Section.Zus,
    )({
      amount: 300,
      date: '2026-02-20',
      party: 'ZUS',
    });

    expect(zus(dra(1000), contribution(1000), refund)).toMatchObject({
      cash: 700,
      paid: 1000,
      status: Status.Ok,
    });
  });

  it('waits for its DRA, which is missed by itself', () => {
    expect(zus(contribution(1000))).toMatchObject({
      issues: [],
      owed: 0,
      paid: 1000,
      status: Status.Ok,
    });
  });
});

describe('the debt to the tax office', () => {
  it('is the last PIT-5 of the month', () => {
    expect(
      pit(
        tax('PIT-5', 900),
        tax('PIT-5', 1000, {
          date: '2026-02-12',
        }),
        tax('PIT-Payment', 1000),
      ),
    ).toMatchObject({
      owed: 1000,
      status: Status.Ok,
    });
    expect(pit(tax('PIT-5', 1000)).issues).toEqual([
      'no payment for US 1000.00 for 2026-01',
    ]);
  });

  it('is asked for when a month is paid without one, and not when a whole year is', () => {
    expect(pit(tax('PIT-Payment', 1000)).issues).toEqual([
      'no PIT-5 for the payment US 1000.00 (2026-02-10)',
    ]);
    expect(
      pit(
        tax('PIT-Payment', 1000, {
          folder: 'Periods/2025/Annual',
          period: '2025',
        }),
      ).status,
    ).toBe(Status.Ok);
  });
});
