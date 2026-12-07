/** Files dropped into _Inbox: read, classify, rename, move, index. */
const Inbox = (() => {
  const isSystemJunk = file => /^\./.test(file.getName());

  function take() {
    const files = [],
      it = Archive.folder(FOLDER.inbox).getFiles();
    while (it.hasNext() && files.length < CONFIG.inbox.batchSize) {
      const file = it.next();
      if (isSystemJunk(file)) file.setTrashed(true);
      else files.push(file);
    }
    return files;
  }

  /** Text and checksum of each file, stopping early enough to finish within the Apps Script time limit. */
  function read(files) {
    const started = Date.now(),
      items = [];
    for (const file of files) {
      if (Date.now() - started > CONFIG.inbox.timeLimitMs) break;
      items.push({
        file,
        doc: {
          id: file.getId(),
          name: file.getName(),
          ext: Archive.extensionOf(file.getName()),
          text: Archive.textOf(file),
          sha256: Archive.sha256(file.getBlob()),
          folderHint: FOLDER.inbox,
          fallbackDate: Utilities.formatDate(file.getDateCreated(), CONFIG.timeZone, 'yyyy-MM-dd'),
        },
      });
    }
    return items;
  }

  function process() {
    const files = take();
    if (!files.length) return;
    const items = read(files);
    const entries = Planner.plan(
      items.map(i => i.doc),
      Rules.list,
      IndexStore.known(IndexStore.rows()),
    );
    for (const e of entries.filter(e => e.renameKnown)) IndexStore.renameArchived(e.renameKnown);
    entries.forEach(entry => {
      const { file, doc } = items.find(i => i.doc.id === entry.id);
      file.moveTo(Archive.folder(entry.folder, true));
      file.setName(entry.fileName);
      IndexStore.append(entry, file, doc.name);
      IndexStore.log(entry.status, `${FOLDER.inbox}/${doc.name}`, `${entry.folder}/${entry.fileName}`, (entry.notes || []).join('; '));
    });
    Views.formatIndex();
  }

  return { process };
})();
