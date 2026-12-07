import type { FakeDrive } from './fake-drive.ts';
import type { FakeFile } from './fake-file.ts';
import { FakeIterator } from './fake-iterator.ts';

export class FakeFolder {
  readonly drive: FakeDrive;
  readonly id: string;
  readonly name: string;
  readonly parent: FakeFolder | undefined;
  trashed = false;

  constructor(drive: FakeDrive, name: string, parent: FakeFolder | undefined) {
    this.drive = drive;
    this.id = drive.nextId('folder');
    this.name = name;
    this.parent = parent;
    drive.folders.set(this.id, this);
  }

  children(): FakeFolder[] {
    return [
      ...this.drive.folders.values(),
    ].filter((folder) => folder.parent === this && !folder.trashed);
  }

  createFolder(name: string): FakeFolder {
    return new FakeFolder(this.drive, name, this);
  }

  getFiles(): FakeIterator<FakeFile> {
    return new FakeIterator(
      [
        ...this.drive.files.values(),
      ].filter((file) => file.parent === this && !file.trashed),
    );
  }

  getFilesByName(name: string): FakeIterator<FakeFile> {
    return new FakeIterator(
      [
        ...this.drive.files.values(),
      ].filter((file) => file.parent === this && !file.trashed && file.name === name),
    );
  }

  getFolders(): FakeIterator<FakeFolder> {
    return new FakeIterator(this.children());
  }

  getFoldersByName(name: string): FakeIterator<FakeFolder> {
    return new FakeIterator(this.children().filter((folder) => folder.name === name));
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
}
