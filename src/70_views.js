/** Presentation of the check results and of the Index. */
const Views = (() => {
  const COLOR = {
    ok: '#d9ead3',
    warn: '#fff2cc',
    bad: '#f4cccc',
    na: '#f3f3f3',
    info: '#cfe2f3',
    head: '#434343',
    total: '#e8eaed',
    white: '#ffffff',
  };
  const MONEY = '#,##0.00';
  const GRID = '#d0d0d0';
  const HEADER_ROW = 4;
  const checkedAt = () => `Checked ${Utilities.formatDate(new Date(), CONFIG.timeZone, 'yyyy-MM-dd HH:mm')}`;
  const tick = status => (status === 'ok' ? '✓' : status === 'warn' ? '⚠' : '—');

  /** Cleared sheet with a title row and a grey subtitle row. */
  function fresh(book, name, title, subtitle) {
    const sh = book.getSheetByName(name) || book.insertSheet(name);
    for (const banding of sh.getBandings()) banding.remove();
    for (const chart of sh.getCharts()) sh.removeChart(chart);
    sh.clear();
    sh.clearConditionalFormatRules();
    sh.getRange(1, 1).setValue(title).setFontSize(14).setFontWeight('bold');
    if (subtitle) sh.getRange(2, 1).setValue(subtitle).setFontColor('#666666');
    return sh;
  }

  const headerStyle = range => range.setFontWeight('bold').setFontColor(COLOR.white).setBackground(COLOR.head);
  const header = (sh, row, labels) => headerStyle(sh.getRange(row, 1, 1, labels.length).setValues([labels]));

  const widths = (sh, byColumn) => {
    for (const [col, w] of Object.entries(byColumn)) sh.setColumnWidth(+col, w);
  };

  const grid = (sh, row, rows, cols) =>
    sh.getRange(row, 1, rows, cols).setBorder(true, true, true, true, true, true, GRID, SpreadsheetApp.BorderStyle.SOLID);

  function writeMonthly(book, records, { unsorted, integrity }) {
    const sh = fresh(
      book,
      SHEET.monthly,
      'JDG · Monthly check',
      `${checkedAt()}   ·   unsorted files: ${unsorted}   ·   integrity problems: ${integrity.length}` +
        "   ·   green = OK, yellow = check, red = missing / mismatch, blue = explained by Adjustments   ·   Health = DRA health base equals last month's income (PIT-5)",
    );
    const labels = [
      'Month',
      'Invoice',
      'Received',
      'Δ %',
      'DRA for',
      'DRA',
      'UPP',
      'ZUS paid',
      'Offset',
      'Health',
      'PIT-5',
      'PIT paid',
      'Status',
      'Notes',
    ];
    const statusLabel = { ok: '✓ OK', warn: '⚠ check', bad: '✗ fix' };
    const H = HEADER_ROW,
      n = records.length;
    header(sh, H, labels);
    if (n) {
      sh.getRange(H + 1, 1, n, labels.length)
        .setValues(
          records.map(r => [
            Month.firstDay(r.month),
            r.invoiced || '',
            r.received || '',
            r.diffPct === null ? '' : Math.round(r.diffPct * 10) / 10,
            Month.firstDay(r.period),
            r.dra || '',
            r.hasUpp ? '✓' : '—',
            r.zusPaid || '',
            r.offset || '',
            tick(r.st.health),
            r.pit5 || '',
            r.pitPaid || '',
            statusLabel[r.st.status],
            r.issues.join('; '),
          ]),
        )
        .setBackgrounds(
          records.map(({ st }) => [
            COLOR.white,
            COLOR[st.invoice],
            COLOR[st.received],
            COLOR[st.diff],
            COLOR.white,
            COLOR[st.dra],
            COLOR[st.upp],
            COLOR[st.zus],
            COLOR[st.offset],
            COLOR[st.health],
            COLOR[st.pit],
            COLOR[st.pit],
            COLOR[st.status],
            COLOR.white,
          ]),
        )
        .setVerticalAlignment('middle');
      sh.getRange(H + 1, 1, n, 1)
        .setNumberFormat('mmm yyyy')
        .setFontWeight('bold')
        .setHorizontalAlignment('left');
      sh.getRange(H + 1, 5, n, 1)
        .setNumberFormat('mmm yyyy')
        .setHorizontalAlignment('left');
      for (const c of [2, 3, 6, 8, 9, 11, 12]) sh.getRange(H + 1, c, n, 1).setNumberFormat(MONEY);
      sh.getRange(H + 1, 4, n, 1).setNumberFormat('0.0');
      for (const c of [7, 10]) sh.getRange(H + 1, c, n, 1).setHorizontalAlignment('center');
      sh.getRange(H + 1, 13, n, 1)
        .setFontWeight('bold')
        .setHorizontalAlignment('center');
    }
    const after = writeYearTotals(sh, H + n + 2, records);
    if (integrity.length) {
      sh.getRange(after, 1).setValue('Integrity problems').setFontWeight('bold').setFontColor('#cc0000');
      sh.getRange(after + 1, 1, integrity.length, 1).setValues(integrity.map(x => [x]));
    }
    sh.setFrozenRows(H);
    widths(sh, { 1: 85, 2: 95, 3: 95, 4: 55, 5: 85, 6: 95, 7: 45, 8: 95, 9: 95, 10: 55, 11: 95, 12: 95, 13: 80, 14: 460 });
    grid(sh, H, n + 1, labels.length);
    book.setActiveSheet(sh);
    book.moveActiveSheet(1);
  }

  /** Totals per year below the months; returns the first free row after them. */
  function writeYearTotals(sh, row, records) {
    const years = {};
    for (const r of records) {
      const year = r.month.slice(0, 4);
      years[year] = years[year] || { invoiced: 0, received: 0, zus: 0, pit: 0 };
      const t = years[year];
      t.invoiced += r.invoiced;
      t.received += r.received;
      t.zus += r.zusPaid + r.offset;
      t.pit += r.pitPaid;
    }
    header(sh, row, ['Year', 'Invoiced', 'Received', 'ZUS', 'PIT']);
    Object.keys(years)
      .sort()
      .forEach((year, i) => {
        const t = years[year],
          r = row + 1 + i;
        sh.getRange(r, 1, 1, 5)
          .setValues([[year, t.invoiced, t.received, t.zus, t.pit]])
          .setBackground(COLOR.total);
        sh.getRange(r, 1).setNumberFormat('@').setFontWeight('bold');
        sh.getRange(r, 2, 1, 4).setNumberFormat(MONEY);
      });
    return row + Object.keys(years).length + 2;
  }

  function writeSummary(book, records) {
    const sh = fresh(book, SHEET.summary, 'JDG · Money per month');
    const H = 3,
      series = [
        ['Received', '#6aa84f'],
        ['ZUS', '#e69138'],
        ['PIT', '#3c78d8'],
      ];
    header(sh, H, ['Month', ...series.map(s => s[0]), 'Left']);
    const values = records.map(r => [
      Month.firstDay(r.month),
      r.received,
      r.zusPaid,
      r.pitPaid,
      Math.round((r.received - r.zusPaid - r.pitPaid) * 100) / 100,
    ]);
    if (values.length) {
      sh.getRange(H + 1, 1, values.length, 5).setValues(values);
      sh.getRange(H + 1, 1, values.length, 1)
        .setNumberFormat('mmm yyyy')
        .setFontWeight('bold')
        .setHorizontalAlignment('left');
      sh.getRange(H + 1, 2, values.length, 4).setNumberFormat(MONEY);
      sh.getRange(H + 1, 1, values.length, 5).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
      sh.insertChart(
        sh
          .newChart()
          .asColumnChart()
          .addRange(sh.getRange(H, 1, values.length + 1, 4))
          .setNumHeaders(1)
          .setTitle('Received vs ZUS vs PIT per month')
          .setColors(series.map(s => s[1]))
          .setLegendPosition(Charts.Position.TOP)
          .setXAxisTitle('')
          .setYAxisTitle('PLN')
          .setPosition(H, 7, 0, 0)
          .setOption('width', 760)
          .setOption('height', 380)
          .build(),
      );
    }
    series.forEach(([, color], i) => {
      sh.getRange(H, 2 + i).setBackground(color);
    });
    sh.setFrozenRows(H);
    widths(sh, { 1: 85, 2: 100, 3: 100, 4: 100, 5: 100 });
  }

  function writeAnnual(book, years) {
    const sh = fresh(
      book,
      SHEET.annual,
      'JDG · Annual check',
      `${checkedAt()}` +
        '   ·   due in the next year: Months + KPiR after 21.01, Tax cert after 01.04, PIT-36 after 01.05, Health (DRA for April) after 21.05' +
        '   ·   "not due" = deadline not reached yet',
    );
    const labels = ['Year', 'Months OK', 'KPiR', 'Tax cert', 'PIT-36', 'Health', 'Status', 'Keep until', 'Notes'];
    const mark = s => (s === 'ok' ? '✓' : s === 'na' ? 'not due' : s === 'warn' ? '⚠' : '✗');
    const statusLabel = { ok: '✓ closed', na: 'in progress', warn: '⚠ check', bad: '✗ fix' };
    const H = HEADER_ROW,
      n = years.length;
    header(sh, H, labels);
    if (n) {
      sh.getRange(H + 1, 1, n, labels.length)
        .setValues(
          years.map(y => [
            y.year,
            y.months,
            mark(y.st.kpir),
            mark(y.st.taxCert),
            mark(y.st.pit36),
            mark(y.st.health),
            statusLabel[y.st.status],
            y.keepUntil,
            y.issues.join('; '),
          ]),
        )
        .setBackgrounds(
          years.map(({ st }) => [
            COLOR.white,
            COLOR[st.months],
            COLOR[st.kpir],
            COLOR[st.taxCert],
            COLOR[st.pit36],
            COLOR[st.health],
            COLOR[st.status],
            COLOR.white,
            COLOR.white,
          ]),
        );
      sh.getRange(H + 1, 1, n, 1)
        .setNumberFormat('@')
        .setFontWeight('bold');
      sh.getRange(H + 1, 8, n, 1).setNumberFormat('@');
      sh.getRange(H + 1, 2, n, 5).setHorizontalAlignment('center');
      sh.getRange(H + 1, 7, n, 1)
        .setFontWeight('bold')
        .setHorizontalAlignment('center');
      grid(sh, H, n + 1, labels.length);
    }
    sh.setFrozenRows(H);
    widths(sh, { 1: 60, 2: 80, 3: 80, 4: 80, 5: 80, 6: 80, 7: 95, 8: 90, 9: 420 });
  }

  /** Newest first, file names as links, dates as dates, technical columns hidden. */
  function formatIndex() {
    const sh = Archive.indexBook().getSheetByName(SHEET.index);
    if (!sh || sh.getLastRow() < 2) return;
    const n = sh.getLastRow() - 1,
      w = INDEX_COLUMNS.length,
      col = name => INDEX_COLUMNS.indexOf(name) + 1;
    sh.getRange(2, 1, n, w).sort([
      { column: col('date'), ascending: false },
      { column: col('fileName'), ascending: true },
    ]);

    const names = sh.getRange(2, col('fileName'), n, 1),
      urls = sh.getRange(2, col('url'), n, 1).getValues();
    names.setRichTextValues(
      names.getValues().map(([name], i) => {
        const link = SpreadsheetApp.newRichTextValue().setText(String(name));
        if (urls[i][0]) link.setLinkUrl(String(urls[i][0]));
        return [link.build()];
      }),
    );

    const dates = sh.getRange(2, col('date'), n, 1);
    dates
      .setValues(
        dates.getValues().map(([v]) => {
          const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(v));
          return [m ? new Date(+m[1], +m[2] - 1, +m[3]) : v];
        }),
      )
      .setNumberFormat('yyyy-mm-dd')
      .setHorizontalAlignment('left');

    for (const banding of sh.getBandings()) banding.remove();
    sh.getRange(1, 1, n + 1, w).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
    sh.getRange(1, 1, 1, w).setFontWeight('bold');
    if (sh.getFilter()) sh.getFilter().remove();
    sh.getRange(1, 1, n + 1, w).createFilter();
    sh.getRange(2, col('amount'), n, 1).setNumberFormat(MONEY);
    sh.getRange(2, col('period'), n, 1).setHorizontalAlignment('left');
    sh.getRange(2, col('added'), n, 1).setNumberFormat('yyyy-mm-dd hh:mm');
    for (const name of ['added', 'group', 'sha256', 'fileId', 'url', 'rule', 'confidence', 'originalName', 'data'])
      sh.hideColumns(col(name));
    sh.setFrozenRows(1);
    sh.setFrozenColumns(col('fileName'));
    widths(sh, { [col('date')]: 90, [col('period')]: 70, [col('folder')]: 170, [col('fileName')]: 360, [col('notes')]: 260 });
    const statusColor = { filed: COLOR.ok, unsorted: COLOR.bad, deleted: '#e0e0e0' };
    const status = sh.getRange(2, col('status'), n, 1);
    status.setBackgrounds(status.getValues().map(([s]) => [statusColor[s] || COLOR.na]));
  }

  function formatAdjustments() {
    const sh = Archive.indexBook().getSheetByName(SHEET.adjustments);
    if (!sh || sh.getLastRow() < 1) return;
    const n = Math.max(sh.getLastRow() - 1, 1);
    headerStyle(sh.getRange(1, 1, 1, 6));
    sh.getRange(2, 1, n, 1).setNumberFormat('yyyy-mm');
    sh.getRange(2, 4, n, 1).setNumberFormat(MONEY);
    sh.setFrozenRows(1);
    widths(sh, { 1: 80, 3: 140, 5: 520, 6: 320 });
  }

  return { writeMonthly, writeSummary, writeAnnual, formatIndex, formatAdjustments };
})();
