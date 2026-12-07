/**
 * Document types. The first rule whose `when` matches the normalized text wins, so specific rules go first.
 *
 *   when       { all, any, none } regexes on the text
 *   extract    ({ text, tight, name, ext }) -> { date, period, amount, currency, number, variant, key, party, docType, data, notes }
 *   group      res -> key shared by a declaration, its confirmations and copies (one base name per group)
 *   secondary  takes its name and folder from the main document of its group (UPP, UPO, XML twins, copies)
 *   periodFromDate  period to use when the text does not state it
 *   place      res -> folder
 *
 * File name: <date>_<party>_<docType>[_<number>][_for-<period>][_<variant>].<ext>
 */

const Rules = (() => {
  const Place = {
    /** Periods/<YYYY>/<MM>/<section> of the period the document settles, else of its own date. */
    period: section => res => {
      const [year, month] = /^20\d\d-\d\d$/.test(res.period || '') ? res.period.split('-') : res.date.split('-');
      return `Periods/${year}/${month}/${section}`;
    },
    annual: res => `Periods/${res.period || res.date.slice(0, 4)}/Annual`,
    fixed: path => () => path,
  };

  const Group = {
    dra: res => `DRA|${res.period}|${res.key || '01'}`,
    byDate: prefix => res => `${prefix}|${res.date}`,
    zusForm: type => res => `ZFORM|${type || res.docType}|${res.date}`,
  };

  const vendorIn = text => CONFIG.vendors.find(v => v.re.test(text))?.party || null;
  const ANY_VENDOR = { test: text => !!vendorIn(text) };
  const OWNER = CONFIG.owner;
  const CLIENT = CONFIG.client;

  const Parse = {
    /** DRA (KEDU XML): health contribution base and amount, total due. */
    dra(text) {
      const base = /<X>[\s\S]*?<p5>([\d.]+)<\/p5>/.exec(text);
      const health = /<VI>\s?<p1>[\d.]+<\/p1>\s?<p2>([\d.]+)<\/p2>/.exec(text);
      const total = /<IX>\s?<p1>[\d.]+<\/p1>\s?<p2>([\d.]+)<\/p2>/.exec(text);
      return base && health ? { healthBase: +base[1], health: +health[1], total: total ? +total[1] : null } : null;
    },

    /** PIT-5 calculation (InFakt): year-to-date revenue, costs, income, social contributions. */
    pit5(text) {
      text = Text.normalize(text);
      const amount = '(\\d{1,3}(?: \\d{3})*,\\d\\d)';
      const totals = new RegExp(`Razem ${amount} ${amount} ${amount}`).exec(text);
      const social = new RegExp(`Sk[lł]adki na ubezpieczenie spo[lł]eczne\\.? ${amount} ${amount}`).exec(text);
      return totals
        ? { rev: Text.money(totals[1]), cost: Text.money(totals[2]), inc: Text.money(totals[3]), soc: social ? Text.money(social[2]) : 0 }
        : null;
    },
  };

  const ZUS_ACCOUNT_HOLDER = /Zak[lł]?ad Ubezpiecze[nń]? Spo[lł]?ecznych/i;
  const TAX_PAYMENT = /PIT|Urz[aą]d Skarbowy|mikrorachun/i;
  const zusPayment = date => ({ party: 'ZUS', section: 'ZUS', period: date ? Month.previous(date) : null });
  const taxPayment = date => ({ party: 'US', docType: 'PIT-Payment', section: 'PIT', period: date ? Month.previous(date) : null });
  const placeBySection = res => Place.period(res.section || 'Expenses')(res);

  const holidayMonth = text => {
    const m = /sk[lł]adek za (?<mn>[a-ząćęłńóśźż]+) (?<y>20\d\d)/i.exec(text);
    return m ? Text.yearMonth(m.groups.y, m.groups.mn) : null;
  };

  /** Page headings of a KPiR printout ("Wrzesień 2025"); every other date in the book is numeric. */
  const bookMonths = text => {
    const months = new Set();
    for (const m of text.matchAll(/([A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]+) (20\d\d)\b/g)) {
      if (Text.isPolishMonthName(m[1])) months.add(Text.yearMonth(m[2], m[1]));
    }
    return [...months].sort();
  };

  /** "Warsaw October 31, 2025": place and date of signing, as opposed to "dated October 28, 2025" in references. */
  const SIGNED_AT =
    /\p{Lu}\p{Ll}+ (?<mn>January|February|March|April|May|June|July|August|September|October|November|December) (?<d>\d{1,2}), (?<y>20\d\d)/u;

  const contractDocType = heading => {
    const numbered = [
      [/ADDENDUM No\.? ?(\d+)/i, 'Addendum'],
      [/APPENDIX No\.? ?(\d+)/i, 'Appendix'],
      [/LICENSE RIGHTS NO\.? ?(\d+)/i, 'Act'],
    ];
    for (const [re, type] of numbered) {
      const m = re.exec(heading);
      if (m) return `${type}-${Text.pad2(m[1])}`;
    }
    return /ACCEPTANCE AND TRANSFER.{0,40}CERTIFICATE/i.test(heading) ? 'Acceptance-Certificate' : 'License-Agreement';
  };

  /** Invoice layouts that need their own reading; any other invoice is read by the Polish standard labels. */
  const INVOICE_LAYOUTS = [
    {
      // FlexiSpot (Germany): issue date is the third date on the page, number after "FAKTURA"
      match: /Flexispot/i,
      read: text => {
        const dates = text.match(/20\d\d-\d\d-\d\d/g) || [];
        return { date: dates[2] || dates[0] || null, number: (/FAKTURA ([0-9A-Z]{8,})/.exec(text) || [])[1] };
      },
    },
  ];

  const readInvoice = text => {
    const layout = INVOICE_LAYOUTS.find(l => l.match.test(text));
    if (layout) return layout.read(text);
    return {
      date: Text.findDate(text, [
        /Data wystawienia:? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/i,
        /(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d) Data wystawienia/i,
        /Data wystawienia (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/i,
        Text.DATE.ymd,
      ]),
      number: (/(?:Faktura(?: VAT)?|Nr) (?:nr )?([A-Z]{0,4}[0-9]+\/[0-9]+\/20\d\d|[A-Z]{1,4}\/[0-9/]+)/i.exec(text) || [])[1],
    };
  };

  const list = [
    /* ZUS: monthly declarations (DRA) */
    {
      id: 'ZUS_DRA_UPP',
      ext: ['pdf', 'zip', 'xml'],
      party: 'ZUS',
      docType: 'DRA',
      secondary: true,
      when: { all: [/Po[sś]wiadczenie/i, /Identyfikator ZUS DRA/i] },
      extract: ({ text, ext }) => {
        const id = /Identyfikator ZUS DRA[\s\S]{0,160}?(\d\d) (\d\d)-(20\d\d)/.exec(text);
        return {
          date: Text.findDate(text, [Text.DATE.delivered, /DataOdbioru>?(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/, Text.DATE.ymd]),
          period: id ? `${id[3]}-${id[2]}` : null,
          variant: 'UPP',
          key: id ? id[1] : null,
          data: ext === 'zip' ? Parse.dra(text) : null,
        };
      },
      group: Group.dra,
      place: Place.period('ZUS'),
    },
    {
      id: 'ZUS_DRA_KEDU_XML',
      ext: ['xml'],
      party: 'ZUS',
      docType: 'DRA',
      when: { all: [/<KEDU/i, /ZUSDRA/] },
      extract: ({ text }) => {
        const id = /<ZUSDRA[^>]*>\s?<I>\s?<p1>\d+<\/p1>\s?<p2>\s?<p1>(\d\d)<\/p1>\s?<p2>(20\d\d-\d\d)<\/p2>/.exec(text);
        const total = /<IX>\s?<p1>[\d.]+<\/p1>\s?<p2>([\d.]+)<\/p2>/.exec(text);
        return {
          date: Text.findDate(text, [
            /<XIII>\s?<p1>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
            /data_utworzenia_KEDU>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
          ]),
          period: id ? id[2] : null,
          amount: total ? +total[1] : null,
          variant: id && id[1] !== '01' ? `Correction-${id[1]}` : null,
          key: id ? id[1] : null,
          data: Parse.dra(text),
        };
      },
      group: Group.dra,
      place: Place.period('ZUS'),
    },
    {
      id: 'ZUS_DRA_INFAKT_COPY',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'DRA',
      secondary: true,
      when: { all: [new RegExp(`^6 01 \\d{6} ${OWNER.nip}`)] },
      extract: ({ text }) => {
        const id = /^6 (\d\d) (\d\d)(20\d\d)/.exec(text);
        return { period: id ? `${id[3]}-${id[2]}` : null, variant: 'InFakt-Copy', key: id ? id[1] : null };
      },
      group: Group.dra,
      place: Place.fixed(FOLDER.duplicates),
    },
    {
      id: 'ZUS_DRA_PDF',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'DRA',
      when: { all: [/DEKLARACJA ROZLICZENIOWA/i, /ZUS DRA/] },
      extract: ({ tight }) => {
        const id = /Identyfikator deklaracji \(numer\/mm\/rrrr\).{0,140}?(\d{2})(\d{2})\/(20\d{2})/.exec(tight);
        return {
          period: id ? `${id[3]}-${id[2]}` : null,
          variant: id && id[1] !== '01' ? `Correction-${id[1]}` : null,
          key: id ? id[1] : null,
        };
      },
      group: Group.dra,
      place: Place.period('ZUS'),
    },

    /* ZUS: contribution holiday (wakacje składkowe) */
    {
      id: 'ZUS_RWS_UPP',
      ext: ['pdf', 'xml'],
      party: 'ZUS',
      docType: 'RWS-Request',
      secondary: true,
      when: { all: [/Po[sś]wiadczenie/i, /Wniosek RWS/i] },
      extract: ({ text }) => ({ date: Text.findDate(text, [Text.DATE.delivered, Text.DATE.ymd]), variant: 'UPP' }),
      group: Group.byDate('RWS'),
      place: Place.period('ZUS'),
    },
    {
      id: 'ZUS_RWS_REQUEST',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'RWS-Request',
      when: { all: [/RWS/, /Wniosek o zwolnienie z obowi[aą]zku op[lł]acenia sk[lł]adek/i] },
      extract: ({ text }) => {
        const m = /Miesi[aą]c i rok:? (\d\d)\.(20\d\d)/.exec(text);
        return { period: m ? `${m[2]}-${m[1]}` : null };
      },
      group: Group.byDate('RWS'),
      place: Place.period('ZUS'),
    },
    {
      id: 'ZUS_RWS_DECISION',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'RWS-Decision',
      when: { all: [/Dotyczy: wniosku o zwolnienie z op[lł]acenia/i] },
      extract: ({ text }) => ({ date: Text.findDate(text, [Text.DATE.dmyWords]), period: holidayMonth(text) }),
      group: Group.byDate('ZUSIN'),
      place: Place.period('ZUS'),
    },
    {
      id: 'ZUS_RWS_INSTRUCTIONS',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'RWS-Instructions',
      when: { all: [/zwolnili[sś]my Pana z obowi[aą]zku op[lł]acenia sk[lł]adek/i] },
      extract: ({ text }) => ({ date: Text.findDate(text, [Text.DATE.dmyWords]), period: holidayMonth(text) }),
      place: Place.period('ZUS'),
    },

    /* ZUS: registration forms */
    {
      id: 'ZUS_FORM_UPP',
      ext: ['pdf', 'zip', 'xml'],
      party: 'ZUS',
      secondary: true,
      when: { all: [/Po[sś]wiadczenie/i], any: [/ZUS ZUA/, /ZUS ZWUA/, /ZUS ZZA/] },
      extract: ({ text }) => ({
        docType: /ZUS ZWUA/.test(text) ? 'ZWUA' : /ZUS ZUA/.test(text) ? 'ZUA' : 'ZZA',
        date: Text.findDate(text, [Text.DATE.delivered, Text.DATE.ymd]),
        variant: 'UPP',
      }),
      group: Group.zusForm(),
      place: Place.fixed('Company/ZUS'),
    },
    {
      id: 'ZUS_ZWUA',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'ZWUA',
      when: { all: [/WYREJESTROWANIE Z UBEZPIECZE[NŃ]/i, /ZUS ZWUA/] },
      extract: ({ tight }) => ({ date: Text.findDate(tight, [Text.DATE.filledIn]) }),
      group: Group.zusForm('ZWUA'),
      place: Place.fixed('Company/ZUS'),
    },
    {
      id: 'ZUS_ZUA',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'ZUA',
      when: { all: [/ZUS ZUA/, /ZG[LŁ]OSZENIE DO UBEZPIECZE[NŃ]/i] },
      extract: ({ tight }) => ({ date: Text.findDate(tight, [Text.DATE.filledIn]) }),
      group: Group.zusForm('ZUA'),
      place: Place.fixed('Company/ZUS'),
    },
    {
      id: 'ZUS_ZZA_XML',
      ext: ['xml'],
      party: 'ZUS',
      docType: 'ZZA',
      when: { all: [/CEIDG-ZUS/, /ZUSZZA/] },
      extract: ({ text }) => ({ date: Text.findDate(text, [/<p3>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)<\/p3>/]) }),
      group: Group.zusForm('ZZA'),
      place: Place.fixed('Company/ZUS'),
    },
    {
      id: 'ZUS_ZZA',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'ZZA',
      when: { all: [/ZUS ZZA/, /UBEZPIECZENIA ZDROWOTNEGO/i], none: [/CEIDG-1 Wniosek/i] },
      extract: ({ tight }) => ({
        date: Text.findDate(tight, [
          Text.DATE.filledIn,
          /Data nadania \(dd ?\/ ?mm ?\/ ?rrrr\) 04\. Nalepka .{1,3} ?(?<d>\d\d)(?<m>\d\d)(?<y>20\d\d)/,
        ]),
      }),
      group: Group.zusForm('ZZA'),
      place: Place.fixed('Company/ZUS'),
    },

    /* ZUS: letters */
    {
      id: 'ZUS_LETTER_OUT_UPP',
      ext: ['pdf', 'xml'],
      party: 'ZUS',
      docType: 'Letter-Out',
      secondary: true,
      when: { all: [/Po[sś]wiadczenie/i, /Pismo og[oó]lne POG/i] },
      extract: ({ text }) => ({ date: Text.findDate(text, [Text.DATE.delivered, Text.DATE.ymd]), variant: 'UPP' }),
      group: Group.byDate('ZUSOUT'),
      place: Place.fixed('Company/ZUS'),
    },
    {
      id: 'ZUS_IN_UPO',
      ext: ['pdf', 'xml'],
      party: 'ZUS',
      docType: 'Letter',
      secondary: true,
      when: { any: [/Po[sś]wiadczenie Odbioru/i, /DataOdbioru/], all: [/Zak[lł]ad Ubezpiecze[nń] Spo[lł]ecznych|>ZUS</i] },
      extract: ({ text }) => ({
        date: Text.findDate(text, [
          /Data odbioru:? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/i,
          /DataOdbioru>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
          Text.DATE.ymd,
        ]),
        variant: 'UPO',
      }),
      group: Group.byDate('ZUSIN'),
      place: Place.fixed('Company/ZUS'),
    },
    {
      id: 'ZUS_LETTER_XML',
      ext: ['xml'],
      party: 'ZUS',
      docType: 'Letter',
      secondary: true,
      when: { all: [/<\w+:Tytul>Pismo ZUS/] },
      group: Group.byDate('ZUSIN'),
      place: Place.fixed('Company/ZUS'),
    },
    {
      id: 'ZUS_ANNUAL_INFO',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'Annual-Info',
      when: { all: [/ustalili[sś]my na Pana koncie saldo/i] },
      extract: ({ text }) => ({ period: (/na 31 grudnia (20\d\d)/.exec(text) || [])[1] }),
      place: Place.annual,
    },
    {
      id: 'ZUS_HEALTH_OVERPAYMENT',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'Health-Overpayment',
      when: { all: [/rocznej nadp[lł]aty sk[lł]adki na ubezpieczenie zdrowotne/i] },
      extract: ({ text }) => ({
        date: Text.findDate(text, [Text.DATE.dmyWords, Text.DATE.dmy]),
        period: (/zdrowotne za rok (20\d\d)/i.exec(text) || [])[1],
        amount: Text.money((/w wysoko[sś]ci:? ?([\d ]+,\d\d) ?z[lł]/i.exec(text) || [])[1]),
      }),
      group: Group.byDate('ZUSIN'),
      place: Place.annual,
    },
    {
      id: 'ZUS_LETTER',
      ext: ['pdf'],
      party: 'ZUS',
      docType: 'Letter',
      when: {
        all: [/Szanowny Panie/i, new RegExp(`${OWNER.nip}|${OWNER.surname}`)],
        any: [/Oddzia[lł] w /i, /Inspektorat/i, /Zak[lł]ad Ubezpiecze[nń]/i, /PUE/],
      },
      extract: ({ text }) => ({
        date: Text.findDate(text, [/(?:Warszawa|Piaseczno),? (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/, Text.DATE.dmyWords, Text.DATE.dmy]),
      }),
      group: Group.byDate('ZUSIN'),
      place: Place.fixed('Company/ZUS'),
    },

    /* Books and tax office */
    {
      id: 'KPIR_BOOK',
      ext: ['pdf'],
      party: 'JDG',
      docType: 'KPiR',
      when: { all: [/Podatkowa Ksi[eę]ga Przychod[oó]w i Rozchod[oó]w/i], none: [/Zestawienie KPiR/i] },
      extract: ({ text }) => {
        const months = bookMonths(text);
        const years = [...new Set(months.map(m => m.slice(0, 4)))];
        return {
          period: months.length === 1 ? months[0] : years.length === 1 ? years[0] : null,
          notes: months.length > 1 ? [`months ${months[0]}..${months[months.length - 1]}`] : [],
        };
      },
      place: res => (/^\d{4}$/.test(res.period || '') ? Place.annual(res) : Place.period('PIT')(res)),
    },
    {
      id: 'KPIR_SUMMARY',
      ext: ['pdf'],
      party: 'JDG',
      docType: 'KPiR-Summary',
      when: { all: [/Zestawienie KPiR/i] },
      extract: ({ text }) => ({ date: Text.findDate(text, [Text.DATE.dmyWords]), period: (/za rok (20\d\d)/i.exec(text) || [])[1] }),
      place: Place.annual,
    },
    {
      id: 'PIT36',
      ext: ['pdf'],
      party: 'US',
      docType: 'PIT-36',
      when: { all: [/PIT-36 \(\d+\)/] },
      extract: () => ({ notes: ['tax year = previous year of filing date'] }),
      periodFromDate: date => String(+date.slice(0, 4) - 1),
      place: Place.annual,
    },
    {
      id: 'PIT5_CALC',
      ext: ['pdf'],
      party: 'US',
      docType: 'PIT-5',
      when: { all: [/Obliczanie zaliczki na podatek dochodowy/i] },
      extract: ({ text }) => {
        const month = /\(dawniej PIT-5\) (?<mn>[A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]+) (?<y>20\d\d)/.exec(text);
        const due = /Nale[zż]na zaliczka za miesi[aą]c[^0-9]{0,40}([\d ]+,\d\d)/i.exec(text);
        return {
          period: month ? Text.yearMonth(month.groups.y, month.groups.mn) : null,
          amount: due ? Text.money(due[1]) : null,
          data: Parse.pit5(text),
        };
      },
      place: Place.period('PIT'),
    },
    {
      id: 'PIT_PAYMENT_AUTOPAY',
      ext: ['pdf'],
      party: 'US',
      docType: 'PIT-Payment',
      when: { all: [/Autopay/, /Symbol: PIT/] },
      extract: ({ text }) => {
        const date = Text.findDate(text, [/z[lł]o[zż]enia zlecenia p[lł]atniczego: (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/]);
        const declaration = /Deklaracja: (\d\d)M(\d\d)/.exec(text);
        return {
          date,
          amount: Text.money((/Kwota ca[lł]kowita: ([\d ]+,\d\d)/.exec(text) || [])[1]),
          period: declaration ? `20${declaration[1]}-${declaration[2]}` : date ? Month.previous(date) : null,
        };
      },
      place: Place.period('PIT'),
    },
    {
      id: 'CFR1',
      ext: ['pdf'],
      party: 'US',
      docType: 'CFR-1',
      when: { all: [/CFR-1/, /ZA[SŚ]WIADCZENIE O MIEJSCU ZAMIESZKANIA/i] },
      extract: ({ text }) => ({ date: Text.findDate(text, [/WARSZAWA, (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/, Text.DATE.dmy]) }),
      place: Place.fixed('Company/Tax'),
    },
    {
      id: 'CFR1_APPLICATION',
      ext: ['pdf'],
      party: 'US',
      docType: 'CFR-1-Application',
      when: { all: [/Wniosek o wydanie za[sś]wiadczenia o miejscu zamieszkania/i] },
      place: Place.fixed('Company/Tax'),
    },
    {
      id: 'US_TAXPAYER_REPORT',
      ext: ['pdf'],
      party: 'US',
      docType: 'Taxpayer-Report',
      when: { all: [/e-Urz[aą]d Skarbowy/, /Raport podatnika/] },
      place: Place.fixed('Company/Tax'),
    },

    /* CEIDG */
    {
      id: 'CEIDG_UPO_PDF',
      ext: ['pdf'],
      party: 'CEIDG',
      docType: 'Application',
      secondary: true,
      when: { all: [/URZ.DOWE PO.WIADCZENIE ODBIORU/i, /Ministerstwo Rozwoju/i] },
      extract: ({ text }) => ({
        date: Text.findDate(text, [/Data i czas dor[eę]czenia: (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/]),
        variant: 'UPO',
      }),
      group: Group.byDate('CEIDG'),
      place: Place.fixed('Company/CEIDG'),
    },
    {
      id: 'CEIDG_UPO_XML',
      ext: ['xml'],
      party: 'CEIDG',
      docType: 'Application',
      secondary: true,
      when: { all: [/ceidg\.gov\.pl\/CEIDG\/Xsl/i, /<upo/] },
      extract: ({ text }) => ({ date: Text.findDate(text, [/<doc_creation_date>(?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/]), variant: 'UPO' }),
      group: Group.byDate('CEIDG'),
      place: Place.fixed('Company/CEIDG'),
    },
    {
      id: 'CEIDG_APPLICATION',
      ext: ['pdf'],
      party: 'CEIDG',
      when: { all: [/CEIDG-1 Wniosek do Centralnej Ewidencji/i] },
      extract: ({ text, tight }) => ({
        docType: /✕ Wniosek o wpis do CEIDG/.test(text) ? 'Application-Register' : 'Application-Update',
        date: Text.findDate(tight, [/Data z[lł]o[zż]enia(?: wniosku)? (?<d>\d\d)-(?<m>\d\d)-(?<y>20\d\d)/]),
      }),
      group: Group.byDate('CEIDG'),
      place: Place.fixed('Company/CEIDG'),
    },
    {
      id: 'CEIDG_EXTRACT',
      ext: ['pdf'],
      party: 'CEIDG',
      docType: 'Extract',
      when: { all: [/Centralna Ewidencja i Informacja o Dzia[lł]alno[sś]ci Gospodarczej Rzeczypospolitej Polskiej/i] },
      extract: ({ text }) => ({
        date: Text.findDate(text, [/(?:wygenerowano|was generated):? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/]),
        variant: /Basic information/.test(text) ? 'EN' : 'PL',
      }),
      place: Place.fixed('Company/CEIDG'),
    },

    /* Bank */
    {
      id: 'BANK_DETAILS',
      ext: ['pdf'],
      docType: 'Account-Details',
      when: { any: [/Dane do przelewu zagranicznego/i, /Data for a foreign transfer/i] },
      extract: ({ text }) => ({
        party: /Santander/i.test(text) ? 'Santander' : /Erste/i.test(text) ? 'Erste' : 'Bank',
        date: Text.findDate(text, [Text.DATE.dmy]),
        variant: /Data for a foreign transfer/i.test(text) ? 'EN' : 'PL',
      }),
      place: Place.fixed('Company/Bank'),
    },

    /* Contracts */
    ...(CLIENT?.contract
      ? [
          {
            id: 'CLIENT_CONTRACT_DOCS',
            ext: ['pdf'],
            party: CLIENT.name,
            when: { all: [CLIENT.contract], any: [CLIENT.re], none: [/Faktura\/Invoice/i, /Transaction details|Print-out date/i] },
            extract: ({ text }) => ({ docType: contractDocType(text.slice(0, 160)), date: Text.findDate(text, [SIGNED_AT]) }),
            place: Place.fixed(`Contracts/${CLIENT.name}`),
          },
        ]
      : []),
    {
      id: 'VENDOR_CONTRACT',
      ext: ['pdf'],
      docType: 'Contract',
      when: { all: [/Umowa nr/i, ANY_VENDOR] },
      extract: ({ text }) => ({
        party: vendorIn(text),
        date: Text.findDate(text, [/Zawarta w dniu (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/]),
      }),
      place: res => `Contracts/${res.party}`,
    },
    {
      id: 'VENDOR_TERMS',
      ext: ['pdf'],
      docType: 'Terms',
      when: { all: [/Regulamin [sś]wiadczenia us[lł]ugi/i, ANY_VENDOR] },
      extract: ({ text }) => ({ party: vendorIn(text) }),
      place: res => `Contracts/${res.party}`,
    },
    {
      id: 'VENDOR_PRIVACY',
      ext: ['pdf'],
      docType: 'Privacy-Policy',
      when: { all: [/PRZETWARZANIA DANYCH OSOBOWYCH/i, ANY_VENDOR] },
      extract: ({ text }) => ({ party: vendorIn(text) }),
      place: res => `Contracts/${res.party}`,
    },

    /* Income */
    ...(CLIENT
      ? [
          {
            id: 'CLIENT_INVOICE',
            ext: ['pdf'],
            party: CLIENT.name,
            docType: 'Invoice',
            when: { all: [/Faktura\/Invoice/i, CLIENT.re] },
            extract: ({ text }) => {
              const total = /(?:Razem do zap[lł]aty|Total due|DO ZAP[LŁ]ATY)[^0-9]{0,40}([\d ]+,\d\d) ?([A-Z]{3})?/i.exec(text);
              return {
                number: (/Nr\/No\.? ([0-9]+\/[0-9]+\/20\d\d)/.exec(text) || [])[1],
                date: Text.findDate(text, [Text.DATE.ymd]),
                amount: total ? Text.money(total[1]) : null,
                currency: total?.[2] ? total[2] : 'PLN',
              };
            },
            place: Place.period('Income'),
          },
        ]
      : []),

    /* Bank transfers */
    {
      id: 'BANK_TRANSFER',
      ext: ['pdf'],
      docType: 'Payment',
      when: { all: [/Transaction details/i, /Recipient information/i] },
      extract: ({ text, name }) => {
        const field = re => (re.exec(text) || [])[1] || '';
        const recipient = field(/Recipient information name and surname: (.{0,120}?) account number/i);
        const sender = field(/Sender information name and surname: (.{0,120}?) account number/i);
        const reference = field(/reference: (.{0,160}?) amount:/i);
        const amount = /amount: (-?[\d ]+,\d\d) ([A-Z]{3})/i.exec(text);
        const date = Text.findDate(text, [
          /transaction date: (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/i,
          /(?<d>\d\d)-(?<m>\d\d)-(?<y>20\d\d)/,
          Text.DATE.dmy,
        ]);
        const out = { date, amount: amount ? Text.money(amount[1]) : null, currency: amount ? amount[2] : null };
        if (ZUS_ACCOUNT_HOLDER.test(recipient) || /6000 ?0002 ?026/.test(text)) return Object.assign(out, zusPayment(date));
        if (TAX_PAYMENT.test(reference + recipient)) return Object.assign(out, taxPayment(date));
        const incoming = new RegExp(OWNER.surname, 'i').test(recipient);
        const counterparty = incoming ? sender : recipient;
        out.party = vendorIn(incoming ? sender : `${recipient} ${reference}`) || 'Unknown';
        out.section = incoming ? 'Income' : 'Expenses';
        if (/Verification|weryfikac/i.test(`${text} ${name}`)) out.variant = 'Verification';
        if (out.party === 'Unknown') out.notes = [`counterparty not recognised: ${counterparty.slice(0, 60)}`];
        return out;
      },
      place: placeBySection,
    },
    {
      id: 'BANK_STATEMENT_ITEM',
      ext: ['pdf'],
      docType: 'Payment',
      when: { all: [/Print-out date/i, /Transaction date/i] },
      extract: ({ text }) => {
        const m = /(-?[\d ]+,\d\d) ([A-Z]{3}) (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/.exec(text);
        const date = m ? Text.isoDate(m.groups.y, m.groups.m, m.groups.d) : null;
        const amount = m ? Text.money(m[1]) : null;
        const out = { date, amount, currency: m ? m[2] : null };
        if ((/RACHUNEK ZUS/i.test(text) || ZUS_ACCOUNT_HOLDER.test(text)) && amount < 0) return Object.assign(out, zusPayment(date));
        if (TAX_PAYMENT.test(text) && amount < 0) return Object.assign(out, taxPayment(date));
        out.party = vendorIn(text.replace(new RegExp(`${OWNER.surname}.{0,80}`, 'i'), '')) || 'Unknown';
        out.section = amount > 0 ? 'Income' : 'Expenses';
        return out;
      },
      place: placeBySection,
    },

    /* Expenses */
    {
      id: 'EXPENSE_INVOICE',
      ext: ['pdf'],
      docType: 'Invoice',
      when: {
        any: [/Faktura/i, /Invoice/i, /Pro ?forma/i],
        all: [new RegExp(`Nabywca[\\s\\S]{0,400}${OWNER.nip}|${OWNER.nip}[\\s\\S]{0,400}Nabywca|${OWNER.surname}`, 'i')],
      },
      extract: ({ text }) => {
        const party = vendorIn(text) || 'Unknown';
        const { date, number } = readInvoice(text);
        const total = /(?:Razem do zap[lł]aty|DO ZAP[LŁ]ATY|Do zap[lł]aty):? ([\d .]+,\d\d)/i.exec(text);
        return {
          party,
          docType: /pro ?forma|Dokument dla zam[oó]wienia/i.test(text) ? 'Proforma' : 'Invoice',
          date,
          number: number || null,
          amount: total ? Text.money(total[1]) : null,
          notes: party === 'Unknown' ? ['vendor not recognised'] : [],
        };
      },
      place: Place.period('Expenses'),
    },
  ];

  return { list, parse: Parse };
})();
