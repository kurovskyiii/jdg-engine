import type { Owner } from '../settings/settings.ts';
import { fileNamePart } from '../text/file-name-part.ts';

const LEGAL_FORM = String.raw`(?:S\.? ?A\.?|sp(?:\.|[oó][lł]ka) ?(?:z ?o\.? ?o\.?|z ograniczon[aą] odpowiedzialno[sś]ci[aą]|k\.|j\.|komandytowa|jawna|akcyjna)|P\.?S\.?A\.|GmbH|Ltd|Limited|LLC|L\.L\.C\.|Inc|Corp|B\.V\.|S\.r\.o\.|s\.r\.o\.|UAB|O[UÜ])(?=[ .,]|$)`;

export enum Role {
  Buyer = 'Nabywca|Buyer|Bill(?:ed)? to|Sold to',
  Seller = 'Sprzedawca|Seller',
}

const otherRole = (role: Role): Role => (role === Role.Buyer ? Role.Seller : Role.Buyer);

// Why: a seller printed without labels runs straight into the address, so only a legal form tells
// where the name ends; after "Sprzedawca:" the next label ends it too, and the printout of KSeF
// itself labels the name.
const patternsOf = (role: Role): RegExp[] => [
  new RegExp(
    `(?:${role}) (?:(?!Nazwa:|Sprzedawca|Nabywca).){0,80}Nazwa: (.{2,80}?) (?:Adres|E-mail|Dane kontaktowe|Numer)\\b`,
    'i',
  ),
  new RegExp(`(?:${role}): ([^:]{2,80}?),? ${LEGAL_FORM}`, 'i'),
  new RegExp(
    `(?:${role}): ([^:]{2,60}?) (?:Adres|Address|NIP|VAT|Nabywca|Buyer|BDO|REGON|GIO[SŚ]):?(?= |$)`,
    'i',
  ),
  new RegExp(String.raw`(?:${role}) ([^:\d]{2,80}?),? ${LEGAL_FORM}`, 'i'),
];
const PATTERNS: Readonly<Record<Role, readonly RegExp[]>> = {
  [Role.Buyer]: patternsOf(Role.Buyer),
  [Role.Seller]: patternsOf(Role.Seller),
};
// Why: two columns read as one line give both labels first and then the seller before the buyer.
const MERGED_COLUMNS = new RegExp(
  String.raw`(?:${Role.Seller}) (?:${Role.Buyer}) ([^:\d]{2,80}?),? ${LEGAL_FORM}`,
  'i',
);
const LEGAL_ENDING = new RegExp(`,? ${LEGAL_FORM}.*$`, 'i');

const toAscii = (text: string): string =>
  text.replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFD').replace(/\p{M}/gu, '');

// Why: the archive separates the parts of a file name with "_", so a party holds none.
export const partyName = (name: string): string =>
  fileNamePart(
    toAscii(name.replace(LEGAL_ENDING, ''))
      .replace(/[^\p{L}\p{N} -]+/gu, ' ')
      .trim(),
  );

// Why: a transfer from abroad numbers its lines, "1/NAME 2/STREET 3/CITY", and one at home runs the
// name into the address, which starts with a street or a number.
const NUMBERED_LINE = /(?:^|\s)1\/(.+?)(?=\s[123]\/|$)/;
const ADDRESS = /\s(?:(?:ul|al|os|pl)\b\.?|\S*\d).*$/iu;

export const payerName = (payer: string): string =>
  partyName(
    (NUMBERED_LINE.exec(payer)?.[1] ?? payer).replace(LEGAL_ENDING, '').replace(ADDRESS, ''),
  );

export function readParty(text: string, role: Role, { surname }: Owner): string | undefined {
  const isOther = new RegExp(`${surname}|${otherRole(role)}`, 'i');
  return [
    ...PATTERNS[role],
    ...(role === Role.Seller
      ? [
          MERGED_COLUMNS,
        ]
      : []),
  ]
    .map((pattern) => pattern.exec(text)?.[1])
    .find((name) => name !== undefined && !isOther.test(name));
}

const NAMED_COMPANY = new RegExp(
  String.raw`((?:(?!${LEGAL_FORM})[\p{Lu}\d"„“][\p{L}\d&."”'-]*,? ){1,6})${LEGAL_FORM}`,
  'gu',
);

// Why: a contract names both sides in a sentence, and the company that is not the owner is the other.
export function readCompany(text: string, { surname }: Owner): string | undefined {
  const isOwner = new RegExp(surname, 'i');
  return [
    ...text.matchAll(NAMED_COMPANY),
  ]
    .map(([, name = '']) => name.trim())
    .find((name) => !isOwner.test(name));
}

const PARTY_BLOCK = 160;

// Why: a footer may name any company, so a party is looked for where the document names it, before
// the other one begins.
export function partyBlock(text: string, role: Role): string {
  const label = new RegExp(role, 'i').exec(text);
  const block = label ? text.slice(label.index + label[0].length).slice(0, PARTY_BLOCK) : '';
  const end = block.search(new RegExp(otherRole(role), 'i'));
  return end < 0 ? block : block.slice(0, end);
}

const BILLED_TO = /\bBill(?:ed)? to\b|\bSold to\b|\bInvoice to\b|\bCustomer\b/i;
const COMPANY_FORM = String.raw`(?:GmbH|Ltd|Limited|LLC|L\.L\.C\.|Inc|Corp|B\.V\.|UAB|OÜ)(?=[ .,]|$)`;
const COMPANY = new RegExp(
  String.raw`((?:(?!${COMPANY_FORM})\p{Lu}[\p{L}\d&'-]*,? ){1,5})${COMPANY_FORM}`,
  'gu',
);
const BANK = /\bbank\b/i;

// Why: an invoice from abroad names its seller without a label, above the one it is billed to, and a
// legal form marks the only company there.
export function readUnlabelledSeller(text: string): string | undefined {
  const [heading = ''] = text.split(BILLED_TO);
  const names = new Set(
    [
      ...heading.matchAll(COMPANY),
    ]
      .map(([, name = '']) => name.replace(/,? $/, ''))
      .filter((name) => !BANK.test(name)),
  );
  const [only] = names;
  return names.size === 1 ? only : undefined;
}
