// In-memory Drive: folders, files and their blobs, enough of DriveApp for the engine.
import type { FakeFile } from './fake-file.ts';
import { FakeFolder } from './fake-folder.ts';

export class FakeDrive {
  readonly files = new Map<string, FakeFile>();
  readonly folders = new Map<string, FakeFolder>();
  readonly root: FakeFolder;
  private sequence = 0;
  private readonly makeDate: (time?: number) => Date;

  constructor(makeDate: (time?: number) => Date) {
    this.makeDate = makeDate;
    this.root = new FakeFolder(this, 'My Drive', undefined);
  }

  nextNumber(): number {
    this.sequence += 1;
    return this.sequence;
  }

  nextId(prefix: string): string {
    return `${prefix}${this.nextNumber()}`;
  }

  createdAt(created: string | undefined): Date {
    return created === undefined ? this.makeDate() : this.makeDate(Date.parse(created));
  }

  folderAt(path: string): FakeFolder {
    let folder = this.root;
    for (const part of path.split('/').filter((name) => name !== '')) {
      folder =
        folder.children().find(({ name }) => name === part) ?? new FakeFolder(this, part, folder);
    }
    return folder;
  }

  pathOf(file: FakeFile): string {
    const parts: string[] = [];
    for (let folder = file.parent; folder && folder !== this.root; folder = folder.parent) {
      parts.unshift(folder.name);
    }
    return `${parts.join('/')}/${file.name}`;
  }
}
