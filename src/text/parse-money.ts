const CENTS = 100;

// Why: Polish documents write "8 725,00" and "-997,00", bank print-outs "1,441.80".
export function parseMoney(text: string | undefined): number | undefined {
  if (text === undefined) {
    return undefined;
  }
  const compact = text.replace(/\s/g, '');
  const decimal = /,\d{2}$/.test(compact)
    ? compact.replace(/\./g, '').replace(',', '.')
    : compact.replace(/,/g, '');
  const value = Number.parseFloat(decimal);
  return Number.isNaN(value) ? undefined : roundToCents(value);
}

export const roundToCents = (value: number): number => Math.round(value * CENTS) / CENTS;

export const CENT = 0.01;

export const isSameMoney = (one: number, other: number, tolerance = CENT): boolean =>
  Math.abs(one - other) < tolerance;

export const sumOf = (amounts: readonly number[]): number =>
  roundToCents(amounts.reduce((sum, amount) => sum + amount, 0));

export const showMoney = (amount: number): string => amount.toFixed(2);
