#!/usr/bin/env node
/**
 * The movement check (`npm run check:creatures`, or `npm run check:creatures -- horned_rabbit`).
 * Runs the game's own creature code (src/game/labs/creatureCheck.ts) without a browser, and fails when a
 * creature is dragged, skates, floats, or moves differently at another frame rate.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

// The little of a browser that loading a model needs. Files come from public/, and pictures are not looked at.
const base = 'http://creatures.test/';
globalThis.window ??= globalThis;
globalThis.self ??= globalThis;
globalThis.document ??= { baseURI: base };
globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const at = String(url).match(/\/assets\/(.+)$/);
  if (!at) return realFetch(url, options);
  const file = path.join(process.cwd(), 'public', 'assets', at[1]);
  return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('', { status: 404 });
};

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
let failed = 0;
try {
  const { checkAll, selfTest, LIMITS } = await server.ssrLoadModule('/src/game/labs/creatureCheck.ts');
  const missed = await selfTest();
  if (missed.length) {
    console.log(`The check itself is broken: a block dragged about passed ${missed.join(', ')}.`);
    failed++;
  }
  const names = Object.keys(LIMITS);
  const cell = (text, width) => String(text).padStart(width);
  for (const { name, rows, findings } of await checkAll(process.argv.slice(2))) {
    console.log(`\n${name}`);
    console.log(`  ${''.padEnd(16)}${names.map((n) => cell(n, 9)).join('')}`);
    console.log(`  ${'at most'.padEnd(16)}${names.map((n) => cell(LIMITS[n].most, 9)).join('')}`);
    console.log(`  ${''.padEnd(16)}${names.map((n) => cell(LIMITS[n].unit, 9)).join('')}`);
    for (const row of rows) {
      const mark = (n) => {
        const f = findings.find((one) => one.row === row && one.check === n);
        return f ? (f.allowed ? '~' : '!') : ' ';
      };
      console.log(`  ${row.scenario.padEnd(16)}${names.map((n) => cell(row.found[n] === undefined ? '-' : row.found[n].toFixed(1), 8) + mark(n)).join('')}${row.broken ? `  BROKEN: ${row.broken}` : ''}`);
      if (row.broken) failed++;
    }
    for (const n of new Set(findings.filter((f) => f.allowed).map((f) => f.check))) console.log(`  ~ ${n}: allowed. ${findings.find((f) => f.check === n && f.allowed).allowed}`);
    for (const f of findings.filter((one) => !one.allowed)) {
      failed++;
      console.log(`  ! ${f.row.scenario}: ${LIMITS[f.check].what}: ${f.value.toFixed(1)} ${LIMITS[f.check].unit} (at most ${LIMITS[f.check].most})`);
    }
  }
  console.log(failed ? `\n${failed} thing(s) wrong.` : '\nAll creatures move as they should.');
} catch (error) {
  failed++;
  console.error(error);
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
