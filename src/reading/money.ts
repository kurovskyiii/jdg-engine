import { parseMoney } from '../text/parse-money.ts';

// Why: an account number may stand right before an amount, and its groups of four digits never fit
// groups of three.
const NUMBER = String.raw`-?(?:\d{1,3}(?:[ .,]\d{3})+|\d+)[.,]\d\d(?!\d)`;
const CODE = '(?:PLN|EUR|USD|GBP|CHF|CZK|SEK|NOK|DKK|UAH|HUF|RON)';
const BEFORE = String.raw`(?:(?<before>${CODE}|US\$|€|\$|£) ?)?`;
const AFTER = String.raw`(?: ?(?<after>${CODE}(?!\p{L})|z[lł]|€|\$|£))`;
const SIGNS: ReadonlyMap<string, string> = new Map([
  [
    '€',
    'EUR',
  ],
  [
    '$',
    'USD',
  ],
  [
    'US$',
    'USD',
  ],
  [
    '£',
    'GBP',
  ],
  [
    'ZŁ',
    'PLN',
  ],
  [
    'ZL',
    'PLN',
  ],
]);

export interface Sum {
  readonly amount: number;
  readonly currency: string | undefined;
}

const currencyOf = (sign: string | undefined): string | undefined => {
  const name = sign?.toUpperCase();
  return name === undefined ? undefined : (SIGNS.get(name) ?? name);
};

function readSum(text: string, pattern: RegExp): Sum | undefined {
  const { after, before, number } = pattern.exec(text)?.groups ?? {};
  const amount = parseMoney(number);
  return amount === undefined
    ? undefined
    : {
        amount,
        currency: currencyOf(after) ?? currencyOf(before),
      };
}

export const readSumAfter = (text: string, label: string): Sum | undefined =>
  readSum(text, new RegExp(`${label}[ :]{0,3}${BEFORE}(?<number>${NUMBER})${AFTER}?`, 'iu'));

export const readAnySum = (text: string): Sum | undefined =>
  readSum(text, new RegExp(String.raw`(?<!\d)${BEFORE}(?<number>${NUMBER})${AFTER}`, 'iu'));
