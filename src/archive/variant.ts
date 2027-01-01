export enum Variant {
  Upp = 'UPP',
  Upo = 'UPO',
  Correction = 'Correction',
  InFaktCopy = 'InFakt-Copy',
  SignedPaper = 'Signed-Paper',
  Verification = 'Verification',
}

// Why: a file name ends with its variants, such as "_Correction-02_UPP", each between underscores.
export const checkHasVariant = (
  {
    fileName,
  }: {
    readonly fileName: string;
  },
  ...variants: readonly Variant[]
): boolean => new RegExp(`_(?:${variants.join('|')})(?:-\\d+)?(?=[_.])`).test(fileName);

// Why: a confirmation or a copy goes with a document and never stands for it.
export const checkIsConfirmationOrCopy = (row: { readonly fileName: string }): boolean =>
  checkHasVariant(row, Variant.Upp, Variant.Upo, Variant.InFaktCopy);

export const checkIsCorrection = (row: { readonly fileName: string }): boolean =>
  checkHasVariant(row, Variant.Correction);
