import type { Section } from '../archive/section.ts';
import { readPeriodFolder } from '../archive/section.ts';
import { baseTypeOf } from './doc-type.ts';
import type { DocumentForm, DocumentKind } from './document-kind.ts';
import { Certainty } from './document-kind.ts';

export interface KnownForm {
  readonly form: DocumentForm;
  readonly kind: DocumentKind;
}

interface FiledDocument {
  readonly docType: string;
  readonly folder: string;
}

export interface Catalog {
  readonly forms: readonly KnownForm[];
  // Why: a type two sections share, such as a payment, is told by the folder it is filed in.
  kindOf(document: FiledDocument): DocumentKind | undefined;
  readonly kinds: readonly DocumentKind[];
}

const certaintyOf = ({ form }: KnownForm): Certainty => form.certainty ?? Certainty.Exact;

const checkIsOfSection = ({ section }: DocumentKind, filed: Section | undefined): boolean =>
  section === undefined || section === filed;

export function createCatalog(kinds: readonly DocumentKind[]): Catalog {
  const byType = new Map<string, DocumentKind[]>();
  for (const kind of kinds) {
    for (const type of kind.types) {
      byType.set(type, [
        ...(byType.get(type) ?? []),
        kind,
      ]);
    }
  }
  return {
    forms: kinds
      .flatMap((kind) =>
        kind.forms.map((form) => ({
          form,
          kind,
        })),
      )
      .sort((one, other) => certaintyOf(one) - certaintyOf(other)),
    kindOf({ docType, folder }) {
      const candidates = byType.get(baseTypeOf(docType)) ?? [];
      const section = readPeriodFolder(folder)?.section;
      return candidates.length === 1
        ? candidates[0]
        : candidates.find((kind) => checkIsOfSection(kind, section));
    },
    kinds,
  };
}
