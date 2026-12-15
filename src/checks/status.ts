export enum Status {
  Ok = 'ok',
  Warn = 'warn',
  Bad = 'bad',
  NotApplicable = 'na',
  Info = 'info',
  Pending = 'pending',
}

export function worstStatus(statuses: readonly (Status | undefined)[]): Status {
  if (statuses.includes(Status.Bad)) {
    return Status.Bad;
  }
  if (statuses.includes(Status.Warn)) {
    return Status.Warn;
  }
  return statuses.includes(Status.Pending) ? Status.Pending : Status.Ok;
}
