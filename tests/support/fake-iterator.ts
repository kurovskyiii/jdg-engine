export class FakeIterator<TItem> {
  private readonly items: TItem[];

  constructor(items: readonly TItem[]) {
    this.items = [
      ...items,
    ];
  }

  hasNext(): boolean {
    return this.items.length > 0;
  }

  next(): TItem | undefined {
    return this.items.shift();
  }
}
