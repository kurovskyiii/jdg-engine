import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { alignNames } from '../align-names.ts';

const expenses = 'Periods/2026/12/Expenses';
const purchase = (fields: Partial<IndexRow>): IndexRow =>
  rowOf({
    date: '2026-12-22',
    docType: 'Invoice',
    fileId: 'one',
    fileName: '2026-12-22_Shop_Invoice.pdf',
    folder: expenses,
    party: 'Shop',
    ...fields,
  });

const namesOf = (...rows: readonly IndexRow[]): string[] =>
  alignNames(rows).map(({ fileName, folder }) => `${folder}/${fileName}`);

describe('a name that follows the Index', () => {
  it('stays when it already says what the row says', () => {
    expect(
      namesOf(
        purchase({}),
        purchase({
          fileName: '2026-12-22_Shop_Invoice_2.pdf',
        }),
        purchase({
          docType: 'Payment',
          fileName: '2026-12-22_Shop_Payment_Verification.pdf',
        }),
        purchase({
          fileName: '2026-12-22_Shop_Invoice_7-12-2026.pdf',
          folder: 'Periods/2026/12/Income',
        }),
      ),
    ).toEqual([]);
  });

  it('loses the number of a purchase', () => {
    expect(
      namesOf(
        purchase({
          fileName: '2026-12-22_Shop_Invoice_FS-1-26.pdf',
        }),
      ),
    ).toEqual([
      `${expenses}/2026-12-22_Shop_Invoice.pdf`,
    ]);
  });

  it('takes the next free name when two documents come to share one', () => {
    expect(
      namesOf(
        purchase({}),
        purchase({
          fileId: 'two',
          fileName: '2026-12-22_Shop_Invoice_FS-2-26.pdf',
        }),
        purchase({
          fileId: 'three',
          fileName: '2026-12-22_Shop_Invoice_FS-3-26.pdf',
        }),
      ),
    ).toEqual([
      `${expenses}/2026-12-22_Shop_Invoice_2.pdf`,
      `${expenses}/2026-12-22_Shop_Invoice_3.pdf`,
    ]);
  });

  it('follows a party and a date the owner corrected, to another month too', () => {
    expect(
      namesOf(
        purchase({
          date: '2026-11-30',
          fileName: '2026-12-22_Unknown_Invoice_2.pdf',
        }),
      ),
    ).toEqual([
      'Periods/2026/11/Expenses/2026-11-30_Shop_Invoice.pdf',
    ]);
  });

  it('leaves alone what is elsewhere, deleted or not fully read', () => {
    const wrong = {
      fileName: 'x_y_z.pdf',
    };

    expect(
      namesOf(
        purchase({
          ...wrong,
          folder: 'Periods/2026/12/ZUS',
        }),
        purchase({
          ...wrong,
          folder: 'Contracts/Shop',
        }),
        purchase({
          ...wrong,
          status: 'deleted',
        }),
        purchase({
          ...wrong,
          date: '',
        }),
        purchase({
          ...wrong,
          party: '',
        }),
        purchase({
          ...wrong,
          docType: '',
        }),
      ),
    ).toEqual([]);
  });
});
