import { fileNamePart } from '../../text/file-name-part.ts';

const LEGAL_FORM = String.raw`(?:S\.? ?A\.?|sp(?:\.|[oó][lł]ka) ?(?:z ?o\.? ?o\.?|z ograniczon[aą] odpowiedzialno[sś]ci[aą]|k\.|j\.|komandytowa|jawna|akcyjna)|P\.?S\.?A\.|GmbH|Ltd|Limited|LLC|Inc|B\.V\.|S\.r\.o\.|s\.r\.o\.|O[UÜ])(?=[ .,]|$)`;

// Why: a seller printed without labels runs straight into the address, so only a legal form tells
// where the name ends; after "Sprzedawca:" the next label ends it too.
const SELLERS: readonly RegExp[] = [
  new RegExp(String.raw`(?:Sprzedawca|Seller): ([^:]{2,80}?),? ${LEGAL_FORM}`, 'i'),
  /(?:Sprzedawca|Seller): ([^:]{2,60}?) (?:Adres|Address|NIP|VAT|Nabywca|Buyer|BDO|REGON|GIO[SŚ]):?(?= |$)/i,
  new RegExp(String.raw`(?:Sprzedawca|Seller) ([^:\d]{2,80}?),? ${LEGAL_FORM}`, 'i'),
];
const OTHER_PARTY = /Nabywca|Buyer/i;

const toAscii = (text: string): string =>
  text.replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFD').replace(/\p{M}/gu, '');

// Why: the archive separates the parts of a file name with "_", so a party holds none.
const partyName = (seller: string): string =>
  fileNamePart(
    toAscii(seller)
      .replace(/[_.,'"„”()]+/g, ' ')
      .trim(),
  );

export function readSeller(
  text: string,
  owner: {
    readonly surname: string;
  },
): string | undefined {
  const isOwner = new RegExp(owner.surname, 'i');
  for (const pattern of SELLERS) {
    const seller = pattern.exec(text)?.[1];
    if (seller !== undefined && !OTHER_PARTY.test(seller) && !isOwner.test(seller)) {
      return partyName(seller) || undefined;
    }
  }
  return undefined;
}
