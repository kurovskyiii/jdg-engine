import type { Extension } from '../../books/extension.ts';
import type { Settings } from '../../settings/settings.ts';
import { zusDeclarationKinds } from './declaration-kinds.ts';
import { zusHolidayKinds } from './holiday-kinds.ts';
import { zusLetterKinds } from './letter-kinds.ts';
import { zusRegistrationKinds } from './registration-kinds.ts';

export const zusExtension = ({ owner }: Settings): Extension => ({
  kinds: [
    ...zusDeclarationKinds,
    ...zusHolidayKinds,
    ...zusRegistrationKinds,
    ...zusLetterKinds(owner),
  ],
  name: 'ZUS',
});
