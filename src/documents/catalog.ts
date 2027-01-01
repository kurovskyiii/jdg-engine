import type { Section } from '../archive/section.ts';
import { readPeriodFolder } from '../archive/section.ts';
import { baseTypeOf } from './doc-type.ts';
import type { DocumentForm, DocumentKind, SharedForm } from './document-kind.ts';
import { Certainty } from './document-kind.ts';

export interface KnownForm {
  readonly form: DocumentForm;
  // Why: a shared form has no kind until it has read a document.
  readonly kind: DocumentKind | undefined;
}

export interface CatalogParts {
  readonly kinds: readonly DocumentKind[];
  readonly shared: readonly SharedForm[];
}

export interface Catalog extends CatalogParts {
  readonly forms: readonly KnownForm[];
  // Why: a type two sections share, such as a payment, is told by the folder it is filed in.
  kindOf(document: { readonly docType: string; readonly folder: string }): DocumentKind | undefined;
  kindOfType(docType: string, section: Section | undefined): DocumentKind | undefined;
}

const certaintyOf = ({ form }: KnownForm): Certainty => form.certainty ?? Certainty.Exact;

export function createCatalog({ kinds, shared }: CatalogParts): Catalog {
  const byType = new Map<string, DocumentKind[]>();
  for (const kind of kinds) {
    for (const type of kind.types) {
      byType.set(type, [
        ...(byType.get(type) ?? []),
        kind,
      ]);
    }
  }
  const forms: KnownForm[] = [
    ...kinds.flatMap((kind) =>
      kind.forms.map((form) => ({
        form,
        kind,
      })),
    ),
    ...shared.map((form) => ({
      form,
      kind: undefined,
    })),
  ];
  const kindOfType: Catalog['kindOfType'] = (docType, section) => {
    const candidates = byType.get(baseTypeOf(docType)) ?? [];
    return candidates.length === 1
      ? candidates[0]
      : candidates.find((kind) => kind.section === undefined || kind.section === section);
  };
  return {
    forms: forms.sort((one, other) => certaintyOf(one) - certaintyOf(other)),
    kindOf: ({ docType, folder }) => kindOfType(docType, readPeriodFolder(folder)?.section),
    kindOfType,
    kinds,
    shared,
  };
}
