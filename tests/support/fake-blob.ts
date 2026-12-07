import { Buffer } from 'node:buffer';

export const toBytes = (data: Buffer | string): number[] =>
  [
    ...Buffer.from(data),
  ].map((byte) => (byte > 127 ? byte - 256 : byte));

export const fromBytes = (bytes: readonly number[]): Buffer =>
  Buffer.from(bytes.map((byte) => byte & 0xff));

export class FakeBlob {
  readonly buffer: Buffer;
  readonly name: string;
  readonly type: string;

  constructor(data: Buffer | string, type = 'application/octet-stream', name = '') {
    this.buffer = Buffer.isBuffer(data) ? data : Buffer.from(String(data));
    this.type = type;
    this.name = name;
  }

  getBytes(): number[] {
    return toBytes(this.buffer);
  }

  getContentType(): string {
    return this.type;
  }

  getDataAsString(): string {
    return this.buffer.toString('utf8');
  }

  getName(): string {
    return this.name;
  }
}
