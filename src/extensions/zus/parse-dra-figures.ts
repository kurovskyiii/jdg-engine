import type { DraFigures } from '../../archive/figures.ts';

const BASE = /<X>[\s\S]*?<p5>([\d.]+)<\/p5>/;
const HEALTH = /<VI>\s?<p1>[\d.]+<\/p1>\s?<p2>([\d.]+)<\/p2>/;
export const DRA_TOTAL = /<IX>\s?<p1>[\d.]+<\/p1>\s?<p2>([\d.]+)<\/p2>/;

const DECLARATION = /<ZUSDRA[\s\S]*?<\/ZUSDRA>/;

// Why: in a month of contribution holiday the base stands in the RCA filed with the DRA and not in the
// DRA itself, so there is none to compare, while what is to be paid is declared as always.
export function parseDraFigures(xml: string): DraFigures | undefined {
  const declaration = DECLARATION.exec(xml)?.[0] ?? xml;
  const base = Number(BASE.exec(declaration)?.[1] ?? 0);
  const health = HEALTH.exec(declaration)?.[1];
  if (base === 0 || health === undefined) {
    return undefined;
  }
  const total = DRA_TOTAL.exec(declaration)?.[1];
  return {
    healthBase: base,
    health: Number(health),
    total: total === undefined ? undefined : Number(total),
  };
}
