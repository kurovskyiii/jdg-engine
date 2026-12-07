/** Settings: JDG_* variables put into ENV by the build (see .env.example). */
const CONFIG = (() => {
  const env = typeof ENV === 'undefined' ? {} : ENV;
  const escapeRegex = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = s => new RegExp(s, 'i');

  /** "Party=regex;Party=regex" */
  const vendors = String(env.JDG_VENDORS || '')
    .split(';')
    .map(s => s.trim())
    .filter(Boolean)
    .map(item => {
      const [party, ...re] = item.split('=');
      return { party: party.trim(), re: pattern(re.join('=')) };
    });

  const client = env.JDG_CLIENT_NAME
    ? {
        name: env.JDG_CLIENT_NAME,
        re: pattern(env.JDG_CLIENT_PATTERN || escapeRegex(env.JDG_CLIENT_NAME)),
        contract: env.JDG_CLIENT_CONTRACT ? new RegExp(escapeRegex(env.JDG_CLIENT_CONTRACT)) : null,
        expectedDiffPct: +(env.JDG_CLIENT_PAYMENT_DIFF_PCT || 0),
        tolerancePct: +(env.JDG_CLIENT_PAYMENT_TOLERANCE_PCT || 0.2),
        taxCertificate: env.JDG_CLIENT_TAX_CERTIFICATE === 'true',
      }
    : null;

  return {
    rootFolder: env.JDG_ROOT_FOLDER || 'JDG',
    indexBook: 'JDG Index',
    timeZone: env.JDG_TIME_ZONE || 'Europe/Warsaw',
    firstMonth: env.JDG_FIRST_MONTH,
    owner: { nip: env.JDG_OWNER_NIP, surname: env.JDG_OWNER_SURNAME },
    client,
    vendors: client ? vendors.concat({ party: client.name, re: client.re }) : vendors,
    emailReports: env.JDG_EMAIL_REPORTS !== 'false',
    inbox: { batchSize: 25, timeLimitMs: 4.5 * 60 * 1000 },
    /** Minimum monthly składka zdrowotna on the tax scale, by year (zł). */
    healthMinimums: [314.96, 432.54],
  };
})();

const SHEET = {
  index: 'Index',
  log: 'Log',
  monthly: 'Monthly',
  summary: 'Summary',
  annual: 'Annual',
  adjustments: 'Adjustments',
};

const FOLDER = {
  inbox: '_Inbox',
  unsorted: '_Inbox/_Unsorted',
  system: '_System',
  duplicates: '_Archive/Duplicates',
  sources: '_Archive/Sources',
};

const INDEX_COLUMNS = [
  'added',
  'date',
  'period',
  'folder',
  'fileName',
  'party',
  'docType',
  'number',
  'amount',
  'currency',
  'group',
  'sha256',
  'fileId',
  'url',
  'rule',
  'confidence',
  'notes',
  'originalName',
  'status',
  'data',
];
