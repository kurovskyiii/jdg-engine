import type { Section } from '../archive/section.ts';
import type { DocumentForm, Extraction, FormInput } from './document-kind.ts';

export interface SharedForm extends DocumentForm {
  readonly extract: (input: FormInput) => Extraction;
}

interface KindKey {
  readonly section?: Section;
  readonly type: string;
}

const inputOf = (text: string): FormInput => ({
  ext: '',
  name: '',
  text,
  tight: text,
});

// Why: each kind lists the forms it arrives in, and a shared form counts as its own only when what
// is read from the text is that kind.
export const formsYielding = (
  forms: readonly SharedForm[],
  { type, section }: KindKey,
): DocumentForm[] =>
  forms.map((form) => ({
    ...form,
    when: {
      ...form.when,
      all: [
        ...(form.when.all ?? []),
        {
          test: (text) => {
            const found = form.extract(inputOf(text));
            return found.docType === type && (section === undefined || found.section === section);
          },
        },
      ],
    },
  }));
