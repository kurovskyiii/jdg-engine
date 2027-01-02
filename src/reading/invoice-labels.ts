import { datesAfter, findDate } from '../calendar/iso-date.ts';
import type { Sum } from './money.ts';
import { readSumAfter } from './money.ts';

const NUMBERS: readonly RegExp[] = [
  /(?:Faktura(?: VAT)?(?: koryguj[aą]ca| zaliczkowa| ko[nń]cowa)?|Nr) (?:nr )?([A-Z]{0,4}[0-9]+\/[0-9]+\/20\d\d|[A-Z]{1,4}\/[0-9/]+)/i,
  // Why: a shop numbers its invoices its own way, "FS-1234/26/AB1/12", but labels them "Faktura Nr".
  /Faktura(?: VAT)? nr:? ((?=\S*\d)[A-Z0-9]+(?:[-/][A-Z0-9]+)+)(?= |$)/i,
  /(?:Invoice|Receipt) (?:number|no\.?|#):? ?#?((?=\S*\d)[A-Z0-9][A-Z0-9/_.-]{2,})(?= |$)/i,
  /Faktura ((?=\S*\d)(?=\S*[A-Z])[A-Z0-9]{8,})(?= |$)/i,
];

export const readInvoiceNumber = (text: string): string | undefined =>
  NUMBERS.map((pattern) => pattern.exec(text)?.[1]).find((number) => number !== undefined);

export const ISSUE_LABEL = 'Data wystawienia(?:, z zastrze[zż]eniem[^:]{0,60})?';

const ISSUED: readonly RegExp[] = [
  ISSUE_LABEL,
  'Data faktury',
  '(?:Invoice date|Date of (?:issue|invoice)|Issue date|Date issued|Issued on)',
  '(?:Rechnungsdatum|Ausstellungsdatum)',
  '(?<!(?:due|delivery|payment|service|supply|order|ship) )Date',
].flatMap((label) => datesAfter(`${label}:? `));
// Why: the reader of Drive often gives a value before its label, with the hour and all.
const ABOVE_LABEL =
  /(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)(?: \d\d:\d\d(?::\d\d)?)? (?:e-Faktura )?Data (?:wystawienia|faktury)/i;

const DATE_LABEL = String.raw`Data (?!wystawienia)\p{L}+`;
const LABEL_ROW = new RegExp(`(?:${DATE_LABEL} ){2,}|(?:${DATE_LABEL} ?){2,}$`, 'iu');
const ANY_DATE = /20\d\d-\d\d-\d\d/g;

// Why: a table prints the row of its values apart from the row of its labels, so the date of the
// invoice is the one that stands in the place of its label.
function readDateByColumn(text: string): string | undefined {
  const row = LABEL_ROW.exec(text);
  const labels = row?.[0].match(new RegExp(DATE_LABEL, 'giu')) ?? [];
  const at = labels.findIndex((label) => /^Data faktury$/i.test(label));
  const values = text.slice(0, row?.index).match(ANY_DATE) ?? [];
  return at < 0 || values.length !== labels.length ? undefined : values[at];
}

export const ISSUE_DATES: readonly RegExp[] = [
  ...ISSUED,
  ABOVE_LABEL,
];

export const readIssueDate = (text: string): string | undefined =>
  findDate(text, ISSUE_DATES) ?? readDateByColumn(text);

const DUE_DATES = datesAfter(
  String.raw`(?:Termin (?:p[lł]atno[sś]ci|zap[lł]aty)(?: ?\/ ?Due date)?|(?:Payment )?due date|Due|F[aä]llig(?:keitsdatum| am)?):? `,
);

export const readDueDate = (text: string): string | undefined => findDate(text, DUE_DATES);

const DAY_OR_MONTH = /(?:date|issued?|issue)[^\d]{0,12}(\d{1,2})\/(\d{1,2})\/20\d\d/i;
const MONTHS_IN_YEAR = 12;

// Why: 05/06/2026 is June in Europe and May in America, and nothing on an invoice tells which.
export function checkIsDateAmbiguous(text: string): boolean {
  const [, one, other] = DAY_OR_MONTH.exec(text) ?? [];
  return one !== other && Number(one) <= MONTHS_IN_YEAR && Number(other) <= MONTHS_IN_YEAR;
}

const TOTALS: readonly string[] = [
  '(?:Razem do zap[lł]aty|nale[zż]no[sś]ci og[oó][lł]em)',
  // Why: a paid invoice also prints what is left to pay, 0.00, which is not its total.
  '(?<!Pozosta[lł]o )Do zap[lł]aty',
  '(?:Kwota|Suma|Razem|Warto[sś][cć]) (?:ca[lł]kowita|brutto)',
  '(?:Amount|Balance|Total) due',
  '(?:Grand|Invoice) total',
  'Total amount',
  String.raw`(?<!\p{L}|\p{L}-)Total`,
  'Amount paid',
  '(?:Gesamtbetrag|Rechnungsbetrag|Zu zahlen)',
];

export function readInvoiceTotal(text: string): Sum | undefined {
  const sums = TOTALS.flatMap((label) => readSumAfter(text, label) ?? []);
  return sums.find(({ amount }) => amount !== 0) ?? sums[0];
}
