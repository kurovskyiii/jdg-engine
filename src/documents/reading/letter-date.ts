import { datesAfter, findDate } from '../../calendar/iso-date.ts';

// Why: an office heads its letter with its own city and the date, so a comma after a city marks the
// date of the letter wherever the office or its addressee is; a scan may lose the comma, which is
// forgiven in the heading only, as the text below cites other dates.
const CITY = String.raw`(?<!\p{L})\p{Lu}[\p{L}-]+`;
const HEADED = datesAfter(`${CITY}, ?(?:dnia )?`, 'u');
const HEADED_LOOSELY = datesAfter(`${CITY} `, 'u');
const SALUTATION = /Szanown/i;

export function findLetterDate(text: string): string | undefined {
  const [heading = ''] = text.split(SALUTATION);
  return findDate(heading, HEADED) ?? findDate(text, HEADED) ?? findDate(heading, HEADED_LOOSELY);
}
