const Archive = (() => {
  const properties = () => PropertiesService.getScriptProperties();
  const IMAGE = /^(jpe?g|png|heic|tiff?|gif)$/;

  function root(create = false) {
    const id = properties().getProperty('ROOT_ID');
    if (id) return DriveApp.getFolderById(id);
    const found = DriveApp.getRootFolder().getFoldersByName(CONFIG.rootFolder);
    const folder = found.hasNext() ? found.next() : create ? DriveApp.getRootFolder().createFolder(CONFIG.rootFolder) : null;
    if (!folder) throw new Error(`Folder ${CONFIG.rootFolder} not found in My Drive`);
    properties().setProperty('ROOT_ID', folder.getId());
    return folder;
  }

  /** Folder under the archive root, e.g. "Periods/2026/11/ZUS". */
  function folder(path, create = false) {
    return path
      .split('/')
      .filter(Boolean)
      .reduce((parent, name) => {
        const found = parent.getFoldersByName(name);
        if (found.hasNext()) return found.next();
        if (create) return parent.createFolder(name);
        throw new Error(`Missing folder: ${path}`);
      }, root());
  }

  function files(dir) {
    const out = [],
      it = dir.getFiles();
    while (it.hasNext()) out.push(it.next());
    return out;
  }

  function indexBook() {
    const id = properties().getProperty('INDEX_ID');
    if (id) return SpreadsheetApp.openById(id);
    const system = folder(FOLDER.system, true),
      found = system.getFilesByName(CONFIG.indexBook);
    let book;
    if (found.hasNext()) {
      book = SpreadsheetApp.open(found.next());
    } else {
      book = SpreadsheetApp.create(CONFIG.indexBook);
      DriveApp.getFileById(book.getId()).moveTo(system);
    }
    properties().setProperty('INDEX_ID', book.getId());
    return book;
  }

  const extensionOf = name => (name.split('.').pop() || '').toLowerCase();

  /** Readable text: XML as is, XML files inside a zip, PDF and images through Drive OCR. */
  function textOf(file) {
    const ext = extensionOf(file.getName()),
      blob = file.getBlob();
    try {
      if (ext === 'xml') return blob.getDataAsString('UTF-8');
      if (ext === 'zip')
        return Utilities.unzip(blob)
          .filter(b => /\.xml$/i.test(b.getName()))
          .map(b => b.getDataAsString('UTF-8'))
          .join(' ');
      if (ext === 'pdf' || IMAGE.test(ext)) return ocr(blob, file.getId());
    } catch (e) {
      return '';
    }
    return '';
  }

  /** Uploads a copy converted to a Google Doc (Drive runs OCR), reads its text and trashes the copy. */
  function ocr(blob, tag) {
    const boundary = `jdg${Date.now()}`;
    const head =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify({ name: `ocr-tmp-${tag}`, mimeType: 'application/vnd.google-apps.document' }) +
      `\r\n--${boundary}\r\nContent-Type: ${blob.getContentType() || 'application/pdf'}\r\n\r\n`;
    const payload = Utilities.newBlob(head)
      .getBytes()
      .concat(blob.getBytes())
      .concat(Utilities.newBlob(`\r\n--${boundary}--`).getBytes());
    const response = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ocrLanguage=pl&fields=id', {
      method: 'post',
      contentType: `multipart/related; boundary=${boundary}`,
      payload,
      headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
      muteHttpExceptions: true,
    });
    if (response.getResponseCode() >= 300) throw new Error(`OCR failed: ${response.getContentText().slice(0, 200)}`);
    const id = JSON.parse(response.getContentText()).id;
    try {
      return DocumentApp.openById(id).getBody().getText();
    } finally {
      DriveApp.getFileById(id).setTrashed(true);
    }
  }

  function sha256(blob) {
    return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, blob.getBytes())
      .map(b => `0${(b & 0xff).toString(16)}`.slice(-2))
      .join('');
  }

  /** fileId -> { sha256Checksum, trashed } from Drive metadata, or { missing: true }. */
  function checksums(ids) {
    const token = ScriptApp.getOAuthToken(),
      out = {};
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      UrlFetchApp.fetchAll(
        chunk.map(id => ({
          url: `https://www.googleapis.com/drive/v3/files/${id}?fields=sha256Checksum,trashed`,
          headers: { Authorization: `Bearer ${token}` },
          muteHttpExceptions: true,
        })),
      ).forEach((response, k) => {
        out[chunk[k]] = response.getResponseCode() === 200 ? JSON.parse(response.getContentText()) : { missing: true };
      });
    }
    return out;
  }

  /** Text of the first file inside a zip whose name matches. */
  function zipEntryText(blob, namePattern) {
    const entry = Utilities.unzip(blob).find(b => namePattern.test(b.getName()));
    return entry ? entry.getDataAsString('UTF-8') : null;
  }

  return { root, folder, files, indexBook, extensionOf, textOf, ocr, zipEntryText, sha256, checksums };
})();
