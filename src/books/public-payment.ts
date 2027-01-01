import { Section } from '../archive/section.ts';
import { previousMonth } from '../calendar/month.ts';
import { padTwo } from '../calendar/pad-two.ts';
import { DocType } from '../documents/doc-type.ts';
import type { Extraction } from '../documents/document-kind.ts';
import { PublicPayee } from './public-payee.ts';

const QUARTER_MONTHS = 3;

// Why: a tax transfer names its period in the form the tax office prescribes, two digits of the year
// and M, K or R for a month, a quarter or a year: 26M05, 26K2, 26R.
const MONTH_CODE = /\b(\d\d)M(0[1-9]|1[0-2])\b/;
const QUARTER_CODE = /\b(\d\d)K0?([1-4])\b/;
const YEAR_CODE = /\b(\d\d)R\b/;
const WRITTEN_MONTH =
  /Okres(?: rozliczeniowy)?:? (?:miesi[aą]c )?(0[1-9]|1[0-2])[./-](20\d\d)(?![\d./-])/i;

export function taxPeriod(text: string): string | undefined {
  const [, year = '', month] = MONTH_CODE.exec(text) ?? [];
  if (month !== undefined) {
    return `20${year}-${month}`;
  }
  const [, quarterYear = '', quarter] = QUARTER_CODE.exec(text) ?? [];
  if (quarter !== undefined) {
    return `20${quarterYear}-${padTwo(Number(quarter) * QUARTER_MONTHS)}`;
  }
  const written = WRITTEN_MONTH.exec(text);
  if (written) {
    return `${written[2]}-${written[1]}`;
  }
  const wholeYear = YEAR_CODE.exec(text)?.[1];
  return wholeYear === undefined ? undefined : `20${wholeYear}`;
}

const SYMBOLS: readonly RegExp[] = [
  /\/SFP\/([A-Z]+-?\d*[A-Z]*)/,
  /Symbol(?: formularza)?(?: lub p[lł]atno[sś]ci)?:? ([A-Z]{3}(?:-?\d+[A-Z]*)?)\b/,
  /\b(PIT(?:-?\d+[A-Z]*)?|PPE|PPL|VAT(?:-?\d+[A-Z]*)?|PCC(?:-?\d)?)\b/,
];

const taxSymbol = (text: string): string | undefined =>
  SYMBOLS.map((pattern) => pattern.exec(text)?.[1]).find((symbol) => symbol !== undefined);

const ANNUAL_RETURN = /^PIT-?36/;
// Why: an owner without staff pays his own income tax; what he withholds from others, VAT and the
// rest go to the same account and are kept beside it without counting as an advance.
const OWN_INCOME_TAX = /^(?:PIT(?!-?(?:4R|8AR))|PP[EL])/;

const WRITTEN_YEAR = /\bza (?:rok )?(20\d\d)(?![\d./-])/i;

const assumedPeriod = (date: string | undefined): Extraction => ({
  isPeriodAssumed: true,
  period: date === undefined ? undefined : previousMonth(date),
});

function taxPayment(text: string, date: string | undefined): Extraction {
  const symbol = taxSymbol(text);
  const isReturn = symbol !== undefined && ANNUAL_RETURN.test(symbol);
  const period = taxPeriod(text) ?? (isReturn ? WRITTEN_YEAR.exec(text)?.[1] : undefined);
  const isOwn = symbol === undefined || OWN_INCOME_TAX.test(symbol);
  return {
    docType: isOwn ? DocType.PitPayment : DocType.TaxPayment,
    doubts:
      isReturn && period === undefined
        ? [
            `${symbol} without a period: an advance or the yearly tax`,
          ]
        : [],
    number: isOwn ? undefined : symbol,
    party: PublicPayee.Tax,
    section: Section.Pit,
    ...(period === undefined
      ? assumedPeriod(date)
      : {
          period,
        }),
  };
}

// Why: a ZUS transfer names no period that can be trusted, since its title is free text and people
// write there the month of the payment as often as the month paid for.
const zusPayment = (date: string | undefined): Extraction => ({
  docType: DocType.Payment,
  party: PublicPayee.Zus,
  section: Section.Zus,
  ...assumedPeriod(date),
});

export interface PublicTransfer {
  readonly date: string | undefined;
  readonly payee: PublicPayee;
  readonly text: string;
}

export const readPublicPayment = ({ payee, text, date }: PublicTransfer): Extraction =>
  payee === PublicPayee.Zus ? zusPayment(date) : taxPayment(text, date);

// Why: money that comes back pays nothing, so it must not count as a payment of the month.
export const readPublicRefund = (payee: PublicPayee): Extraction => ({
  docType: DocType.Refund,
  party: payee,
  section: payee === PublicPayee.Zus ? Section.Zus : Section.Pit,
});
