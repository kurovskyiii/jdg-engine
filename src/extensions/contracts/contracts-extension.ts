import { ArchiveRoot } from '../../archive/archive-layout.ts';
import { Variant } from '../../archive/variant.ts';
import type { Extension } from '../../books/extension.ts';
import { MONEY_PAPER } from '../../books/money-paper.ts';
import type { DocumentKind, Placement } from '../../documents/document-kind.ts';
import { Certainty, Need, UNKNOWN_PARTY } from '../../documents/document-kind.ts';
import { findCounterparty } from '../../reading/find-counterparty.ts';
import { partyName, readCompany } from '../../reading/read-party.ts';
import { findSigningDate } from '../../reading/signing-date.ts';
import type { Profile } from '../../settings/rules.ts';

const placeWithParty = ({ party }: Placement): string =>
  `${ArchiveRoot.Contracts}/${party ?? UNKNOWN_PARTY}`;

interface Paper {
  readonly id: string;
  readonly needs: readonly Need[];
  // Why: many a document mentions a contract or a policy, and only its own heading says it is one.
  readonly title: RegExp;
  readonly type: string;
}

const HEADING = String.raw`^.{0,60}?(?<!\p{L})`;
const headed = (title: string): RegExp => new RegExp(HEADING + title, 'iu');

const PAPERS: readonly Paper[] = [
  {
    id: 'CONTRACT',
    needs: [
      Need.Date,
      Need.Party,
    ],
    title: headed(
      String.raw`(?:Umowa (?:nr|o|na|zlecenia|ramowa|najmu)(?!\p{L})|(?:\p{L}+ )?(?:Agreement|Contract) (?:No|Nr|№)(?!\p{L}))`,
    ),
    type: 'Contract',
  },
  {
    id: 'PRIVACY_POLICY',
    needs: [
      Need.Party,
    ],
    title: headed(
      '(?:Polityka prywatno[sś]ci|(?:Regulamin |Zasady )?przetwarzania danych osobowych|Privacy policy)',
    ),
    type: 'Privacy-Policy',
  },
  {
    id: 'TERMS',
    needs: [
      Need.Party,
    ],
    title: headed('(?:Regulamin(?!\\p{L})|Og[oó]lne warunki|Terms (?:of|and))'),
    type: 'Terms',
  },
];

const paperKind = (
  { owner, parties }: Profile,
  { id, needs, title, type }: Paper,
): DocumentKind => ({
  forms: [
    {
      certainty: Certainty.Headed,
      extensions: [
        'pdf',
      ],
      extract: ({ text, isScan }) => {
        const company = readCompany(text, owner);
        return {
          date: findSigningDate(text),
          party:
            findCounterparty(parties, text) ??
            (company === undefined ? UNKNOWN_PARTY : partyName(company)),
          variant: isScan === true ? Variant.SignedPaper : undefined,
        };
      },
      id,
      when: {
        all: [
          title,
        ],
        none: MONEY_PAPER,
      },
    },
  ],
  needs,
  place: placeWithParty,
  types: [
    type,
  ],
});

// Why: anyone signs contracts and accepts terms, so these papers are told by their headings and the
// other side by its legal form, with no list of vendors.
export const contractsExtension = (profile: Profile): Extension => ({
  kinds: PAPERS.map((paper) => paperKind(profile, paper)),
  name: 'contracts',
});
