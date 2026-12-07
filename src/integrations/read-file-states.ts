import type { FileState } from '../checks/find-integrity-problems.ts';

const BATCH = 50;
const OK = 200;
const GONE: FileState = {
  isMissing: true,
  isTrashed: false,
  sha256: undefined,
};

function stateOf(json: string): FileState {
  const value: unknown = JSON.parse(json);
  if (typeof value !== 'object' || value === null) {
    return GONE;
  }
  const checksum = 'sha256Checksum' in value ? value.sha256Checksum : undefined;
  return {
    isMissing: false,
    isTrashed: 'trashed' in value && value.trashed === true,
    sha256: typeof checksum === 'string' ? checksum : undefined,
  };
}

// Why: Drive metadata carries the checksum, so a file's integrity is checked without downloading it,
// fifty files per round trip.
export function readFileStates(ids: readonly string[]): Map<string, FileState> {
  const token = ScriptApp.getOAuthToken();
  const states = new Map<string, FileState>();
  for (let start = 0; start < ids.length; start += BATCH) {
    const batch = ids.slice(start, start + BATCH);
    const responses = UrlFetchApp.fetchAll(
      batch.map((id) => ({
        headers: {
          Authorization: `Bearer ${token}`,
        },
        muteHttpExceptions: true,
        url: `https://www.googleapis.com/drive/v3/files/${id}?fields=sha256Checksum,trashed`,
      })),
    );
    responses.forEach((response, index) => {
      states.set(
        batch[index] ?? '',
        response.getResponseCode() === OK ? stateOf(response.getContentText()) : GONE,
      );
    });
  }
  return states;
}
