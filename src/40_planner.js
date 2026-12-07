/**
 * Turns a batch of documents into archive entries: classifies them, gives every group one date,
 * attaches confirmations and copies to their main document, names files without collisions,
 * recognises duplicates and matches payments to invoices.
 *
 * docs:  [{ id, name, ext, text, sha256, folderHint, fallbackDate }]
 * known: what the archive already holds { groups: {key: {date, base, folder}}, names: {path: true}, hashes: {sha256: path}, invoices: [{party, amount, date}] }
 */
const Planner = (() => {
  const ONE_NAME_NOTE = n => `same name as another document, numbered _${n}`;
  const stem = name => name.replace(/\.[^.]+$/, '');
  const pathOf = e => `${e.folder}/${e.fileName}`;

  function plan(docs, rules, known = {}) {
    known = Object.assign({ groups: {}, names: {}, hashes: {}, invoices: [] }, known);
    const entries = docs.map(newEntry);
    const sidecars = [];
    classifyAll(entries, docs, rules, known.hashes, sidecars);
    const groups = byGroup(entries);
    for (const key of Object.keys(groups)) alignDates(groups[key], known.groups[key]?.date);
    attachSecondaries(entries, groups, known.groups);
    matchPayees(entries, known.invoices);

    const names = nameRegistry(known.names);
    nameMainDocuments(entries, names);
    nameSecondaries(entries, names);
    entries.forEach(e => {
      if (e.rule === 'UNSORTED' && !e.folder) unsort(e);
      if (e.rule === 'DUPLICATE') names.claim(e);
    });
    for (const e of sidecars) placeSidecar(e, entries, names);

    return entries.map(e => {
      delete e.res;
      delete e.main;
      delete e.mainKnown;
      e.new = pathOf(e);
      return e;
    });
  }

  const newEntry = d => ({ id: d.id, old: d.id, name: d.name, sha256: d.sha256, ext: d.ext, folderHint: d.folderHint, notes: [] });

  function classifyAll(entries, docs, rules, knownHashes, sidecars) {
    const seen = {};
    entries.forEach((e, i) => {
      const doc = docs[i];
      const duplicateOf = doc.ext !== 'xsl' && doc.sha256 && (knownHashes[doc.sha256] || seen[doc.sha256]);
      if (doc.sha256 && !seen[doc.sha256]) seen[doc.sha256] = doc.id;
      if (duplicateOf) {
        Object.assign(e, { rule: 'DUPLICATE', folder: FOLDER.duplicates, fileName: doc.name, status: 'duplicate', confidence: 'high' });
        e.notes.push(`same bytes as ${duplicateOf}`);
      } else if (doc.ext === 'docx' || doc.ext === 'xsl') {
        e.rule = 'SIDECAR';
        sidecars.push(e);
      } else {
        const res = Classifier.classify(doc, rules);
        if (res) Object.assign(e, { res, rule: res.ruleId, secondary: !!res.rule.secondary });
        else Object.assign(e, { rule: 'UNSORTED', status: 'unsorted', confidence: 'none' });
      }
    });
  }

  function byGroup(entries) {
    const groups = {};
    for (const e of entries.filter(e => e.res?.group)) {
      groups[e.res.group] = groups[e.res.group] || [];
      groups[e.res.group].push(e);
    }
    return groups;
  }

  /** Every member gets the earliest date read from a document text (or the date the archive already uses). */
  function alignDates(members, knownDate) {
    const readDate = e => (e.res.date && !e.res.notes.includes(Classifier.METADATA_DATE) ? e.res.date : null);
    const read = members.map(readDate).filter(Boolean).sort();
    const any = members
      .map(e => e.res.date)
      .filter(Boolean)
      .sort();
    const date = knownDate || read[0] || any[0] || null;
    const reliable = read.length > 0 || !!knownDate;
    members.forEach(({ res }) => {
      if (date && res.date !== date) {
        if (res.date) res.notes.push(`date ${res.date} taken from related document`);
        res.date = date;
      }
      if (reliable && res.notes.includes(Classifier.METADATA_DATE)) res.notes.splice(res.notes.indexOf(Classifier.METADATA_DATE), 1);
      res.confidence = date ? (reliable ? 'high' : 'medium') : 'low';
    });
  }

  function attachSecondaries(entries, groups, knownGroups) {
    const mains = entries.filter(e => e.res && !e.secondary);
    entries
      .filter(e => e.res && e.secondary)
      .forEach(e => {
        const candidates = mainCandidates(e, mains);
        if (candidates.length === 1) {
          const main = candidates[0];
          e.main = main;
          if (main.res.group !== e.res.group) {
            e.notes.push('paired by source folder');
            alignDates([e, main].concat(groups[main.res.group] || []));
          }
        } else if (e.res.group && knownGroups[e.res.group]) {
          e.mainKnown = knownGroups[e.res.group];
        }
      });
  }

  /** Narrowing searches, first unambiguous one wins. */
  function mainCandidates(e, mains) {
    const group = e.res.group;
    const sameFolder = m => m.folderHint === e.folderHint;
    const nearFolder = m => sameFolder(m) || (e.folderHint || '').indexOf(`${m.folderHint}/`) === 0;
    const related = m => m.res.group === group || m.res.docType === e.res.docType;
    const firstInGroup = () => mains.find(z => z.res.group === group);
    const day = 864e5,
      date = e.res.date ? Date.parse(e.res.date) : null,
      kind = group?.split('|')[0];
    const searches = [
      m => sameFolder(m) && m.res.group && related(m),
      m => sameFolder(m) && m.res.group,
      m => nearFolder(m) && m.res.group && related(m),
      m => group && m.res.group === group && m.ext === firstInGroup().ext,
      m =>
        group &&
        m.res.group &&
        m.res.group.split('|')[0] === kind &&
        date &&
        m.res.date &&
        date - Date.parse(m.res.date) >= 0 &&
        date - Date.parse(m.res.date) <= 3 * day,
    ];
    let candidates = [];
    for (const search of searches) {
      candidates = mains.filter(search);
      if (candidates.length === 1) break;
    }
    return candidates;
  }

  /** A payment from an unrecognised account takes the party of an invoice with the same amount. */
  function matchPayees(entries, knownInvoices) {
    const invoices = knownInvoices.concat(
      entries
        .filter(e => e.res && /Invoice|Proforma/.test(e.res.docType) && e.res.amount && e.res.party !== 'Unknown')
        .map(e => ({ party: e.res.party, amount: e.res.amount, date: e.res.date })),
    );
    entries.forEach(({ res }) => {
      if (res?.party !== 'Unknown' || res.docType !== 'Payment' || res.amount == null) return;
      const invoice = invoices.find(i => Math.abs(Math.abs(res.amount) - i.amount) < 0.01);
      if (!invoice) return;
      res.party = invoice.party;
      res.notes = res.notes.filter(n => !/not recognised/.test(n)).concat(`payee matched by amount to ${invoice.party} invoice`);
    });
  }

  function nameMainDocuments(entries, names) {
    entries
      .filter(e => e.res && !e.main && !e.mainKnown)
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .forEach(e => {
        if (!e.res.date) {
          unsort(e, 'no date found');
          return;
        }
        Classifier.finalize(e.res, e.ext);
        Object.assign(e, { folder: e.res.folder, fileName: e.res.fileName });
        file(e, e.res);
        names.claim(e);
      });
  }

  function nameSecondaries(entries, names) {
    entries
      .filter(e => e.res && (e.main || e.mainKnown))
      .forEach(e => {
        const res = e.res,
          suffix = res.variant ? `_${res.variant}` : '';
        if (e.main) {
          const main = e.main;
          if (!main.fileName || main.status !== 'filed') {
            unsort(e, 'main document not filed');
            return;
          }
          Object.assign(res, {
            party: main.party,
            docType: main.docType,
            period: res.period || main.period,
            number: main.number,
            date: main.date,
          });
          e.folder = res.rule.place(res) === FOLDER.duplicates ? FOLDER.duplicates : main.folder;
          e.fileName = `${stem(main.fileName)}${suffix}.${e.ext}`;
        } else {
          e.folder = e.mainKnown.folder;
          e.fileName = `${e.mainKnown.base}${suffix}.${e.ext}`;
        }
        file(e, res);
        names.claim(e);
      });
  }

  /** A .docx source is archived under the name of its PDF; an .xsl stylesheet sits next to its UPO/UPP xml. */
  function placeSidecar(e, entries, names) {
    const isSource = e.ext === 'docx';
    const mate = entries.find(
      x =>
        x !== e &&
        x.status === 'filed' &&
        x.folderHint === e.folderHint &&
        (isSource ? x.ext === 'pdf' && stem(x.name) === stem(e.name) : x.ext === 'xml' && /_UP[OP]/.test(x.fileName)),
    );
    if (!mate) return unsort(e, 'no matching main file');
    Object.assign(e, {
      folder: isSource ? FOLDER.sources : mate.folder,
      fileName: `${stem(mate.fileName)}.${e.ext}`,
      date: mate.date,
      confidence: mate.confidence,
      status: 'filed',
    });
    e.notes.push(isSource ? `editable source of ${mate.fileName}` : `stylesheet for ${mate.fileName}`);
    names.claim(e);
  }

  function file(e, res) {
    ['date', 'period', 'amount', 'currency', 'number', 'party', 'docType', 'group', 'confidence'].forEach(k => {
      e[k] = res[k];
    });
    e.data = res.data || null;
    e.notes = e.notes.concat(res.notes);
    e.status = 'filed';
  }

  function unsort(e, why) {
    Object.assign(e, { rule: 'UNSORTED', folder: FOLDER.unsorted, fileName: e.name, confidence: 'none', status: 'unsorted' });
    if (why) e.notes.push(why);
  }

  /**
   * Unique paths. When a name is taken, the newcomer gets _2 (_3 …) and the holder becomes _1:
   * a holder from this batch is renamed here, an archived one through `renameKnown`.
   */
  function nameRegistry(knownNames) {
    const taken = {};
    Object.keys(knownNames).forEach(p => {
      taken[p] = 'known';
    });
    return {
      claim(e) {
        const base = stem(e.fileName),
          ext = e.fileName.slice(base.length);
        const holder = taken[pathOf(e)];
        let n = 1;
        if (holder) {
          n = 2;
          e.fileName = `${base}_2${ext}`;
          if (!taken[`${e.folder}/${base}_1${ext}`]) {
            if (holder === 'known') {
              e.renameKnown = { folder: e.folder, from: base, to: `${base}_1` };
            } else if (holder.status === 'filed') {
              delete taken[pathOf(holder)];
              holder.fileName = `${base}_1${ext}`;
              holder.notes.push(ONE_NAME_NOTE(1));
              taken[pathOf(holder)] = holder;
            }
          }
        }
        while (taken[pathOf(e)]) e.fileName = `${base}_${++n}${ext}`;
        if (n > 1) e.notes.push(ONE_NAME_NOTE(n));
        taken[pathOf(e)] = e;
      },
    };
  }

  return { plan };
})();
