import { ArchiveRoot } from '../../archive/archive-layout.ts';
import { Variant } from '../../archive/variant.ts';
import type { Extension } from '../../books/extension.ts';
import { findDate } from '../../calendar/iso-date.ts';
import type { DocumentForm, DocumentKind, Placement } from '../../documents/document-kind.ts';
import { Certainty, UNKNOWN_PARTY } from '../../documents/document-kind.ts';
import { anyCounterparty, findCounterparty } from '../../reading/find-counterparty.ts';
import type { Rules } from '../../settings/rules.ts';

const placeWithParty = ({ party }: Placement): string =>
  `${ArchiveRoot.Contracts}/${party ?? UNKNOWN_PARTY}`;

interface VendorPaper {
  readonly id: string;
  readonly signedOn?: readonly RegExp[];
  readonly title: RegExp;
  readonly type: string;
}

// Why: an invoice may quote the contract or the privacy policy, and only it names both its parties so.
const INVOICE_PARTIES = /Sprzedawca[\s\S]{0,400}Nabywca|Nabywca[\s\S]{0,400}Sprzedawca/i;

const VENDOR_PAPERS: readonly VendorPaper[] = [
  {
    id: 'VENDOR_CONTRACT',
    signedOn: [
      /Zawarta w dniu (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
    ],
    title: /Umowa nr/i,
    type: 'Contract',
  },
  {
    id: 'VENDOR_TERMS',
    title: /Regulamin [sś]wiadczenia us[lł]ugi/i,
    type: 'Terms',
  },
  {
    id: 'VENDOR_PRIVACY',
    title: /PRZETWARZANIA DANYCH OSOBOWYCH/i,
    type: 'Privacy-Policy',
  },
];

function vendorPaperKind(
  { vendors }: Rules,
  { id, signedOn = [], title, type }: VendorPaper,
): DocumentKind {
  const form: DocumentForm = {
    certainty: Certainty.Layout,
    extensions: [
      'pdf',
    ],
    extract: ({ text, isScan }) => ({
      date: findDate(text, signedOn),
      party: findCounterparty(vendors, text),
      variant: isScan === true ? Variant.SignedPaper : undefined,
    }),
    id,
    when: {
      all: [
        title,
        anyCounterparty(vendors),
      ],
      none: [
        INVOICE_PARTIES,
      ],
    },
  };
  return {
    forms: [
      form,
    ],
    place: placeWithParty,
    types: [
      type,
    ],
  };
}

export const contractsExtension = (rules: Rules): Extension => ({
  kinds: VENDOR_PAPERS.map((paper) => vendorPaperKind(rules, paper)),
  name: 'contracts',
});
