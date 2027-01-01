import type { Pit5Figures } from '../../archive/figures.ts';
import { normalizeText } from '../../text/normalize-text.ts';
import { parseMoney } from '../../text/parse-money.ts';

const AMOUNT = String.raw`(\d{1,3}(?: \d{3})*,\d\d)`;
const TOTALS = new RegExp(`Razem ${AMOUNT} ${AMOUNT} ${AMOUNT}`);
const SOCIAL = new RegExp(
  String.raw`Sk[lł]adki na ubezpieczenie spo[lł]eczne\.? ${AMOUNT} ${AMOUNT}`,
);

export function parsePit5Figures(text: string): Pit5Figures | undefined {
  const normalized = normalizeText(text);
  const totals = TOTALS.exec(normalized);
  if (!totals) {
    return undefined;
  }
  const social = SOCIAL.exec(normalized);
  return {
    rev: parseMoney(totals[1]) ?? 0,
    cost: parseMoney(totals[2]) ?? 0,
    inc: parseMoney(totals[3]) ?? 0,
    soc: social ? (parseMoney(social[2]) ?? 0) : 0,
  };
}
