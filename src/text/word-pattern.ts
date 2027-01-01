// Why: a scan of a bilingual paper mixes the letters that look alike in Latin and Cyrillic and drops
// Polish marks, so each of them stands for the other.
const ALIKE: readonly string[] = [
  'AАĄ',
  'BВ',
  'CСĆ',
  'EЕĘ',
  'HН',
  'IІ',
  'KК',
  'LŁ',
  'MМ',
  'NŃ',
  'OОÓ0',
  'PР',
  'SŚ',
  'TТ',
  'XХ',
  'YУ',
  'ZŹŻ',
  'aаą',
  'cсć',
  'eеę',
  'iі',
  'lł',
  'nń',
  'oоó',
  'pр',
  'sś',
  'xх',
  'yу',
  'zźż',
];
const LOOKALIKES: ReadonlyMap<string, string> = new Map(
  ALIKE.flatMap((group) =>
    [
      ...group,
    ]
      .filter((letter) => /\p{L}/u.test(letter))
      .map(
        (letter) =>
          [
            letter,
            `[${group}]`,
          ] as const,
      ),
  ),
);
const SPECIAL = /[.*+?^${}()|[\]\\/]/;
const STARTS_WITH_LETTER = /^[\p{L}\d]/u;
const ENDS_WITH_DIGIT = /\d$/;
const NUMBER_SIGN = /\s*(?:№|No\.?|Nr\.?)$/i;
// Why: a scan reads "№" as "Ne", "No" or "Мо" and a 1 as "l", and it may lose the digits.
const ANY_SIGN = String.raw`\s*(?:№|N[eoоrEOОR0°]?\.?|М[ое]|Ло)`;
const DIGITS = String.raw`\s?(?:(?<number>[0-9lIІОO|]{1,3})(?![\p{L}\d]))?`;

const charPattern = (char: string): string => {
  if (/\s/.test(char)) {
    return String.raw`\s*`;
  }
  if (char === '-') {
    return String.raw`\s*[- ]\s*`;
  }
  return LOOKALIKES.get(char) ?? (SPECIAL.test(char) ? `\\${char}` : char);
};

const literalPattern = (text: string): string =>
  [
    ...text,
  ]
    .map(charPattern)
    .join('');

// Why: a title is written in capitals and a mention of it is not, so words in capitals are looked for
// in capitals only.
export const checkIsTitle = (word: string): boolean =>
  /\p{Lu}/u.test(word) && !/\p{Ll}/u.test(word.replace(NUMBER_SIGN, ''));

const startOf = (word: string): string =>
  STARTS_WITH_LETTER.test(word) ? String.raw`(?<![\p{L}\d])` : '';
const flagsOf = (isExactCase: boolean): string => (isExactCase ? 'u' : 'iu');

export const wordPattern = (word: string, isExactCase: boolean): RegExp =>
  new RegExp(
    `${startOf(word)}${literalPattern(word)}${ENDS_WITH_DIGIT.test(word) ? String.raw`(?!\d)` : ''}`,
    flagsOf(isExactCase),
  );

// Why: the number of a document stands right after its title, and the title is found even when the
// scan lost the number.
export function numberPattern(title: string, isExactCase: boolean): RegExp {
  const word = title.replace(NUMBER_SIGN, '');
  const sign = word === title ? '' : ANY_SIGN;
  return new RegExp(
    `${startOf(title)}${literalPattern(word)}${sign}${DIGITS}`,
    flagsOf(isExactCase),
  );
}

export const readNumber = (digits: string): number =>
  Number(digits.replace(/[IІl|]/g, '1').replace(/[OО]/g, '0'));
