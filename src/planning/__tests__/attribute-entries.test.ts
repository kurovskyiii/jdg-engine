import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import { buildCatalog } from '../../catalog/build-catalog.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { knowArchive } from '../know-archive.ts';
import { planBatch } from '../plan-batch.ts';

const catalog = buildCatalog(SAMPLE_SETTINGS);

const draOf = (period: string, amount: number) =>
  rowOf({
    amount,
    docType: 'DRA',
    fileName: `dra-${period}.xml`,
    party: 'ZUS',
    period,
  });

const paidFor = (period: string) =>
  rowOf({
    amount: -1,
    docType: 'Payment',
    fileName: `paid-${period}.pdf`,
    folder: `Periods/${period.replace('-', '/')}/ZUS`,
    party: 'ZUS',
    period,
  });

const zusTransfer = (amount: string, date: string): string =>
  `Transaction details Recipient information name and surname: Zakład Ubezpieczeń Społecznych account number: 1 reference: ZUS amount: -${amount} PLN transaction date: ${date} r.`;

const periodsOf = (
  transfers: readonly (readonly [
    string,
    string,
  ])[],
  rows: Parameters<typeof knowArchive>[0],
  text: (amount: string, date: string) => string = zusTransfer,
) =>
  planBatch({
    catalog,
    documents: transfers.map(([amount, date], index) => ({
      ext: 'pdf',
      fallbackDate: undefined,
      folderHint: '_Inbox',
      id: String(index),
      name: `${index}.pdf`,
      sha256: String(index),
      text: text(amount, date),
    })),
    known: knowArchive(rows),
    parties: [],
  }).map(({ period }) => period);

describe('the period a payment settles', () => {
  it('is the month before, even when older declarations have the same amount', () => {
    expect(
      periodsOf(
        [
          [
            '675,00',
            '18.02.2027',
          ],
        ],
        [
          draOf('2026-12', 675),
          draOf('2027-01', 675),
        ],
      ),
    ).toEqual([
      '2027-01',
    ]);
  });

  it('is the declaration of its amount when it is paid late or ahead of time', () => {
    expect(
      periodsOf(
        [
          [
            '675,00',
            '03.02.2027',
          ],
        ],
        [
          draOf('2026-12', 675),
        ],
      ),
    ).toEqual([
      '2026-12',
    ]);
    expect(
      periodsOf(
        [
          [
            '700,00',
            '31.12.2026',
          ],
        ],
        [
          draOf('2026-11', 675),
          paidFor('2026-11'),
          draOf('2026-12', 700),
        ],
      ),
    ).toEqual([
      '2026-12',
    ]);
  });

  it('is the debt for the second of two payments of a month', () => {
    expect(
      periodsOf(
        [
          [
            '675,00',
            '18.02.2027',
          ],
          [
            '675,00',
            '05.02.2027',
          ],
        ],
        [
          draOf('2026-12', 675),
          draOf('2027-01', 675),
        ],
      ),
    ).toEqual([
      '2026-12',
      '2027-01',
    ]);
  });

  it('stays the month before for a payment in parts', () => {
    expect(
      periodsOf(
        [
          [
            '300,00',
            '05.02.2027',
          ],
          [
            '375,00',
            '18.02.2027',
          ],
        ],
        [
          draOf('2027-01', 675),
        ],
      ),
    ).toEqual([
      '2027-01',
      '2027-01',
    ]);
  });

  it('learns the amount of a declaration from its figures', () => {
    expect(
      periodsOf(
        [
          [
            '675,00',
            '03.02.2027',
          ],
        ],
        [
          rowOf({
            docType: 'DRA',
            fileName: 'dra.pdf',
            party: 'ZUS',
            period: '2026-12',
          }),
          rowOf({
            data: {
              health: 675,
              healthBase: 7500,
              total: 675,
            },
            docType: 'DRA',
            fileName: 'dra_UPP.zip',
            party: 'ZUS',
            period: '2026-12',
          }),
        ],
      ),
    ).toEqual([
      '2026-12',
    ]);
  });

  it('is the one a tax transfer names, and a month it settles is not settled twice', () => {
    const taxTransfer = (amount: string, period: string): string =>
      `Potwierdzenie przelewu 07 1010 0071 2222 1234 5678 9000 ${period} Kwota: ${amount} PLN Data realizacji: 18.02.2027`;

    expect(
      periodsOf(
        [
          [
            '678,00',
            'Okres: 27M01',
          ],
          [
            '678,00',
            '',
          ],
        ],
        [
          rowOf({
            amount: 678,
            docType: 'PIT-5',
            fileName: 'a.pdf',
            party: 'US',
            period: '2026-12',
          }),
          rowOf({
            amount: 678,
            docType: 'PIT-5',
            fileName: 'b.pdf',
            party: 'US',
            period: '2027-01',
          }),
        ],
        taxTransfer,
      ),
    ).toEqual([
      '2027-01',
      '2026-12',
    ]);
  });
});
