// Why: a declaration and its confirmations share a base name, "<base>.pdf" and "<base>_UPP.zip",
// while "<base>_1" is another document numbered apart from it.
export const checkIsSameGroupName = (name: string, base: string): boolean =>
  name.startsWith(`${base}.`) || (name.startsWith(`${base}_`) && !name.startsWith(`${base}_1`));
