import { describe, expect, it } from 'bun:test';

import { checkIsTitle, numberPattern, readNumber, wordPattern } from '../word-pattern.ts';

const numberIn = (word: string, text: string): string | undefined =>
  numberPattern(word, true).exec(text)?.groups?.number;

describe('the words of a rule', () => {
  it.each([
    [
      'Blue Door Sp. z o.o.',
      'BLUE  DOOR SP. Z O.O., Warszawa',
      true,
    ],
    [
      'Blue-Door',
      'www Blue Door',
      true,
    ],
    [
      'Łódź Śnieg',
      'Lodz Snieg',
      true,
    ],
    [
      'Door',
      'Indoor plants',
      false,
    ],
    [
      '31-12/25',
      'No. 31- 12/25 of',
      true,
    ],
    [
      '31-12/25',
      'No. 31-12/251',
      false,
    ],
    [
      'a.b',
      'axb',
      false,
    ],
  ])('%s in "%s": %p', (word, text, isFound) => {
    expect(wordPattern(word, false).test(text)).toBe(isFound);
  });

  it('keep their case when it is asked for', () => {
    expect(wordPattern('ACT OF WORK', true).test('the act of work')).toBe(false);
    expect(checkIsTitle('АКТ №')).toBe(true);
    expect(checkIsTitle('LICENSE RIGHTS No.')).toBe(true);
    expect(checkIsTitle('31-12/25')).toBe(false);
    expect(checkIsTitle('Acme Ltd')).toBe(false);
  });

  it.each([
    [
      'АКТ №',
      'АКТ №14 ПРИЙНЯТТЯ',
      '14',
    ],
    [
      'АКТ №',
      'AKT Noll ПРИЙНЯТТЯ',
      'll',
    ],
    [
      'ADDENDUM No.',
      'ADDENDUM NO. 1 to',
      '1',
    ],
    [
      'REPORT',
      'REPORT 7 of',
      '7',
    ],
    [
      'АКТ №',
      'АКТ № ПРИЙНЯТТЯ',
      undefined,
    ],
  ])('%s reads the number of "%s"', (word, text, number) => {
    expect(numberPattern(word, true).test(text)).toBe(true);
    expect(numberIn(word, text)).toBe(number);
  });

  it('read a 1 and a 0 as a scan may show them', () => {
    expect(readNumber('ll')).toBe(11);
    expect(readNumber('1O')).toBe(10);
  });
});
