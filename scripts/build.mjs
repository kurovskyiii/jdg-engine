// Builds dist/ for Apps Script: Code.gs (the JDG_* settings as ENV + src/*.js) and appsscript.json (with JDG_TIME_ZONE).
// Settings come from the environment and from an env file (default .env); a non-empty environment value wins.
// Writes .clasp.json when JDG_SCRIPT_ID is set.
//   node scripts/build.mjs [--env-file <file>]
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const REQUIRED = {
  JDG_OWNER_NIP: /^\d{10}$/,
  JDG_OWNER_SURNAME: /\S/,
  JDG_FIRST_MONTH: /^20\d\d-(0[1-9]|1[0-2])$/,
};
const DEPLOY_ONLY = ['JDG_SCRIPT_ID'];

function readEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map(line => /^\s*(JDG_\w+)\s*=\s*(.*?)\s*$/.exec(line))
      .filter(Boolean)
      .map(([, key, value]) => [key, value.replace(/^(['"])(.*)\1$/, '$2')]),
  );
}

const isPattern = re => {
  try {
    new RegExp(re);
    return true;
  } catch {
    return false;
  }
};

/** Settings from the env file overridden by non-empty JDG_* environment variables; throws if they are incomplete. */
export function readSettings(envFile, environment = process.env) {
  const env = {
    ...readEnvFile(envFile),
    ...Object.fromEntries(Object.entries(environment).filter(([k, v]) => k.startsWith('JDG_') && v !== '')),
  };
  const problems = Object.entries(REQUIRED)
    .filter(([key, re]) => !re.test(env[key] || ''))
    .map(([key]) => `${key} is missing or invalid`);
  if (env.JDG_CLIENT_PATTERN && !isPattern(env.JDG_CLIENT_PATTERN)) problems.push('JDG_CLIENT_PATTERN is not a valid regex');
  String(env.JDG_VENDORS || '')
    .split(';')
    .filter(Boolean)
    .forEach(item => {
      if (!/^[^=]+=.+/.test(item) || !isPattern(item.slice(item.indexOf('=') + 1)))
        problems.push(`JDG_VENDORS: "${item}" is not Party=regex`);
    });
  if (problems.length) throw new Error(`Settings: ${problems.join('; ')}`);
  return env;
}

/** Code.gs: the settings as ENV followed by every src/*.js file. */
export function bundle(env) {
  const settings = Object.fromEntries(
    Object.entries(env)
      .filter(([key]) => !DEPLOY_ONLY.includes(key))
      .sort(),
  );
  const sources = fs
    .readdirSync(path.join(root, 'src'))
    .filter(f => f.endsWith('.js'))
    .sort();
  return [`const ENV = ${JSON.stringify(settings, null, 2)};\n`]
    .concat(sources.map(f => fs.readFileSync(path.join(root, 'src', f), 'utf8')))
    .join('\n');
}

function build(envFile) {
  const env = readSettings(envFile);
  const code = bundle(env);
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', 'Code.gs'), code);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'appsscript.json'), 'utf8'));
  manifest.timeZone = env.JDG_TIME_ZONE || manifest.timeZone;
  fs.writeFileSync(path.join(root, 'dist', 'appsscript.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  if (env.JDG_SCRIPT_ID)
    fs.writeFileSync(path.join(root, '.clasp.json'), `${JSON.stringify({ scriptId: env.JDG_SCRIPT_ID, rootDir: 'dist' }, null, 2)}\n`);
  console.log(`dist/Code.gs: ${code.split('\n').length} lines`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const flag = process.argv.indexOf('--env-file');
  try {
    build(path.resolve(flag > 0 ? process.argv[flag + 1] : path.join(root, '.env')));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
