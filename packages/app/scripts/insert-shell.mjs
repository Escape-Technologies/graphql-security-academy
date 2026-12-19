// escape.tech's top bar and footer on every page of the built academy
// (build/), inserted after `vite build` as escape.tech's docs/shell-contract.md
// describes ("At build time"), plus the head meta the pages carry on
// escape.tech: the canonical link and build-sha. escape-benchmarks'
// src/shell.ts does the same for the benchmarks; this file follows it.
//
// The shell is one set: head.html (inserted at the end of <head>, its module
// scripts and crossorigin="anonymous" attributes kept as exported, which the
// lessons need under Cross-Origin-Embedder-Policy: require-corp), header.html
// (right after <body>), footer.html (right before </body>), version.json and
// every file version.json lists. The build selects one set, once:
//
// - The live set of SHELL_ORIGIN/_shell/ (https://escape.tech unless
//   SHELL_ORIGIN overrides it). version.json and every file it lists are
//   fetched, and the set is used only when every fetch succeeded, both parts
//   carry their marker and every version (head.html's escape-shell-version
//   meta, the parts' data-escape-shell-version) equals version.json's sha
//   (the contract's version rule). A release of escape.tech replaces the whole
//   of /_shell/, so the published pages never load a file from there: the
//   files are published with the academy under /academy/_shell/, their URLs
//   moved from the set's prefix as escape.tech's shell-export.mjs moves a set.
// - Otherwise the whole bundled set of static/shell-fallback/, written by
//   shell-export.mjs with --prefix /academy/shell-fallback and published at
//   that path. Live and bundled files are never mixed.
//
// The build output holds exactly one set: the bundled set SvelteKit copied
// from static/ is removed when the live set is used.
//
// The inserted parts are isolated from the academy's global rules (its body
// font and color, its link and heading rules): an unlayered rule placed before
// the set's head.html reverts every property of every element of a part to the
// set's cascade layers, as in the benchmarks.
//
// A script right after the header sets `--escape-shell-header-height` on the
// root element to the height of the shell header, the sticky bar, and follows
// it when the header's height changes (its breakpoints), so a lesson's
// full-height editor fits below the bar.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The public path of the academy; the shell files are published under it. */
const BASE_PATH = '/academy';
/** The academy's public origin: its canonical links. */
const CANONICAL_ORIGIN = 'https://escape.tech';
const DEFAULT_SHELL_ORIGIN = 'https://escape.tech';
/** The live set's directory on its origin. */
const LIVE_DIR = '/_shell/';
/** Where a live set is published, under build/ (/academy/_shell/). */
const LIVE_OUT_DIR = '_shell';
/** Where the bundled set is published, under build/ (/academy/shell-fallback/). */
const FALLBACK_OUT_DIR = 'shell-fallback';

const APP_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
/** The bundled set in this repository. */
const FALLBACK_SRC = path.join(APP_DIR, 'static', FALLBACK_OUT_DIR);
/** The SvelteKit static build. */
const BUILD_DIR = path.join(APP_DIR, 'build');

/** A live fetch slower than this counts as failed. */
const FETCH_TIMEOUT_MS = 10_000;
/** Live files fetched at once. */
const FETCH_CONCURRENCY = 6;

/** The fragments: inserted into the pages, never loaded by them. */
const PARTS = ['head.html', 'header.html', 'footer.html'];
/** Files whose URLs move with the set (shell-export.mjs TEXT). */
const TEXT_FILE = /\.(?:html|css|js|mjs|json)$/i;

const SLOT = '<div data-escape-shell-slot="breadcrumb"></div>';

/** @param {string} html @param {string | null} pagePath @param {string} header */
function breadcrumb(html, pagePath, header) {
  if (!pagePath || pagePath === BASE_PATH || !header.includes(SLOT))
    return { header, schema: '' };
  const catalogue = BASE_PATH + '/';
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'Academy', path: catalogue },
  ];
  if (pagePath !== catalogue) {
    const title = /<h1\b[^>]*>([^<]+)<\/h1>/.exec(html);
    if (!title) throw new Error('Missing lesson title for ' + pagePath);
    // Svelte escapes text nodes in the prerendered lesson heading.
    const name = title[1]
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&amp;', '&')
      .trim();
    trail.push({ name, path: pagePath });
  }
  const items = trail
    .map(({ name, path }, i) =>
      i === trail.length - 1
        ? `<li><span aria-current="page">${escapeHtml(name)}</span></li>`
        : `<li><a href="${escapeHtml(path)}">${escapeHtml(name)}</a></li>`,
    )
    .join('');
  const nav = `<nav class="site-breadcrumb" aria-label="Breadcrumb"><ol>${items}</ol></nav>`;
  const list = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': trail.map(({ name, path }, i) => ({
      '@type': 'ListItem',
      'position': i + 1,
      name,
      'item': CANONICAL_ORIGIN + path,
    })),
  };
  return {
    header: header.replace(
      SLOT,
      () => `<div data-escape-shell-slot="breadcrumb">${nav}</div>`,
    ),
    schema: `<script type="application/ld+json">${JSON.stringify(list).replaceAll('<', '\\u003c')}</script>\n`,
  };
}

/**
 * Inserted before the set's head.html: the benchmarks' isolation rule. `\#`
 * names a class no element has, so the rule has one-class specificity: it
 * overrides the academy's element rules and loses to the set's own unlayered
 * rules, which come after it. The second rule gives the part roots the
 * document defaults the chrome is designed on, where they would otherwise
 * inherit the academy's body font and color.
 */
const ISOLATION =
  '<style>:where([data-escape-shell],[data-escape-shell] *):not(.\\#){all:revert-layer}' +
  ':where([data-escape-shell-slot],[data-escape-shell-slot] *):not(.\\#){all:revert-layer}' +
  ':where([data-escape-shell],[data-escape-shell-slot]):not(.\\#){color:var(--color-text-primary);font-family:var(--font-family-text);' +
  'font-size:var(--font-size-m);font-weight:var(--font-weight-medium);line-height:var(--line-height-text);' +
  '-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizelegibility;' +
  'color-scheme:normal;position:relative}</style>';

/**
 * Sets `--escape-shell-header-height` on the root element to the shell
 * header's height and keeps it while that height changes. Runs right after the
 * header's markup, before the page's own markup is painted.
 */
const HEADER_HEIGHT =
  '<script>(function(){' +
  "var header=document.querySelector('[data-escape-shell=header]');" +
  'if(!header)return;' +
  'function update(){document.documentElement.style.setProperty(' +
  "'--escape-shell-header-height',header.getBoundingClientRect().height+'px');}" +
  'update();' +
  "if(typeof ResizeObserver==='function')new ResizeObserver(update).observe(header);" +
  "else window.addEventListener('resize',update);" +
  '})();</script>';

/**
 * @typedef {object} Manifest The parts of version.json used here.
 * @property {string} sha
 * @property {string} prefix The URL prefix of every file of the set, without
 *   its trailing slash.
 * @property {string[]} files Every file of the set but version.json, relative
 *   to the prefix.
 */

/**
 * @typedef {object} Shell One version of the shell, ready to insert and
 *   publish.
 * @property {'live' | 'fallback'} source
 * @property {string} sha
 * @property {string} dir Where the set's files are published, relative to
 *   build/.
 * @property {string} head
 * @property {string} header
 * @property {string} footer
 * @property {Map<string, Uint8Array>} files Version.json and every file it
 *   lists, as published (URLs moved for a live set).
 */

/**
 * The origin of the live set: SHELL_ORIGIN, else escape.tech; null when it is
 * not an http(s) origin.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {string | null}
 */
function shellOrigin(env) {
  const value = env.SHELL_ORIGIN?.trim() || DEFAULT_SHELL_ORIGIN;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * The set the build inserts: the live set when every fetch succeeded and the
 * version rule holds, the whole bundled set otherwise. Throws only when the
 * bundled set itself is broken.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {Promise<Shell>}
 */
async function selectShell(env) {
  const origin = shellOrigin(env);
  if (origin === null) {
    console.error(
      `shell: SHELL_ORIGIN ${JSON.stringify(env.SHELL_ORIGIN)} is not an http(s) origin; using the bundled set`,
    );
  } else {
    try {
      const live = await liveShell(origin);
      if (live) return live;
    } catch (err) {
      console.error(
        `shell: live set of ${origin} not loaded: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    console.error(`shell: using the bundled set (${FALLBACK_SRC})`);
  }
  return fallbackShell(FALLBACK_SRC);
}

/**
 * The live set of `origin`, moved to /academy/_shell/; null when it fails the
 * version rule. Throws when a fetch fails.
 *
 * @param {string} origin
 * @returns {Promise<Shell | null>}
 */
async function liveShell(origin) {
  /** @param {string} file */
  const get = async (file) => {
    const res = await fetch(`${origin}${LIVE_DIR}${encodePath(file)}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  };
  const version = decode(await get('version.json'));
  const manifest = readManifest(version);
  if (!manifest || !PARTS.every((part) => manifest.files.includes(part))) {
    console.error(`shell: live version.json of ${origin} is not a set`);
    return null;
  }
  /** @type {Map<string, Uint8Array>} */
  const fetched = new Map();
  await eachLimited(manifest.files, FETCH_CONCURRENCY, async (file) => {
    fetched.set(file, await get(file));
  });
  const [head, header, footer] = PARTS.map((part) =>
    decode(/** @type {Uint8Array} */ (fetched.get(part))),
  );
  if (!consistentSet(version, head, header, footer)) {
    console.error(`shell: live set of ${origin} fails the version rule`);
    return null;
  }
  const to = `${BASE_PATH}/${LIVE_OUT_DIR}`;
  /** @type {Map<string, Uint8Array>} */
  const files = new Map();
  const moved = { ...JSON.parse(version), prefix: to };
  files.set('version.json', encode(`${JSON.stringify(moved, null, 2)}\n`));
  for (const file of manifest.files) {
    const bytes = /** @type {Uint8Array} */ (fetched.get(file));
    if (!TEXT_FILE.test(file)) {
      files.set(file, bytes);
      continue;
    }
    const text = moveUrls(decode(bytes), manifest, to);
    // A URL left on the set's prefix names a file the set does not carry: the
    // page would load it from escape.tech/_shell/, which the next release removes.
    if (text.includes(`${manifest.prefix}/`)) {
      console.error(
        `shell: live ${file} of ${origin} refers to a file outside the set`,
      );
      return null;
    }
    files.set(file, encode(text));
  }
  /** @param {string} name */
  const part = (name) => decode(/** @type {Uint8Array} */ (files.get(name)));
  return {
    source: 'live',
    sha: manifest.sha,
    dir: LIVE_OUT_DIR,
    head: part('head.html'),
    header: part('header.html'),
    footer: part('footer.html'),
    files,
  };
}

/**
 * The bundled set in `dir`; throws when it is not one complete version under
 * /academy/shell-fallback.
 *
 * @param {string} dir
 * @returns {Shell}
 */
function fallbackShell(dir) {
  /** @param {string} file */
  const read = (file) => {
    const full = path.join(dir, ...file.split('/'));
    if (!existsSync(full))
      throw new Error(`shell: bundled ${file} missing in ${dir}`);
    return new Uint8Array(readFileSync(full));
  };
  const versionBytes = read('version.json');
  const version = decode(versionBytes);
  const manifest = readManifest(version);
  const want = `${BASE_PATH}/${FALLBACK_OUT_DIR}`;
  if (!manifest || manifest.prefix !== want) {
    throw new Error(
      `shell: ${dir}/version.json is not a set under ${want} (shell-export.mjs --prefix ${want})`,
    );
  }
  /** @type {Map<string, Uint8Array>} */
  const files = new Map([['version.json', versionBytes]]);
  for (const file of manifest.files) files.set(file, read(file));
  const [head, header, footer] = PARTS.map((part) => {
    const bytes = files.get(part);
    if (!bytes)
      throw new Error(`shell: ${dir}/version.json does not list ${part}`);
    return decode(bytes);
  });
  if (!consistentSet(version, head, header, footer)) {
    throw new Error(`shell: bundled set in ${dir} fails the version rule`);
  }
  return {
    source: 'fallback',
    sha: manifest.sha,
    dir: FALLBACK_OUT_DIR,
    head,
    header,
    footer,
    files,
  };
}

/**
 * The public path of a built page, from its path relative to build/: the
 * catalogue (index.html) is /academy/, the landing (landing.html) is the bare
 * /academy that escape.tech maps to it, any other page `<x>.html` is
 * /academy/<x>. Null for 404.html, which has no URL of its own.
 *
 * @param {string} relative
 * @returns {string | null}
 */
function publicPath(relative) {
  const name = relative
    .split(path.sep)
    .join('/')
    .replace(/\.html$/, '');
  if (name === '404') return null;
  if (name === 'index') return `${BASE_PATH}/`;
  if (name === 'landing') return BASE_PATH;
  return `${BASE_PATH}/${name.replace(/(^|\/)index$/, '$1')}`;
}

/**
 * `html` (a full document) with the shell and the head meta inserted, once
 * its own head names the page (checkHead): the
 * isolation rule, head.html, the canonical link (when the page has a public
 * path) and build-sha at the end of <head>; header.html and the header-height
 * script right after <body>; footer.html right before </body>.
 *
 * @param {string} html
 * @param {Shell} shell
 * @param {string | null} pagePath
 * @param {string} buildSha
 * @returns {string}
 */
function shellDocument(html, shell, pagePath, buildSha) {
  if (/\sdata-escape-shell=/.test(html)) {
    throw new Error('the document already carries the shell');
  }
  const headEnd = html.indexOf('</head>');
  const bodyStart = /<body\b[^>]*>/.exec(html);
  const bodyEnd = html.lastIndexOf('</body>');
  if (
    headEnd < 0 ||
    !bodyStart ||
    bodyStart.index < headEnd ||
    bodyEnd < bodyStart.index
  ) {
    throw new Error('the document has no <head> and <body>');
  }
  const afterBody = bodyStart.index + bodyStart[0].length;
  if (pagePath !== null) {
    checkHead(html.slice(0, headEnd), CANONICAL_ORIGIN + pagePath);
  }
  const canonical =
    pagePath === null
      ? ''
      : `<link rel="canonical" href="${escapeHtml(CANONICAL_ORIGIN + pagePath)}">\n`;
  const { header, schema } = breadcrumb(html, pagePath, shell.header);
  const meta = `${canonical}<meta name="build-sha" content="${escapeHtml(buildSha)}">\n`;
  return (
    html.slice(0, headEnd) +
    `${ISOLATION}\n${shell.head}\n${schema}${meta}` +
    html.slice(headEnd, afterBody) +
    `\n${header}\n${HEADER_HEIGHT}\n` +
    html.slice(afterBody, bodyEnd) +
    `${shell.footer}\n` +
    html.slice(bodyEnd)
  );
}

/**
 * Throws when the head a page was prerendered with does not name the page: a
 * title or a description that is missing or the text of an unset value (a
 * route without a `load`), or an og:url that is not the canonical URL inserted
 * here.
 *
 * @param {string} head
 * @param {string} canonical
 */
function checkHead(head, canonical) {
  const tags = startTags(head);
  /** @param {string} attr @param {string} value */
  const content = (attr, value) =>
    tags
      .find((t) => t.name === 'meta' && t.attrs.get(attr) === value)
      ?.attrs.get('content');
  const title = /<title>([^<]*)<\/title>/.exec(head)?.[1].trim();
  for (const [name, value] of [
    ['title', title],
    ['description', content('name', 'description')],
  ]) {
    if (!value || value === 'undefined' || value === 'null') {
      throw new Error(`the page has no ${name} (${value ?? 'none'})`);
    }
  }
  const ogUrl = content('property', 'og:url');
  if (ogUrl !== canonical) {
    throw new Error(`og:url is ${ogUrl ?? 'missing'}, not ${canonical}`);
  }
}

/**
 * Publishes the set's files under `outDir`, in `shell.dir`, after removing
 * both set directories (the bundled set SvelteKit copied from static/, any set
 * an earlier run left), so the output holds exactly one set.
 *
 * @param {Shell} shell
 * @param {string} outDir
 */
function writeShell(shell, outDir) {
  for (const dir of [LIVE_OUT_DIR, FALLBACK_OUT_DIR]) {
    rmSync(path.resolve(outDir, dir), { recursive: true, force: true });
  }
  const root = path.resolve(outDir, shell.dir);
  for (const [file, bytes] of shell.files) {
    const target = path.resolve(root, ...file.split('/'));
    if (!target.startsWith(root + path.sep))
      throw new Error(`shell: ${file} leaves the set`);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
}

/**
 * Every .html file under `dir`, relative to it, the set directories left out
 * (their fragments are inserted, never pages).
 *
 * @param {string} dir
 * @returns {string[]}
 */
function builtPages(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.html'))
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .filter((relative) => {
      const top = relative.split(path.sep)[0];
      return top !== LIVE_OUT_DIR && top !== FALLBACK_OUT_DIR;
    })
    .sort();
}

/**
 * `text` with every URL of a file of the set moved from the set's prefix to
 * `to`: the prefix (not continuing a longer URL), then a path that, percent-
 * decoded and without its query or fragment, is a listed file. The URL keeps
 * its own encoding. The rule of escape.tech's shell-export.mjs (fromSet).
 *
 * @param {string} text
 * @param {Manifest} manifest
 * @param {string} to
 * @returns {string}
 */
function moveUrls(text, manifest, to) {
  const listed = new Set(manifest.files);
  const url = new RegExp(
    `(?<![A-Za-z0-9._~%:/@-])${escapeRegex(manifest.prefix)}/([^\\s"'()<>,\`]+)`,
    'g',
  );
  return text.replace(url, (match, rest) => {
    let name;
    try {
      name = decodeURIComponent(rest.replace(/[?#].*$/, ''));
    } catch {
      return match;
    }
    return listed.has(name) ? `${to}/${rest}` : match;
  });
}

/**
 * The parsed JSON object of a version.json, or null when it is not a JSON
 * object.
 *
 * @param {string} version
 * @returns {Record<string, unknown> | null}
 */
function parseVersion(version) {
  try {
    const parsed = JSON.parse(version);
    return parsed !== null &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/**
 * The sha, prefix and files of a version.json, or null when one is missing or
 * a file is not a path inside the set.
 *
 * @param {string} version
 * @returns {Manifest | null}
 */
function readManifest(version) {
  const parsed = parseVersion(version);
  if (!parsed) return null;
  const { sha, prefix, files } = parsed;
  if (
    typeof sha !== 'string' ||
    !sha ||
    typeof prefix !== 'string' ||
    !prefix ||
    !Array.isArray(files)
  ) {
    return null;
  }
  if (!files.every(isSetPath)) return null;
  return { sha, prefix: prefix.replace(/\/+$/, ''), files };
}

/**
 * True when `file` is a file of a set: a relative path with "/" separators, no
 * empty, "." or ".." segment, not version.json.
 *
 * @param {unknown} file
 * @returns {file is string}
 */
function isSetPath(file) {
  return (
    typeof file === 'string' &&
    file !== 'version.json' &&
    !file.includes('\\') &&
    !file.startsWith('/') &&
    file.split('/').every((s) => s !== '' && s !== '.' && s !== '..')
  );
}

/**
 * True when the four texts are one version (the contract's version rule):
 * version.json has a sha, head.html's escape-shell-version meta names it, and
 * header.html and footer.html each have their marker (data-escape-shell="header"
 * / "footer") on their root with data-escape-shell-version equal to it.
 *
 * @param {string} version
 * @param {string} head
 * @param {string} header
 * @param {string} footer
 * @returns {boolean}
 */
function consistentSet(version, head, header, footer) {
  const sha = parseVersion(version)?.sha;
  if (typeof sha !== 'string' || sha === '') return false;
  const meta = startTags(head).find(
    (t) => t.name === 'meta' && t.attrs.get('name') === 'escape-shell-version',
  );
  if (meta?.attrs.get('content') !== sha) return false;
  for (const [part, html] of [
    ['header', header],
    ['footer', footer],
  ]) {
    const root = startTags(html)[0];
    if (
      root?.attrs.get('data-escape-shell') !== part ||
      root.attrs.get('data-escape-shell-version') !== sha
    ) {
      return false;
    }
  }
  return true;
}

/**
 * The start tags of an HTML fragment, comments left out, with their attributes
 * (entities kept).
 *
 * @param {string} html
 * @returns {{ name: string; attrs: Map<string, string> }[]}
 */
function startTags(html) {
  const tags = [];
  const text = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const [, name, rest] of text.matchAll(
    /<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g,
  )) {
    /** @type {Map<string, string>} */
    const attrs = new Map();
    for (const [, key, dq, sq, bare] of rest.matchAll(
      /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
    )) {
      const k = key.toLowerCase();
      if (!attrs.has(k)) attrs.set(k, dq ?? sq ?? bare ?? '');
    }
    tags.push({ name: name.toLowerCase(), attrs });
  }
  return tags;
}

/**
 * `file` as a URL path: each segment percent-encoded.
 *
 * @param {string} file
 */
function encodePath(file) {
  return file.split('/').map(encodeURIComponent).join('/');
}

/**
 * Runs `task` on every item, at most `limit` at a time; rejects with the first
 * failure.
 *
 * @template T
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<void>} task
 */
async function eachLimited(items, limit, task) {
  let next = 0;
  const run = async () => {
    while (next < items.length) await task(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
}

/** @param {Uint8Array} bytes */
function decode(bytes) {
  return new TextDecoder().decode(bytes);
}

/** @param {string} text */
function encode(text) {
  return new TextEncoder().encode(text);
}

/** @param {string} s */
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** @param {string} s */
function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

if (!existsSync(BUILD_DIR)) {
  throw new Error(`shell: ${BUILD_DIR} does not exist; run the build first`);
}
const shell = await selectShell(process.env);
const buildSha = process.env.GITHUB_SHA || 'unknown';
const pages = builtPages(BUILD_DIR);
// Every page is rendered before any is written, so a page that cannot take the
// shell leaves the whole build as it was.
const documents = pages.map((relative) => {
  const file = path.join(BUILD_DIR, relative);
  try {
    return {
      file,
      html: shellDocument(
        readFileSync(file, 'utf8'),
        shell,
        publicPath(relative),
        buildSha,
      ),
    };
  } catch (err) {
    throw new Error(
      `shell: ${relative}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
});
for (const { file, html } of documents) writeFileSync(file, html);
writeShell(shell, BUILD_DIR);
console.log(
  `shell: ${shell.source} set ${shell.sha} inserted into ${pages.length} pages, published at ${BASE_PATH}/${shell.dir}/`,
);
