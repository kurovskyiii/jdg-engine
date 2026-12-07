export interface StoppedDateConstructor {
  now(): number;
  new (value?: number | string | Date, month?: number, day?: number): Date;
}

// Why: the engine reads the time through `new Date()` and `Date.now()`, so its context gets a Date
// whose clock stands still at the moment a test sets.
export function createStoppedDate(time: number): StoppedDateConstructor {
  return class StoppedDate extends Date {
    constructor(value?: number | string | Date, month?: number, day = 1) {
      if (value === undefined) {
        super(time);
      } else if (month === undefined) {
        super(value);
      } else {
        super(Number(value), month, day);
      }
    }

    static override now(): number {
      return time;
    }
  };
}
