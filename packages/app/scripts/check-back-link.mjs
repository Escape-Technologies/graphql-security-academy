#!/usr/bin/env node
/**
 * Checks the "Back to Academy" link of every lesson page in a real browser.
 *
 * Usage: node packages/app/scripts/check-back-link.mjs <base-url> [--preview]
 *
 * For each lesson of routes-inventory.json, waits for the editor and its
 * README pane, then requires exactly one visible "Back to Academy" link to
 * /academy without nofollow. On the first lesson with a file to edit, opening
 * that file without changing it and clicking the link must open the /academy
 * landing page with no dialog. On the same lesson, after editing the file,
 * clicking it must ask for confirmation, and dismissing the confirmation must
 * keep the lesson and the edit.
 *
 * --preview is for `vite preview` after `yarn build`. `vite preview` serves
 * SvelteKit's output before the build inserts the escape.tech shell and the
 * canonical links, and without the cross-origin isolation headers. The check
 * serves pages and the shell from packages/app/build instead (the files that
 * are deployed), the bare /academy from landing.html as escape.tech does, and
 * adds the isolation headers. Without --preview, the base URL must do all of
 * this itself.
 *
 * Playwright is not a dependency of the Academy: the script installs it, and
 * its Chromium headless shell, in node_modules/.cache/check-back-link.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const PLAYWRIGHT_VERSION = '1.66.0';
const EDITOR_TIMEOUT = 120_000;
const LINK_TEXT = 'Back to Academy';

const args = process.argv.slice(2);
const preview = args.includes('--preview');
const baseArgument = args.find((arg) => !arg.startsWith('--'));
if (!baseArgument) {
  console.error('Usage: node check-back-link.mjs <base-url> [--preview]');
  process.exit(2);
}
const base = new URL(baseArgument);
const landingPath = '/academy';
const buildDir = new URL('../build/', import.meta.url);
const contentTypes = {
  css: 'text/css',
  html: 'text/html; charset=utf-8',
  jpg: 'image/jpeg',
  js: 'text/javascript',
  json: 'application/json',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
};

/**
 * The file of packages/app/build that escape.tech serves for a page or a
 * shell file under /academy, or null to leave the request to `vite preview`.
 */
const buildFile = (pathname, isDocument) => {
  if (pathname !== landingPath && !pathname.startsWith(`${landingPath}/`))
    return null;
  const rest = decodeURIComponent(pathname.slice(landingPath.length));
  let name;
  if (isDocument)
    name =
      rest === ''
        ? 'landing.html'
        : rest === '/'
          ? 'index.html'
          : `${rest.slice(1)}.html`;
  else if (rest.startsWith('/_shell/')) name = rest.slice(1);
  else return null;
  const file = new URL(name, buildDir);
  if (!file.href.startsWith(buildDir.href)) return null;
  return existsSync(file) && statSync(file).isFile() ? file : null;
};

const inventory = JSON.parse(
  readFileSync(new URL('../routes-inventory.json', import.meta.url), 'utf8'),
);
const lessons = inventory.filter(
  (route) => route !== '/academy' && route !== '/academy/hello-world',
);

const loadPlaywright = async () => {
  const prefix = fileURLToPath(
    new URL('../../../node_modules/.cache/check-back-link/', import.meta.url),
  );
  const manifest = `${prefix}node_modules/playwright/package.json`;
  if (
    !existsSync(manifest) ||
    JSON.parse(readFileSync(manifest, 'utf8')).version !== PLAYWRIGHT_VERSION
  ) {
    execFileSync(
      'npm',
      [
        'install',
        '--prefix',
        prefix,
        '--no-save',
        '--no-package-lock',
        '--no-audit',
        '--no-fund',
        `playwright@${PLAYWRIGHT_VERSION}`,
      ],
      { stdio: 'inherit' },
    );
  }
  const require = createRequire(manifest);
  execFileSync(
    process.execPath,
    [
      `${prefix}node_modules/playwright/cli.js`,
      'install',
      'chromium-headless-shell',
    ],
    { stdio: 'inherit' },
  );
  return require('playwright');
};

const { chromium } = await loadPlaywright();
const browser = await chromium.launch();
const failures = [];

/**
 * Opens a lesson and waits for the editor and its README pane. Rejects on an
 * editor error or a timeout.
 */
const openLesson = async (page, route) => {
  await page.goto(new URL(route, base).href, { waitUntil: 'load' });
  // The editor replaces the loading state; its file tree lists the lesson files
  const ready = page
    .locator('.directory li button')
    .first()
    .waitFor({ state: 'visible', timeout: EDITOR_TIMEOUT })
    .then(() => 'ready');
  // On an editor error the lesson page renders only a <pre> with the error
  const error = page.locator('div[style="display: contents"] > pre').first();
  const failed = error
    .waitFor({ state: 'attached', timeout: EDITOR_TIMEOUT })
    .then(async () => `editor error: ${await error.textContent()}`)
    .catch(() => new Promise(() => {}));
  const result = await Promise.race([ready, failed]);
  if (result !== 'ready') throw new Error(result);
  await page
    .locator('.markdown-content h1')
    .first()
    .waitFor({ state: 'visible', timeout: EDITOR_TIMEOUT });
};

/** Returns the one visible Back to Academy link, or throws. */
const backLink = async (page) => {
  const links = page.getByRole('link', { name: LINK_TEXT, exact: true });
  const count = await links.count();
  if (count !== 1) throw new Error(`${count} "${LINK_TEXT}" links, not 1`);
  const link = links.first();
  if (!(await link.isVisible())) throw new Error(`"${LINK_TEXT}" is hidden`);
  const href = await link.getAttribute('href');
  if (href !== '/academy') throw new Error(`"${LINK_TEXT}" links ${href}`);
  const rel = (await link.getAttribute('rel')) ?? '';
  if (rel.split(/\s+/).includes('nofollow'))
    throw new Error(`"${LINK_TEXT}" has rel="${rel}"`);
  return link;
};

const check = async (route, steps) => {
  const context = await browser.newContext();
  if (preview) {
    // Pages and the shell come from the build, as escape.tech serves them,
    // with the cross-origin isolation headers the editor needs
    await context.route(
      (url) => url.origin === base.origin,
      async (route) => {
        const isDocument = route.request().resourceType() === 'document';
        const file = buildFile(
          new URL(route.request().url()).pathname,
          isDocument,
        );
        if (!file) return route.fallback();
        const extension = file.pathname.split('.').pop() ?? '';
        const headers = {
          'content-type': contentTypes[extension] ?? 'application/octet-stream',
        };
        if (isDocument) {
          headers['cross-origin-opener-policy'] = 'same-origin';
          headers['cross-origin-embedder-policy'] = 'require-corp';
        }
        await route.fulfill({ status: 200, headers, body: readFileSync(file) });
      },
    );
  }
  const page = await context.newPage();
  // Uncaught page errors are reported, not failed on: the editor's own
  // warnings (such as Monaco running without web workers) are not this check's
  const pageErrors = new Set();
  page.on('pageerror', (error) => pageErrors.add(error.message || error.name));
  try {
    await openLesson(page, route);
    await backLink(page);
    if (steps) await steps(page);
    console.log(`ok   ${route}`);
  } catch (error) {
    failures.push(route);
    const isolated = await page
      .evaluate(() => globalThis.crossOriginIsolated)
      .catch(() => 'unknown');
    console.error(
      `FAIL ${route}: ${error.message.split('\n')[0]} (crossOriginIsolated: ${isolated})`,
    );
  } finally {
    for (const message of pageErrors)
      console.warn(`     ${route}: page error: ${message}`);
    await context.close();
  }
};

/** The first JavaScript or JSON file at the root of the editor's file tree */
const editableFile = (page) =>
  page
    .locator('.directory li > button')
    .filter({ hasText: /\.(js|json)\s*$/ })
    .first();

/** Opens the editable file and types a line into it; returns the line */
const editFile = async (page) => {
  await openFile(page);
  const editor = page.locator('.monaco-editor').first();
  await editor.click();
  const edit = `back-link-check-${Date.now()}`;
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.type(`${edit}\n`);
  await page
    .locator('.monaco-editor .view-lines', { hasText: edit })
    .first()
    .waitFor({ state: 'visible' });
  return edit;
};

/** Opens the editable file in the editor, without changing it */
const openFile = async (page) => {
  await editableFile(page).click();
  await page
    .locator('.monaco-editor')
    .first()
    .waitFor({ state: 'visible', timeout: EDITOR_TIMEOUT });
};

/** Back to the README pane, where the link is */
const showReadme = (page) =>
  page.getByText('README.md', { exact: true }).first().click();

const clickWithCleanEditor = async (page) => {
  // A file open but unchanged leaves nothing to lose
  await openFile(page);
  await showReadme(page);
  let dialog;
  page.on('dialog', async (shown) => {
    dialog = shown.type();
    await shown.dismiss();
  });
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().isNavigationRequest() &&
        response.frame() === page.mainFrame(),
    ),
    (await backLink(page)).click(),
  ]);
  if (dialog) throw new Error(`clean editor showed a ${dialog} dialog`);
  if (response.status() !== 200)
    throw new Error(`${response.url()} answered ${response.status()}`);
  await page.waitForLoadState('load');
  const landed = new URL(page.url()).pathname;
  if (landed !== landingPath)
    throw new Error(`landed on ${landed}, not ${landingPath}`);
  // The landing page, not the lesson catalogue or an error page
  const heading = page.locator('main.academy-heading h1');
  if ((await heading.count()) !== 1 || !(await heading.isVisible()))
    throw new Error('the landing page heading is missing');
  const canonical = await page
    .locator('link[rel="canonical"]')
    .getAttribute('href');
  if (new URL(canonical ?? '', page.url()).pathname !== landingPath)
    throw new Error(`landing page canonical is ${canonical}`);
};

const clickWithDirtyEditor = async (page) => {
  const route = new URL(page.url()).pathname;
  const edit = await editFile(page);
  await showReadme(page);
  // The dialog blocks the click until it is answered: dismiss it right away
  let dialog;
  page.once('dialog', async (shown) => {
    dialog = shown.type();
    await shown.dismiss();
  });
  await (await backLink(page)).click();
  if (dialog !== 'confirm')
    throw new Error(`dirty editor showed ${dialog ?? 'no'} confirm dialog`);

  // Nothing navigates, and the edit is still in the editor
  await page.waitForTimeout(1000);
  if (new URL(page.url()).pathname !== route)
    throw new Error(`left the lesson for ${page.url()}`);
  await editableFile(page).click();
  const kept = await page
    .locator('.monaco-editor .view-lines', { hasText: edit })
    .first()
    .isVisible();
  if (!kept) throw new Error('the edit was lost');
};

try {
  // Lessons with a file to edit; some have only a README
  const editable = [];
  for (const route of lessons) {
    await check(route, async (page) => {
      if (await editableFile(page).count()) editable.push(route);
    });
  }
  if (editable.length) {
    await check(editable[0], clickWithCleanEditor);
    await check(editable[0], clickWithDirtyEditor);
  } else {
    failures.push('dirty editor');
    console.error('FAIL no lesson has a JavaScript or JSON file to edit');
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`${failures.length} check(s) failed: ${failures.join(', ')}`);
  process.exit(1);
}
console.log(
  `${lessons.length} lessons: one "${LINK_TEXT}" link each; an unchanged open file opens the landing page; an unsaved edit asks first`,
);
