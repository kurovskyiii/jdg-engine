// Builds dist/ for Apps Script: Code.gs, the engine bundled with its settings, and appsscript.json.
// Settings come from an env file (default .env) and from the environment, where a non-empty value
// wins; JDG_SCRIPT_ID only writes .clasp.json.
//   bun scripts/build.ts [--env-file <file>]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import * as esbuild from 'esbuild';

import manifest from '../appsscript.json';
import { parseSettings } from '../src/settings/settings.ts';

const root = path.resolve(import.meta.dirname, '..');
// Why: the Apps Script parser rejects syntax newer than ES2020, such as `||=` and class fields.
export const APPS_SCRIPT_SYNTAX = 'es2020';
// Why: CI hands the private settings over as JDG_ENV, which the build reads as a file, not a setting.
const DEPLOY_ONLY = new Set([
  'JDG_ENV',
  'JDG_SCRIPT_ID',
]);
const ENTRY = /export\s*\{([^}]*)\};?\s*$/;

async function readEnvFile(file: string): Promise<Record<string, string>> {
  const text = await readFile(file, 'utf8').catch(() => '');
  return Object.fromEntries(
    text
      .split('\n')
      .map((line) => /^\s*(JDG_\w+)\s*=\s*(.*?)\s*$/.exec(line))
      .flatMap((match) =>
        match?.[1] === undefined
          ? []
          : [
              [
                match[1],
                (match[2] ?? '').replace(/^(['"])(.*)\1$/, '$2'),
              ],
            ],
      ),
  );
}

export async function readEnvironment(
  envFile: string,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): Promise<Record<string, string>> {
  const fromEnvironment = Object.entries(environment).flatMap(([key, value]) =>
    key.startsWith('JDG_') && value !== undefined && value !== ''
      ? [
          [
            key,
            value,
          ],
        ]
      : [],
  );
  return {
    ...(await readEnvFile(envFile)),
    ...Object.fromEntries(fromEnvironment),
  };
}

// Why: Apps Script lists and triggers only top-level function declarations, so the bundle stays in
// one closure and each entry point is a declaration that calls into it.
export function wrapForAppsScript(bundle: string): string {
  const match = ENTRY.exec(bundle);
  const exports = (match?.[1] ?? '')
    .split(',')
    .map((item) => item.trim().split(/\s+as\s+/))
    .flatMap(([local = '', exported = local]) =>
      local === ''
        ? []
        : [
            {
              exported,
              local,
            },
          ],
    );
  const body = match ? bundle.slice(0, match.index) : bundle;
  const surface = exports.map(({ exported, local }) => `${exported}: ${local}`).join(', ');
  const engine = `const JdgEngine = (() => {\n${body}\nreturn { ${surface} };\n})();\n`;
  const entries = exports.map(
    ({ exported }) => `\nfunction ${exported}() {\n  JdgEngine.${exported}();\n}\n`,
  );
  return engine + entries.join('');
}

export async function bundle(env: Readonly<Record<string, string | undefined>>): Promise<string> {
  parseSettings(env);
  const settings = Object.fromEntries(
    Object.entries(env)
      .filter(([key]) => !DEPLOY_ONLY.has(key))
      .sort(([one], [other]) => one.localeCompare(other)),
  );
  const result = await esbuild.build({
    bundle: true,
    define: {
      // biome-ignore lint/style/useNamingConvention: the identifier src/main.ts declares for esbuild to replace.
      JDG_ENV: JSON.stringify(settings),
    },
    entryPoints: [
      path.join(root, 'src', 'main.ts'),
    ],
    format: 'esm',
    target: APPS_SCRIPT_SYNTAX,
    write: false,
  });
  return wrapForAppsScript(result.outputFiles.map(({ text }) => text).join(''));
}

async function build(envFile: string): Promise<void> {
  const env: Readonly<Record<string, string | undefined>> = await readEnvironment(envFile);
  const code = await bundle(env);
  await mkdir(path.join(root, 'dist'), {
    recursive: true,
  });
  await writeFile(path.join(root, 'dist', 'Code.gs'), code);
  await writeFile(
    path.join(root, 'dist', 'appsscript.json'),
    `${JSON.stringify(
      {
        ...manifest,
        timeZone: env.JDG_TIME_ZONE ?? manifest.timeZone,
      },
      null,
      2,
    )}\n`,
  );
  const scriptId = env.JDG_SCRIPT_ID;
  if (scriptId) {
    await writeFile(
      path.join(root, '.clasp.json'),
      `${JSON.stringify(
        {
          rootDir: 'dist',
          scriptId,
        },
        null,
        2,
      )}\n`,
    );
  }
  console.log(`dist/Code.gs: ${code.split('\n').length} lines`);
}

if (import.meta.main) {
  const flag = process.argv.indexOf('--env-file');
  const envFile = flag > 0 ? (process.argv[flag + 1] ?? '.env') : '.env';
  await build(path.resolve(root, envFile));
}
