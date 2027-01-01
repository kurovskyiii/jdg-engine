import { datesAfter, findDate, findDates } from '../../calendar/iso-date.ts';
import type { Owner } from '../../settings/settings.ts';
import { parseMoney } from '../../text/parse-money.ts';
import type { Extraction } from '../document-kind.ts';

// Why: a number of KSeF holds the NIP of the seller and the day the system took the invoice, and the
// link printed under its QR code the same NIP and the date of issue, whatever program drew the page.
export const KSEF_NUMBER =
  /(?<!korygowanej:? ?)\b(\d{10})-(?<y>20\d\d)(?<m>\d\d)(?<d>\d\d)-[0-9A-F]{6}-?[0-9A-F]{6}-[0-9A-F]{2}\b/;
export const KSEF_LINK =
  /ksef\.mf\.gov\.pl\/(?:\w+\/)?invoice\/(\d{10})\/(?<d>\d\d)-(?<m>\d\d)-(?<y>20\d\d)/;

const INVOICE_NUMBERS: readonly RegExp[] = [
  /Numer Faktury: (.{1,60}?) Faktura (?:podstawowa|korygu|zaliczkow|rozliczeniow|uproszczon)/i,
  // Why: every seller numbers its own way, but a KSeF printout always puts the number between "Nr"
  // and "Nr KSeF", so it is taken by its place, whatever it looks like.
  /Nr:? (?=[^:]*\d)((?:(?!Nr )[^:]){1,40}?) Nr KSeF/i,
  /(?:Faktura(?: VAT)?|Nr) (?:nr )?([A-Z]{0,4}[0-9]+\/[0-9]+\/20\d\d|[A-Z]{1,4}\/[0-9/]+)/i,
  // Why: a shop numbers its invoices its own way, "FS-1234/26/AB1/12", but labels them "Faktura Nr".
  /Faktura(?: VAT)? nr:? ((?=\S*\d)[A-Z0-9]+(?:[-/][A-Z0-9]+)+)(?= |$)/i,
];

export const readInvoiceNumber = (text: string): string | undefined =>
  INVOICE_NUMBERS.map((pattern) => pattern.exec(text)?.[1]).find((number) => number !== undefined);

const ISSUED: readonly RegExp[] = [
  ...datesAfter('Data wystawienia(?:, z zastrze[zż]eniem[^:]{0,60})?:? '),
  /(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d) (?:e-Faktura )?Data wystawienia/i,
];

// Why: a printout may put the date above its label, next to the date of sale, so of the dates around
// the label the one KSeF knows wins.
export function readIssueDate(text: string): string | undefined {
  const linked = findDate(text, [
    KSEF_LINK,
  ]);
  if (linked !== undefined) {
    return linked;
  }
  const accepted = findDate(text, [
    KSEF_NUMBER,
  ]);
  const issued = findDates(text, ISSUED);
  return issued.find((date) => date === accepted) ?? issued[0] ?? accepted;
}

const MONEY = String.raw` ?:? ?(-?[\d .]+,\d\d) ?(z[lł]|PLN|EUR|USD|GBP|CHF|CZK|SEK|NOK|DKK|UAH)?`;
const TOTALS: readonly RegExp[] = [
  '(?:Razem do zap[lł]aty|nale[zż]no[sś]ci og[oó][lł]em)',
  // Why: a paid invoice also prints what is left to pay, 0.00, which is not its total.
  '(?<!Pozosta[lł]o )Do zap[lł]aty',
  '(?:Kwota|Suma|Razem|Warto[sś][cć]) (?:ca[lł]kowita|brutto)',
].map((label) => new RegExp(label + MONEY, 'i'));

export function readInvoiceTotal(text: string): Pick<Extraction, 'amount' | 'currency'> {
  for (const pattern of TOTALS) {
    const [, amount, currency] = pattern.exec(text) ?? [];
    if (amount !== undefined) {
      return {
        amount: parseMoney(amount),
        currency:
          currency === undefined || /^z/i.test(currency) ? undefined : currency.toUpperCase(),
      };
    }
  }
  return {};
}

export function checkIsOwnSale(text: string, owner: Owner): boolean {
  const seller = (KSEF_NUMBER.exec(text) ?? KSEF_LINK.exec(text))?.[1];
  if (seller !== undefined) {
    return seller === owner.nip;
  }
  return new RegExp(`(?:Sprzedawca|Seller)(?:(?!Nabywca|Buyer).){0,60}?${owner.surname}`, 'i').test(
    text,
  );
}
