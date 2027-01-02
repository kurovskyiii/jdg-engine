import type { IndexRow } from '../archive/index-row.ts';
import { Section } from '../archive/section.ts';
import type { Price } from '../documents/document-kind.ts';
import { BOOKS_CURRENCY } from '../documents/document-kind.ts';
import { CENT, roundToCents } from '../text/parse-money.ts';

// Why: an invoice, a DRA and a PIT-5 all say the same thing, that one side owes the other a sum by a
// day, so everything after this is the same for all of them.
export interface Debt {
  // Why: undefined when the document did not show it, and then any payment settles the debt.
  readonly amount: number | undefined;
  readonly currency: string;
  readonly date: string;
  readonly deadline: string;
  readonly documents: readonly IndexRow[];
  readonly isKeptRounded: boolean;
  // Why: what the party never pays as agreed in Parties, a share of which is often rounded.
  readonly keptBack: number;
  readonly ledger: Section;
  // Why: the month whose row of the Checklist shows it.
  readonly month: string;
  readonly party: string;
  // Why: the month it is for, which an adjustment names.
  readonly period: string;
}

export const payableOf = ({ amount, keptBack }: Debt): number | undefined =>
  amount === undefined ? undefined : roundToCents(amount - keptBack);

// Why: a share of a sum, such as a tax, is often rounded to a whole unit.
const WHOLE_UNIT = 1;

export const toleranceOf = ({ isKeptRounded }: Pick<Debt, 'isKeptRounded'>): number =>
  isKeptRounded ? WHOLE_UNIT : CENT;

// Why: a confirmation just read from the inbox only says what the bank printed, so its month may be a
// guess and its payer another firm, while a row of the Index is what the owner sees and may correct.
export interface PaymentReading {
  readonly isPeriodAssumed: boolean;
  // Why: a card paid abroad is charged in zloty, while the invoice names the price in its own currency.
  readonly original: Price | undefined;
}

export interface Payment {
  // Why: positive when it settles a debt of its ledger, negative when it gives money back.
  readonly amount: number;
  readonly document: IndexRow;
  // Why: a card or a payment service hides who was paid, and only the exact sum still tells.
  readonly isPartyHidden: boolean;
  readonly isPeriodAssumed: boolean;
  readonly ledger: Section;
  readonly original: Price | undefined;
  // Why: the party by the name its invoices give it, however the bank writes it.
  readonly party: string;
}

export const currencyOf = ({ currency }: { readonly currency: string }): string =>
  currency === '' ? BOOKS_CURRENCY : currency;

export const checkIsForeign = (money: { readonly currency: string }): boolean =>
  currencyOf(money) !== BOOKS_CURRENCY;

// Why: ZUS and the tax office are owed for a month, and a client or a shop for an invoice.
export const isPublic = (ledger: Section): boolean =>
  ledger === Section.Zus || ledger === Section.Pit;
