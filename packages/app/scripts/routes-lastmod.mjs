#!/usr/bin/env node
/**
 * Writes or checks routes-lastmod.json: for every public page of the academy,
 * the date of its last update and a hash of its sources.
 *
 * Usage: node packages/app/scripts/routes-lastmod.mjs [--git]
 *
 * The date is the `<lastmod>` of the page in /academy/sitemap.xml and, on a
 * lesson, the "Last updated" line and the `dateModified` of its structured
 * data. It cannot be read from the history at build time: the deploy workflow
 * builds a shallow clone, where every file dates from the last commit. So the
 * date is committed, and the hash proves it still describes the sources: the
 * build (svelte.config.js) fails while a page's sources differ from the hash
 * recorded with its date.
 *
 * Without a flag, a page whose sources changed gets today's date (UTC) and its
 * new hash; the others keep theirs. With --git, every date is the day (UTC) of
 * the last commit that touched the page's sources: for the first manifest, or
 * after a change that is not an update of the pages (a move, a reformat).
 *
 * The pages are the landing (/academy), the catalogue (/academy/) and every
 * other route of routes-inventory.json, whose own `/academy` entry is the
 * build's index.html, the catalogue.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const INVENTORY = 'packages/app/routes-inventory.json';
const MANIFEST = 'packages/app/routes-lastmod.json';
const LESSONS = 'packages/lessons';
const ROUTES = 'packages/app/src/routes';
const BASE_PATH = '/academy';

/** @typedef {Record<string, { lastmod: string; sha256: string }>} Manifest */

/** @param {string} file A path relative to the repository. */
const absolute = (file) => path.join(REPOSITORY, ...file.split('/'));

/** @param {string} file */
const readJson = (file) => JSON.parse(readFileSync(absolute(file), 'utf8'));

/**
 * The public paths of the academy, in sitemap order, each in the slash form it
 * answers: the landing, the catalogue, then the other routes of the inventory.
 *
 * @param {string[]} inventory
 * @returns {string[]}
 */
export function publicPaths(inventory) {
  return [
    BASE_PATH,
    `${BASE_PATH}/`,
    ...inventory.filter((route) => route !== BASE_PATH),
  ];
}

/**
 * The files and directories a page is made of, relative to the repository: a
 * lesson is its package, the catalogue is its route and the front matter of
 * every lesson it lists, any other page is its route.
 *
 * @param {string} route
 * @param {string[]} inventory
 * @returns {string[]}
 */
function sources(route, inventory) {
  /** @param {string} name */
  const readme = (name) => `${LESSONS}/${name}/README.md`;
  const names = inventory.map((item) => item.slice(BASE_PATH.length + 1));
  if (route === BASE_PATH) return [`${ROUTES}/landing`];
  if (route === `${BASE_PATH}/`) {
    return [
      `${ROUTES}/+page.svelte`,
      `${ROUTES}/+page.ts`,
      ...names.map(readme).filter((file) => existsSync(absolute(file))),
    ];
  }
  const name = route.slice(BASE_PATH.length + 1);
  return existsSync(absolute(readme(name)))
    ? [`${LESSONS}/${name}`]
    : [`${ROUTES}/${name}`];
}

/**
 * Every file under the given files and directories, sorted, without
 * node_modules.
 *
 * @param {string[]} entries
 * @returns {string[]}
 */
function files(entries) {
  return entries
    .flatMap((entry) => {
      const stat = statSync(absolute(entry), { throwIfNoEntry: false });
      if (!stat) throw new Error(`routes-lastmod: ${entry} does not exist`);
      if (!stat.isDirectory()) return [entry];
      return files(
        readdirSync(absolute(entry))
          .filter((name) => name !== 'node_modules')
          .map((name) => `${entry}/${name}`),
      );
    })
    .sort();
}

/**
 * The hash of a page's sources: the path and the bytes of each file.
 *
 * @param {string[]} entries
 * @returns {string}
 */
function hash(entries) {
  const sha = createHash('sha256');
  for (const file of files(entries)) {
    sha.update(`${file}\0`);
    sha.update(readFileSync(absolute(file)));
    sha.update('\0');
  }
  return sha.digest('hex');
}

/**
 * The day (UTC) of the last commit that touched one of `entries`, or null when
 * the history has none.
 *
 * @param {string[]} entries
 * @returns {string | null}
 */
function lastCommitDay(entries) {
  const day = execFileSync(
    'git',
    [
      'log',
      '-1',
      '--date=format-local:%Y-%m-%d',
      '--format=%cd',
      '--',
      ...entries,
    ],
    { cwd: REPOSITORY, encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } },
  ).trim();
  return day || null;
}

/** @returns {Manifest} */
function recorded() {
  return existsSync(absolute(MANIFEST)) ? readJson(MANIFEST) : {};
}

/**
 * What routes-lastmod.json lacks to describe the pages: one line per page
 * that is missing, is no page any more, or whose sources changed. Empty when
 * the manifest is up to date.
 *
 * @returns {string[]}
 */
export function staleRoutes() {
  const inventory = readJson(INVENTORY);
  const manifest = recorded();
  const routes = publicPaths(inventory);
  return [
    ...routes.flatMap((route) => {
      const entry = manifest[route];
      if (!entry) return [`${route}: no entry`];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.lastmod))
        return [`${route}: lastmod is not a YYYY-MM-DD date`];
      return entry.sha256 === hash(sources(route, inventory))
        ? []
        : [`${route}: its sources changed`];
    }),
    ...Object.keys(manifest)
      .filter((route) => !routes.includes(route))
      .map((route) => `${route}: not a page of routes-inventory.json`),
  ];
}

/**
 * Writes the manifest, in sitemap order.
 *
 * @param {boolean} fromGit
 */
function write(fromGit) {
  const inventory = readJson(INVENTORY);
  const before = recorded();
  const today = new Date().toISOString().slice(0, 10);
  /** @type {Manifest} */
  const manifest = {};
  for (const route of publicPaths(inventory)) {
    const entries = sources(route, inventory);
    const sha256 = hash(entries);
    const kept =
      before[route]?.sha256 === sha256 ? before[route].lastmod : today;
    const lastmod = fromGit ? (lastCommitDay(entries) ?? today) : kept;
    manifest[route] = { lastmod, sha256 };
    if (before[route]?.lastmod !== lastmod) console.log(`${route} ${lastmod}`);
  }
  writeFileSync(absolute(MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  write(process.argv.includes('--git'));
}
