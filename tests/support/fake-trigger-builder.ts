export class FakeTriggerBuilder {
  private readonly name: string;
  private spec = '';
  private readonly triggers: string[];

  constructor(name: string, triggers: string[]) {
    this.name = name;
    this.triggers = triggers;
  }

  atHour(hour: number): this {
    this.spec += ` ${hour}h`;
    return this;
  }

  create(): void {
    this.triggers.push(`${this.name} ${this.spec}`);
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
