import { datesAfter, findDate } from '../calendar/iso-date.ts';
import { findLetterDate } from './letter-date.ts';

// Why: "Warsaw October 31, 2025" is where and when the parties signed, while "dated October 28,
// 2025" refers to another document.
const SIGNED_IN =
  /\p{Lu}\p{Ll}+ (?<mn>January|February|March|April|May|June|July|August|September|October|November|December) (?<d>\d{1,2}), (?<y>20\d\d)/u;
const QUOTED_DAY = /[«"„“](?<d>\d{1,2})[»"”“] (?<mn>\p{L}+) (?<y>20\d\d)/u;
const CONCLUDED = datesAfter('(?:zawart[aey]|sporz[aą]dzon[aey]|podpisan[aey]) (?:w )?dni[au] ');

export const findSigningDate = (text: string): string | undefined =>
  findDate(text, [
    SIGNED_IN,
    QUOTED_DAY,
  ]) ??
  findLetterDate(text) ??
  findDate(text, CONCLUDED);
