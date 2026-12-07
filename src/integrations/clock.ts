import type { Settings } from '../settings/settings.ts';

export const today = ({ timeZone }: Settings): string =>
  Utilities.formatDate(new Date(), timeZone, 'yyyy-MM-dd');

export const checkedAt = ({ timeZone }: Settings): string =>
  `Checked ${Utilities.formatDate(new Date(), timeZone, 'yyyy-MM-dd HH:mm')}`;
