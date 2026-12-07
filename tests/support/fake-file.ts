import type { Buffer } from 'node:buffer';

import { FakeBlob } from './fake-blob.ts';
import type { FakeDrive } from './fake-drive.ts';
import type { FakeFolder } from './fake-folder.ts';

export interface FileOptions {
  readonly created?: string;
  readonly id?: string;
  readonly type?: string;
}

export class FakeFile {
  bookId: string | undefined;
  readonly content: Buffer | string;
  readonly created: Date;
  readonly id: string;
  name: string;
  parent: FakeFolder | undefined;
  trashed = false;
  readonly type: string;

  constructor(
    drive: FakeDrive,
    file: {
      content: Buffer | string;
      name: string;
      parent: FakeFolder | undefined;
    },
    options: FileOptions = {},
  ) {
    this.id = options.id ?? drive.nextId('file');
    this.name = file.name;
    this.content = file.content;
    this.parent = file.parent;
    this.created = drive.createdAt(options.created);
    this.type = options.type ?? 'application/pdf';
    this.bookId = undefined;
    drive.files.set(this.id, this);
  }

  getBlob(): FakeBlob {
    return new FakeBlob(this.content, this.type, this.name);
  }

  getDateCreated(): Date {
    return this.created;
  }

  getId(): string {
    return this.id;
  }

  getName(): string {
    return this.name;
  }

  getUrl(): string {
    return `https://drive/${this.id}`;
  }

  moveTo(folder: FakeFolder): this {
    this.parent = folder;
    return this;
  }

  setName(name: string): this {
    this.name = name;
    return this;
  }

  setTrashed(trashed: boolean): this {
    this.trashed = trashed;
    return this;
  }
}
