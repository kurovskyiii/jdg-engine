import { describe, expect, it } from 'bun:test';

import type { IndexRow } from '../../archive/index-row.ts';
import { Section } from '../../archive/section.ts';
import { attributePayments } from '../attribute-payments.ts';
import type { PaymentReading } from '../debt.ts';
import { BARE_CATALOG, ledgerOf, paper } from './ledger.fixtures.ts';

const sale = paper('Invoice', Section.Income);
const received = paper('Payment', Section.Income);
const purchase = paper('Invoice', Section.Expenses);
const card = paper('Payment', Section.Expenses, -1);
const offer = paper('Proforma', Section.Expenses);

const JUST_READ: PaymentReading = {
  isPeriodAssumed: false,
  original: undefined,
};

// Why: the payment stands last among the rows, as it came from the inbox.
const partyOf = (rows: readonly IndexRow[], reading?: PaymentReading): string | undefined => {
  const numbered = rows.map((row, index) => ({
    ...row,
    fileId: String(index),
  }));
  const last = String(rows.length - 1);
  return attributePayments(numbered, {
    catalog: BARE_CATALOG,
    parties: [],
    ...(reading && {
      readings: new Map([
        [
          last,
          reading,
        ],
      ]),
    }),
  }).get(last)?.party;
};

const hidden = card({
  amount: 100,
  date: '2026-01-10',
  party: 'Unknown',
});

describe('the party of a payment', () => {
  it('is hidden by a card until an invoice or an offer of its sum tells it', () => {
    const fields = {
      amount: 100,
      date: '2026-01-12',
      party: 'Shop',
    };

    expect(
      partyOf([
        hidden,
      ]),
    ).toBe('Unknown');
    expect(
      partyOf([
        purchase(fields),
        hidden,
      ]),
    ).toBe('Shop');
    expect(
      partyOf([
        offer(fields),
        hidden,
      ]),
    ).toBe('Shop');
  });

  it('is not one whose invoice of that sum is paid already', () => {
    expect(
      partyOf([
        purchase({
          amount: 100,
          date: '2026-01-09',
          party: 'Shop',
        }),
        card({
          amount: 100,
          date: '2026-01-09',
          party: 'Shop',
        }),
        hidden,
      ]),
    ).toBe('Unknown');
  });

  it('is told by the price in the currency of the invoice', () => {
    const abroad = purchase({
      amount: 20,
      currency: 'USD',
      date: '2026-01-10',
      party: 'Cloud',
    });

    expect(
      partyOf(
        [
          abroad,
          hidden,
        ],
        {
          isPeriodAssumed: false,
          original: {
            amount: 20,
            currency: 'USD',
          },
        },
      ),
    ).toBe('Cloud');
    expect(
      partyOf(
        [
          abroad,
          hidden,
        ],
        JUST_READ,
      ),
    ).toBe('Unknown');
  });

  it('is written as on the invoices, whatever capitals and marks the bank uses', () => {
    const rows = [
      sale({
        amount: 1000,
        date: '2026-01-01',
        party: 'Acme-Ltd',
      }),
      received({
        amount: 900,
        date: '2026-01-10',
        party: 'ACME-LTD',
      }),
    ];

    expect(partyOf(rows)).toBe('Acme-Ltd');
    expect(ledgerOf(rows).month(Section.Income, '2026-01').paid).toBe(900);
  });

  it('may be another company of the group or a stranger, as long as it was only just read', () => {
    const invoice = sale({
      amount: 1000,
      date: '2026-01-01',
      party: 'Acme-Publishing',
    });
    const from = (party: string, amount: number): IndexRow[] => [
      invoice,
      received({
        amount,
        date: '2026-01-10',
        party,
      }),
    ];

    expect(partyOf(from('Acme-Media', 900), JUST_READ)).toBe('Acme-Publishing');
    expect(partyOf(from('Some-Bank', 1000), JUST_READ)).toBe('Acme-Publishing');
    expect(partyOf(from('Some-Bank', 900), JUST_READ)).toBe('Some-Bank');
    expect(partyOf(from('Acme-Media', 900))).toBe('Acme-Media');
    expect(partyOf(from('Some-Bank', 1000))).toBe('Some-Bank');
  });

  it('is not guessed by a first word two clients share, or one too short to tell', () => {
    const paidBy = (party: string, ...clients: readonly string[]): string | undefined =>
      partyOf(
        [
          ...clients.map((client) =>
            sale({
              amount: 1000,
              date: '2026-01-01',
              party: client,
            }),
          ),
          received({
            amount: 900,
            date: '2026-01-10',
            party,
          }),
        ],
        JUST_READ,
      );

    expect(paidBy('Acme-Media', 'Acme-Publishing', 'Acme-Books')).toBe('Acme-Media');
    expect(paidBy('Jan-Media', 'Jan-Books')).toBe('Jan-Media');
  });
});
