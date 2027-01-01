import type { Owner } from '../../settings/settings.ts';
import { fileNamePart } from '../../text/file-name-part.ts';

const LEGAL_FORM = String.raw`(?:S\.? ?A\.?|sp(?:\.|[oó][lł]ka) ?(?:z ?o\.? ?o\.?|z ograniczon[aą] odpowiedzialno[sś]ci[aą]|k\.|j\.|komandytowa|jawna|akcyjna)|P\.?S\.?A\.|GmbH|Ltd|Limited|LLC|Inc|B\.V\.|S\.r\.o\.|s\.r\.o\.|O[UÜ])(?=[ .,]|$)`;

export enum Role {
  Buyer = 'Nabywca|Buyer',
  Seller = 'Sprzedawca|Seller',
}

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
const OTHER_PARTY: Readonly<Record<Role, RegExp>> = {
  [Role.Buyer]: new RegExp(Role.Seller, 'i'),
  [Role.Seller]: new RegExp(Role.Buyer, 'i'),
};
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

export function readParty(text: string, role: Role, owner: Owner): string | undefined {
  const isOwner = new RegExp(owner.surname, 'i');
  for (const pattern of PATTERNS[role]) {
    const name = pattern.exec(text)?.[1];
    if (name !== undefined && !OTHER_PARTY[role].test(name) && !isOwner.test(name)) {
      return partyName(name) || undefined;
    }
  }
  return undefined;
}

const PARTY_BLOCK = 160;

// Why: a footer may name any company, so a configured counterparty is looked for where the document
// names the party itself.
export const partyBlock = (text: string, role: Role): string => {
  const at = text.search(new RegExp(role, 'i'));
  return at < 0 ? '' : text.slice(at, at + PARTY_BLOCK);
};
