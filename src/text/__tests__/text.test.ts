import { describe, expect, it } from 'bun:test';

import { extensionOf } from '../extension-of.ts';
import { fileNamePart } from '../file-name-part.ts';
import { joinSpacedDigits, normalizeText } from '../normalize-text.ts';
import { parseMoney } from '../parse-money.ts';

describe('text', () => {
  it('is normalised to plain spaces and hyphens', () => {
    expect(normalizeText('  a b–c\n d ')).toBe('a b-c d');
  });

  it('joins digits that forms print in boxes', () => {
    expect(joinSpacedDigits('2 2 - 0 9 - 2 0 2 5')).toBe('22-09-2025');
  });

  it('reads amounts in Polish and English notation', () => {
    expect(parseMoney('8 725,00')).toBe(8725);
    expect(parseMoney('-997,00')).toBe(-997);
    expect(parseMoney('1,441.80')).toBe(1441.8);
    expect(parseMoney('n/a')).toBeUndefined();
    expect(parseMoney(undefined)).toBeUndefined();
  });

  it('makes a part of a file name of any text', () => {
    expect(fileNamePart(' 15/01/2026 : x ')).toBe('15-01-2026-x');
    expect(extensionOf('Scan.PDF')).toBe('pdf');
  });
});
