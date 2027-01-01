import type { Matcher } from '../documents/document-kind.ts';

const OPENING = 1000;
const MARKS: readonly RegExp[] = [
  /(?:Sprzedawca|Seller)[\s\S]{0,400}(?:Nabywca|Buyer)|(?:Nabywca|Buyer)[\s\S]{0,400}(?:Sprzedawca|Seller)/i,
  /\bBill(?:ed)? to\b/i,
  /(?:Transaction|Transfer|Payment) (?:details|confirmation)|Print-out date|Potwierdzenie (?:\p{L}+ ){0,2}(?:transakcji|przelewu|operacji|p[lł]atno[sś]ci)/iu,
];

// Why: an invoice or a bank confirmation may quote the contract it is for, the words of an owner's rule
// included, and it still counts money; it says so at once, while a contract speaks of payments only
// further on.
export const MONEY_PAPER: readonly Matcher[] = [
  {
    test: (text) => MARKS.some((mark) => mark.test(text.slice(0, OPENING))),
  },
];
