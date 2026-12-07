export interface FakeTrigger {
  readonly description: string;
  getHandlerFunction(): string;
}

export class FakeTriggerBuilder {
  private readonly name: string;
  private spec = '';
  private readonly triggers: FakeTrigger[];

  constructor(name: string, triggers: FakeTrigger[]) {
    this.name = name;
    this.triggers = triggers;
  }

  atHour(hour: number): this {
    this.spec += ` ${hour}h`;
    return this;
  }

  create(): void {
    const { name } = this;
    this.triggers.push({
      description: `${name} ${this.spec}`,
      getHandlerFunction: () => name,
    });
  }

  everyHours(hours: number): this {
    this.spec = `every ${hours}h`;
    return this;
  }

  everyMinutes(minutes: number): this {
    this.spec = `every ${minutes}m`;
    return this;
  }

  inTimezone(): this {
    return this;
  }

  onMonthDay(day: number): this {
    this.spec = `day ${day}`;
    return this;
  }

  timeBased(): this {
    return this;
  }
}
