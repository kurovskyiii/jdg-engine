export const normalizeText = (text: string): string =>
  text
    .replace(/[\u00a0\u2009\u202f]/g, ' ')
    .replace(/[\u2010-\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

// Why: forms print each digit in its own box, so OCR reads "2 2 - 0 9 - 2 0 2 5" for "22-09-2025".
export const joinSpacedDigits = (text: string): string =>
  text.replace(/(\d)\s(?=\d|[-/.,]\s?\d)/g, '$1').replace(/(\d)\s?([-/])\s?(?=\d)/g, '$1$2');
