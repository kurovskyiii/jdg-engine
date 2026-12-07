const Text = (() => {
  const MONTHS = {
    styczeń: 1,
    stycznia: 1,
    luty: 2,
    lutego: 2,
    marzec: 3,
    marca: 3,
    kwiecień: 4,
    kwietnia: 4,
    maj: 5,
    maja: 5,
    czerwiec: 6,
    czerwca: 6,
    lipiec: 7,
    lipca: 7,
    sierpień: 8,
    sierpnia: 8,
    wrzesień: 9,
    września: 9,
    październik: 10,
    października: 10,
    listopad: 11,
    listopada: 11,
    grudzień: 12,
    grudnia: 12,
    січня: 1,
    лютого: 2,
    березня: 3,
    квітня: 4,
    травня: 5,
    червня: 6,
    липня: 7,
    серпня: 8,
    вересня: 9,
    жовтня: 10,
    листопада: 11,
    грудня: 12,
    january: 1,
    february: 2,
    march: 3,
    april: 4,
    may: 5,
    june: 6,
    july: 7,
    august: 8,
    september: 9,
    october: 10,
    november: 11,
    december: 12,
  };
  const POLISH_MONTH_NAMES = /^(styczeń|luty|marzec|kwiecień|maj|czerwiec|lipiec|sierpień|wrzesień|październik|listopad|grudzień)$/;

  const DATE = {
    ymd: /(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
    dmy: /(?<d>\d\d)[.\-/](?<m>\d\d)[.\-/](?<y>20\d\d)/,
    dmyWords: /(?<d>\d{1,2})\s(?<mn>[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźżА-Яа-яІіЇїЄє]+)\s(?<y>20\d\d)/,
    delivered: /Data dor[eę]czenia:? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
    filledIn: /Data wype[lł]nienia \(dd\/mm\/rrrr\) (?<d>\d\d)\/(?<m>\d\d)\/(?<y>20\d\d)/,
  };

  const pad2 = n => String(n).padStart(2, '0');

  const monthNumber = name => MONTHS[String(name).toLowerCase()];

  const yearMonth = (year, monthName) => `${year}-${pad2(monthNumber(monthName))}`;

  const isPolishMonthName = word => POLISH_MONTH_NAMES.test(word.toLowerCase());

  function isoDate(y, m, d) {
    [y, m, d] = [+y, +m, +d];
    const valid = y > 2000 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
    return valid ? `${y}-${pad2(m)}-${pad2(d)}` : null;
  }

  const normalize = text =>
    String(text || '')
      .replace(/[   ]/g, ' ')
      .replace(/[‐-—]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();

  /** "2 2 - 0 9 - 2 0 2 5" (digits in form boxes) -> "22-09-2025". */
  const joinSpacedDigits = text =>
    String(text)
      .replace(/(\d)\s(?=\d|[-/.,]\s?\d)/g, '$1')
      .replace(/(\d)\s?([-/])\s?(?=\d)/g, '$1$2');

  /** First date matched by the patterns, each capturing y/m/d or a month name mn. */
  function findDate(text, patterns) {
    for (const pattern of patterns) {
      const g = pattern.exec(text)?.groups;
      if (!g) continue;
      const iso = isoDate(g.y, g.m ? +g.m : g.mn ? monthNumber(g.mn) : null, g.d || 1);
      if (iso) return iso;
    }
    return null;
  }

  /** "8 725,00" -> 8725, "-997,00" -> -997, "1,441.80" -> 1441.8 */
  function money(s) {
    if (s == null) return null;
    s = String(s).replace(/\s/g, '');
    s = /,\d{2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    const v = parseFloat(s);
    return Number.isNaN(v) ? null : Math.round(v * 100) / 100;
  }

  const fileNamePart = s =>
    String(s || '')
      .replace(/[/\\:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

  return { DATE, pad2, monthNumber, yearMonth, isPolishMonthName, isoDate, normalize, joinSpacedDigits, findDate, money, fileNamePart };
})();

const Month = (() => {
  const of = isoDate => String(isoDate).slice(0, 7);

  function shift(ym, by) {
    const index = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + by;
    return `${Math.floor(index / 12)}-${Text.pad2((index % 12) + 1)}`;
  }

  const previous = date => shift(of(date), -1);
  const next = ym => shift(ym, 1);

  function range(from, to) {
    const months = [];
    for (let m = from; m <= to; m = next(m)) months.push(m);
    return months;
  }

  const firstDay = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1);

  return { of, previous, next, range, firstDay };
})();
