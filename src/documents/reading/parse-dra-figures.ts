import type { DraFigures } from '../../archive/figures.ts';

const BASE = /<X>[\s\S]*?<p5>([\d.]+)<\/p5>/;
const HEALTH = /<VI>\s?<p1>[\d.]+<\/p1>\s?<p2>([\d.]+)<\/p2>/;
export const DRA_TOTAL = /<IX>\s?<p1>[\d.]+<\/p1>\s?<p2>([\d.]+)<\/p2>/;

export function parseDraFigures(xml: string): DraFigures | undefined {
  const base = BASE.exec(xml)?.[1];
  const health = HEALTH.exec(xml)?.[1];
  if (base === undefined || health === undefined) {
    return undefined;
  }
  const total = DRA_TOTAL.exec(xml)?.[1];
  return {
    healthBase: Number(base),
    health: Number(health),
    total: total === undefined ? undefined : Number(total),
  };
}
