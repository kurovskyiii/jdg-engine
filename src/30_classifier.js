const Classifier = (() => {
  const METADATA_DATE = 'date from file metadata';

  const matches = (rule, doc, text) => {
    const when = rule.when || {};
    return (
      (!rule.ext || rule.ext.includes(doc.ext)) &&
      (when.all || []).every(re => re.test(text)) &&
      (!when.any || when.any.some(re => re.test(text))) &&
      !(when.none || []).some(re => re.test(text))
    );
  };

  /** First matching rule applied to a document { name, ext, text, fallbackDate }, or null. */
  function classify(doc, rules) {
    const text = Text.normalize(doc.text);
    const rule = rules.find(r => matches(r, doc, text));
    if (!rule) return null;

    const found = rule.extract?.({ text, tight: Text.joinSpacedDigits(text), name: doc.name, ext: doc.ext }) || {};
    const date = found.date || doc.fallbackDate || null;
    const notes = [];
    if (!found.date && date) notes.push(METADATA_DATE);
    notes.push(...(found.notes || []));
    if (!date) notes.push('no date');

    const res = {
      rule,
      ruleId: rule.id,
      party: found.party || rule.party,
      docType: found.docType || rule.docType,
      date,
      period: found.period || null,
      amount: found.amount == null ? null : found.amount,
      currency: found.currency || (found.amount != null ? 'PLN' : null),
      number: found.number || null,
      variant: found.variant || null,
      key: found.key || null,
      section: found.section || null,
      data: found.data || null,
      confidence: date ? 'high' : 'low',
      notes,
    };
    res.group = rule.group ? rule.group(res) : null;
    return res;
  }

  /** Folder and file name, once the date is final. */
  function finalize(res, ext) {
    if (!res.period && res.rule.periodFromDate) res.period = res.rule.periodFromDate(res.date);
    res.folder = res.rule.place(res);
    res.baseName = [
      res.date,
      res.party,
      res.docType,
      res.number && Text.fileNamePart(res.number),
      res.period && `for-${res.period}`,
      res.variant,
    ]
      .filter(Boolean)
      .join('_');
    res.fileName = `${res.baseName}.${ext}`;
    return res;
  }

  return { METADATA_DATE, classify, finalize };
})();
