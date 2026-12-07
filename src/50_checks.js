/**
 * Pure checks over Index rows. Rows are normalized: date 'yyyy-MM-dd', period 'yyyy-MM' or 'yyyy',
 * amount number or '', data = parsed DRA / PIT-5 figures or null.
 */
const Checks = (() => {
  const round2 = x => Math.round(x * 100) / 100;
  const near = (a, b) => Math.abs(a - b) < 0.01;
  const total = rows => round2(rows.reduce((s, r) => s + (r.amount === '' ? 0 : Math.abs(+r.amount)), 0));
  const isConfirmationOrCopy = r => /_UP[OP]|InFakt-Copy/.test(r.fileName);
  const isReadableDeclaration = r => !isConfirmationOrCopy(r) && !/\.xsl$|\.zip$/.test(r.fileName);
  const isCorrection = r => /Correction/.test(r.fileName);

  /** Worst of the statuses; 'na' and 'info' do not count. */
  const worst = statuses => (statuses.includes('bad') ? 'bad' : statuses.includes('warn') ? 'warn' : 'ok');

  /**
   * One record per month: the client's invoice and its payment, and the declarations filed in it
   * for the previous month (DRA, ZUS payment, PIT-5, PIT payment, health base).
   * adjustments: [{ month, party, amount }] explaining known differences.
   */
  function monthly(rows, adjustments, months) {
    const adjusted = (party, month) =>
      round2(adjustments.filter(a => a.party === party && a.month === month).reduce((s, a) => s + a.amount, 0));
    const pick = test => rows.filter(test);
    const declarations = declarationData(rows);
    const client = CONFIG.client ? CONFIG.client.name : null;

    return months.map(month => {
      const period = Month.previous(month);
      const ofClient = type => pick(r => client && r.party === client && r.docType === type && r.date.slice(0, 7) === month);
      const forPeriod = test => pick(r => r.period === period && test(r));
      const draDocs = forPeriod(r => r.docType === 'DRA' && isReadableDeclaration(r) && !isCorrection(r));
      const dra = declarations.dra[period];
      const record = {
        month,
        period,
        invoiced: total(ofClient('Invoice')),
        received: total(ofClient('Payment')),
        fee: adjusted(client, month),
        dra: dra?.total ? dra.total : total(draDocs.filter(r => /\.xml$/.test(r.fileName))),
        hasDra: draDocs.length > 0,
        hasUpp: forPeriod(r => r.docType === 'DRA' && /_UPP/.test(r.fileName)).length > 0,
        zusPaid: total(forPeriod(r => r.party === 'ZUS' && r.docType === 'Payment')),
        offset: adjusted('ZUS', period),
        pit5: total(forPeriod(r => r.docType === 'PIT-5')),
        pitPaid: total(forPeriod(r => r.docType === 'PIT-Payment')),
        holiday: forPeriod(r => /RWS-Decision/.test(r.docType)).length > 0,
        health: healthBase(period, declarations),
      };
      record.diffPct =
        record.invoiced && record.received ? ((record.received + record.fee - record.invoiced) / record.invoiced) * 100 : null;
      return Object.assign(record, judgeMonth(record));
    });
  }

  function judgeMonth(v) {
    const { expectedDiffPct, tolerancePct } = CONFIG.client || {};
    const st = {},
      issues = [];
    const check = (key, status, issue) => {
      st[key] = status;
      if (issue && (status === 'bad' || status === 'warn')) issues.push(issue);
    };

    check(
      'invoice',
      !CONFIG.client || (v.month === CONFIG.firstMonth && !v.invoiced) ? 'na' : v.invoiced ? 'ok' : 'bad',
      'no client invoice',
    );
    check('received', !v.invoiced ? 'na' : v.received ? 'ok' : 'bad', 'invoice not paid / no bank confirmation');
    check(
      'diff',
      v.diffPct === null ? 'na' : Math.abs(v.diffPct - expectedDiffPct) <= tolerancePct ? 'ok' : 'warn',
      v.diffPct !== null && `received ${v.diffPct.toFixed(1)}% vs invoice (usual ${expectedDiffPct}%)`,
    );
    if (v.fee) issues.push(`bank fee ${v.fee.toFixed(2)} (Adjustments)`);
    check('dra', v.hasDra ? 'ok' : 'bad', `no DRA for ${v.period}`);
    check('upp', !v.hasDra ? 'na' : v.hasUpp ? 'ok' : 'bad', `no UPP for DRA ${v.period}`);
    const zusMatches = !v.dra || near(v.dra, v.zusPaid + v.offset);
    check(
      'zus',
      !v.zusPaid && v.holiday ? 'na' : v.zusPaid && zusMatches ? 'ok' : 'bad',
      !v.zusPaid
        ? `no ZUS payment for ${v.period}`
        : `ZUS paid ${v.zusPaid.toFixed(2)}${v.offset ? ` + offset ${v.offset.toFixed(2)}` : ''} vs DRA ${v.dra.toFixed(2)}`,
    );
    st.offset = v.offset ? 'info' : 'na';
    if (v.offset) issues.push(`ZUS offset ${v.offset.toFixed(2)} (Adjustments)`);
    check(
      'pit',
      !v.pit5 ? 'na' : v.pitPaid && near(v.pit5, v.pitPaid) ? 'ok' : 'bad',
      !v.pitPaid ? `no PIT payment for ${v.period}` : `PIT paid ${v.pitPaid} vs PIT-5 ${v.pit5}`,
    );
    check(
      'health',
      v.health.status,
      v.health.status === 'warn' &&
        `health base in DRA ${v.health.base.toFixed(2)} ≠ income of ${v.health.incomeMonth} ${v.health.expected.toFixed(2)}`,
    );
    st.status = worst([st.invoice, st.received, st.diff, st.dra, st.upp, st.zus, st.pit, st.health]);
    return { st, issues };
  }

  /** DRA figures by period (the declaration XML wins over the copy in the UPP zip) and PIT-5 year-to-date figures by period. */
  function declarationData(rows) {
    const dra = {},
      pit5 = {};
    rows.forEach(r => {
      const isXml = /\.xml$/i.test(r.fileName);
      if (r.docType === 'DRA' && !isCorrection(r) && (isXml || /_UPP\.zip$/i.test(r.fileName)) && (!dra[r.period] || isXml)) {
        dra[r.period] = r.data || dra[r.period];
      }
      if (r.docType === 'PIT-5') pit5[r.period] = r.data;
    });
    return { dra, pit5 };
  }

  /** Składka zdrowotna (skala): the DRA for a month is based on the income of the month before (difference of PIT-5 year-to-date figures). */
  function healthBase(period, { dra, pit5 }) {
    const declared = dra[period],
      incomeMonth = Month.previous(period);
    const upTo = pit5[incomeMonth];
    const before = /-01$/.test(incomeMonth) ? { inc: 0, soc: 0 } : pit5[Month.previous(incomeMonth)];
    if (!declared || !upTo || !before) return { status: 'na' };
    const expected = round2(upTo.inc - upTo.soc - (before.inc - before.soc));
    const ok = near(declared.healthBase, expected) || (expected < declared.healthBase && CONFIG.healthMinimums.includes(declared.health));
    return { status: ok ? 'ok' : 'warn', expected, base: declared.healthBase, incomeMonth };
  }

  /** Annual documents per year; each item is judged only after its deadline in the next year. */
  const YEAR_END = [
    { key: 'kpir', label: 'KPiR', due: '01-21', missing: 'bad', test: (r, y) => r.docType === 'KPiR' && r.period === y },
    {
      key: 'taxCert',
      label: 'tax certificate from the client',
      due: '04-01',
      missing: 'warn',
      test: (r, y) => r.docType === 'Nonresident-Tax' && r.period === y,
    },
    { key: 'pit36', label: 'PIT-36', due: '05-01', missing: 'bad', test: (r, y) => r.docType === 'PIT-36' && r.period === y },
    {
      key: 'health',
      label: 'DRA for April (annual health settlement)',
      due: '05-21',
      missing: 'bad',
      test: (r, y) => r.docType === 'DRA' && r.period === `${+y + 1}-04`,
    },
  ];
  const MONTHS_DUE = '01-21';

  function annual(rows, monthRecords, today) {
    const documents = rows.filter(r => !isConfirmationOrCopy(r));
    const firstYear = +CONFIG.firstMonth.slice(0, 4);
    const years = [];
    for (let y = firstYear; y <= +today.slice(0, 4); y++) years.push(String(y));

    return years.map(year => {
      const next = +year + 1,
        st = {},
        issues = [];
      const dueAt = mmdd => today >= `${next}-${mmdd}`;

      const months = Month.range(year === String(firstYear) ? CONFIG.firstMonth : `${year}-01`, `${year}-12`);
      const statuses = months.map(m => (monthRecords.find(r => r.month === m) || { st: {} }).st.status);
      const okCount = statuses.filter(s => s === 'ok').length;
      st.months = !dueAt(MONTHS_DUE)
        ? 'na'
        : okCount === months.length
          ? 'ok'
          : statuses.includes('bad') || statuses.includes(undefined)
            ? 'bad'
            : 'warn';
      if (st.months === 'bad' || st.months === 'warn') issues.push(`${year}: months OK ${okCount}/${months.length} (see Monthly)`);

      const certificateDue =
        !!CONFIG.client &&
        CONFIG.client.taxCertificate &&
        documents.some(r => r.party === CONFIG.client.name && r.docType === 'Invoice' && r.date.slice(0, 4) === year);
      YEAR_END.forEach(item => {
        if (item.key === 'taxCert' && !certificateDue) {
          st.taxCert = 'na';
          return;
        }
        const present = documents.some(r => item.test(r, year));
        st[item.key] = present ? 'ok' : dueAt(item.due) ? item.missing : 'na';
        if (!present && dueAt(item.due)) issues.push(`${year}: no ${item.label}`);
      });

      const all = ['months'].concat(YEAR_END.map(i => i.key)).map(k => st[k]);
      st.status = all.includes('bad') ? 'bad' : all.includes('warn') ? 'warn' : all.includes('na') ? 'na' : 'ok';
      return { year, months: `${okCount}/${months.length}`, keepUntil: `${+year + 6}-12-31`, st, issues };
    });
  }

  /** Indexed files that must still be in the archive. */
  const tracked = rows => rows.filter(r => r.fileId && r.status !== 'duplicate' && r.status !== 'deleted');

  /** Tracked files that are gone, in the trash or changed since filing. meta: fileId -> { sha256Checksum, trashed } | { missing }. */
  function integrity(rows, meta) {
    return tracked(rows)
      .map(r => {
        const m = meta[r.fileId] || { missing: true },
          where = `${r.folder}/${r.fileName}`;
        if (m.missing) return `MISSING: ${where}`;
        if (m.trashed) return `in trash: ${where}`;
        if (r.sha256 && m.sha256Checksum && m.sha256Checksum !== r.sha256) return `CHANGED: ${where}`;
        return null;
      })
      .filter(Boolean);
  }

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  function monthlyReport({ records, month, unsorted, integrity: problems, link }) {
    const record = records.find(r => r.month === month);
    const issues = record ? record.issues.filter(x => !/\(Adjustments\)$/.test(x)) : [`no data for ${month}`];
    const ok = !!record && record.st.status === 'ok' && !unsorted && !problems.length;
    const mark = ok ? '✅' : '❌';
    const lines = [`Status: ${mark}`, `Period: ${month}`, `Unsorted files: ${unsorted}`, `Integrity problems: ${problems.length || '-'}`];
    if (!ok && issues.length) lines.push('', 'Issues:', ...issues.map(x => `- ${x}`));
    if (problems.length) lines.push('', 'Integrity:', ...problems.map(x => `- ${x}`));
    lines.push('', `Monthly sheet: ${link}`);
    const count = (ok ? 0 : issues.length) + (unsorted ? 1 : 0) + problems.length;
    return { subject: `${mark} JDG - Monthly / ${month}${ok ? '' : ` · ${plural(count, 'issue')}`}`, body: lines.join('\n') };
  }

  function annualReport({ years, link }) {
    const failing = years.filter(y => y.issues.length);
    if (!failing.length) return null;
    const issues = [].concat(...failing.map(y => y.issues));
    const body = [
      'Status: ❌',
      `Years: ${failing.map(y => y.year).join(', ')}`,
      '',
      'Issues:',
      ...issues.map(x => `- ${x}`),
      '',
      `Annual sheet: ${link}`,
    ].join('\n');
    return { subject: `❌ JDG - Annual / ${failing.map(y => y.year).join(', ')} · ${plural(issues.length, 'issue')}`, body };
  }

  return { monthly, annual, tracked, integrity, monthlyReport, annualReport };
})();
