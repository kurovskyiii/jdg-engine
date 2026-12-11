import { extensionOf } from '../text/extension-of.ts';

type Blob = GoogleAppsScript.Base.Blob;

const IMAGE = /^(jpe?g|png|heic|tiff?|gif)$/;
const UTF8 = 'UTF-8';
const UPLOAD =
  'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ocrLanguage=pl&fields=id';
const FIRST_FAILURE = 300;
const ERROR_SHOWN = 200;

export class OcrError extends Error {
  constructor(response: string) {
    super(`OCR failed: ${response.slice(0, ERROR_SHOWN)}`);
    this.name = 'OcrError';
  }
}

const authorization = (): Record<string, string> => ({
  Authorization: `Bearer ${ScriptApp.getOAuthToken()}`,
});

function multipartBody(blob: Blob, tag: string, boundary: string): GoogleAppsScript.Byte[] {
  const metadata = JSON.stringify({
    mimeType: 'application/vnd.google-apps.document',
    name: `ocr-tmp-${tag}`,
  });
  const head =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}` +
    `\r\n--${boundary}\r\nContent-Type: ${blob.getContentType() ?? 'application/pdf'}\r\n\r\n`;
  return [
    ...Utilities.newBlob(head).getBytes(),
    ...blob.getBytes(),
    ...Utilities.newBlob(`\r\n--${boundary}--`).getBytes(),
  ];
}

const readCreatedId = (json: string): string => {
  const value: unknown = JSON.parse(json);
  return typeof value === 'object' && value !== null && 'id' in value ? String(value.id) : '';
};

/**
 * Text of a PDF or an image: Drive converts an uploaded copy to a Google Doc, running OCR, and the
 * copy is trashed once read.
 *
 * @throws {OcrError} when Drive refuses the upload.
 */
export function recogniseText(blob: Blob, tag: string): string {
  const boundary = `jdg${Date.now()}`;
  const response = UrlFetchApp.fetch(UPLOAD, {
    contentType: `multipart/related; boundary=${boundary}`,
    headers: authorization(),
    method: 'post',
    muteHttpExceptions: true,
    payload: multipartBody(blob, tag, boundary),
  });
  if (response.getResponseCode() >= FIRST_FAILURE) {
    throw new OcrError(response.getContentText());
  }
  const id = readCreatedId(response.getContentText());
  try {
    return DocumentApp.openById(id).getBody().getText();
  } finally {
    DriveApp.getFileById(id).setTrashed(true);
  }
}

export const readZipEntry = (blob: Blob, name: RegExp): string | undefined =>
  Utilities.unzip(blob)
    .find((entry) => name.test(entry.getName() ?? ''))
    ?.getDataAsString(UTF8);

// Why: a file Drive cannot read is filed as unsorted, so its failure ends as an empty text.
export function readDocumentText(file: GoogleAppsScript.Drive.File): string {
  const ext = extensionOf(file.getName());
  const blob = file.getBlob();
  try {
    if (ext === 'xml') {
      return blob.getDataAsString(UTF8);
    }
    if (ext === 'zip') {
      return Utilities.unzip(blob)
        .filter((entry) => /\.xml$/i.test(entry.getName() ?? ''))
        .map((entry) => entry.getDataAsString(UTF8))
        .join(' ');
    }
    return ext === 'pdf' || IMAGE.test(ext) ? recogniseText(blob, file.getId()) : '';
  } catch {
    return '';
  }
}

// Why: a scanner or a phone camera makes a PDF of pictures without fonts; a scan this archive's own
// tools gave a text layer says so in its metadata.
export const SCAN_MARK = 'Scan of the signed paper original';
const PDF_HEADER = '%PDF';

export function checkIsScan(file: GoogleAppsScript.Drive.File): boolean {
  const ext = extensionOf(file.getName());
  if (IMAGE.test(ext)) {
    return true;
  }
  if (ext !== 'pdf') {
    return false;
  }
  const bytes = file.getBlob().getDataAsString('ISO-8859-1');
  return bytes.startsWith(PDF_HEADER) && (!bytes.includes('/Font') || bytes.includes(SCAN_MARK));
}

const BYTE_MASK = 0xff;
const HEX = 16;

export const sha256Of = (blob: Blob): string =>
  Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, blob.getBytes())
    .map((byte) => (byte & BYTE_MASK).toString(HEX).padStart(2, '0'))
    .join('');
