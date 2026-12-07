export enum Status {
  Ok = 'ok',
  Warn = 'warn',
  Bad = 'bad',
  NotApplicable = 'na',
  Info = 'info',
}

export function worstStatus(statuses: readonly (Status | undefined)[]): Status {
  if (statuses.includes(Status.Bad)) {
    return Status.Bad;
  }
  return statuses.includes(Status.Warn) ? Status.Warn : Status.Ok;
}
