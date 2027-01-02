const SHORTEST_NAME = 4;

const wordsOf = (name: string): string[] =>
  name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');

// Why: a bank writes a name in capitals or with other marks between its words.
export const findSameName = (names: readonly string[], party: string): string | undefined =>
  names.find((name) => wordsOf(name).join('') === wordsOf(party).join(''));

// Why: a client may pay from another company of its group, "Acme Media" for "Acme Publishing", and a
// first word that only one client has tells them apart from the rest.
export function findSameGroup(names: readonly string[], party: string): string | undefined {
  const [first = ''] = wordsOf(party);
  const akin = new Set(names.filter((name) => wordsOf(name)[0] === first));
  return first.length >= SHORTEST_NAME && akin.size === 1
    ? [
        ...akin,
      ][0]
    : undefined;
}
