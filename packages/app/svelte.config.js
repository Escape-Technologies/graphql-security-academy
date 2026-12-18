import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { mdsvex } from 'mdsvex';
import { readFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import rehypeExternalLinks from 'rehype-external-links';
import { staleRoutes } from './scripts/routes-lastmod.mjs';

const inventory = JSON.parse(
  readFileSync(new URL('./routes-inventory.json', import.meta.url), 'utf8'),
);
const staticAdapter = adapter();

/** Hosts of the Escape site, whose links are followed by search engines. */
const ownHosts = new Set(['escape.tech', 'www.escape.tech']);

/**
 * `rel` of an external link: links to the Escape site are followed (only
 * `noopener`, since they open in a new tab); every other external link keeps
 * the plugin's default `nofollow`. Relative links are never visited by the
 * plugin and keep no `rel`.
 *
 * @param {{ properties: { href?: unknown } }} element
 */
const externalLinkRel = (element) => {
  try {
    // The base only resolves protocol-relative links (`//host/path`).
    const { hostname } = new URL(
      String(element.properties.href),
      'https://example.invalid/',
    );
    if (ownHosts.has(hostname.toLowerCase())) return ['noopener'];
  } catch {
    // An unparsable URL is treated as any other external link.
  }
  return ['nofollow'];
};

/** @type {import('@sveltejs/kit').Config} */
const config = {
  extensions: ['.md', '.svelte'],
  preprocess: [
    mdsvex({
      extension: '.md',
      // @ts-expect-error The types are broken
      rehypePlugins: [
        [rehypeExternalLinks, { target: '_blank', rel: externalLinkRel }],
      ],
    }),
    vitePreprocess(),
  ],

  kit: {
    adapter: {
      ...staticAdapter,
      async adapt(builder) {
        const lessons = (await readdir('../lessons', { withFileTypes: true }))
          .filter((entry) => entry.isDirectory())
          .map((entry) => `/academy/${entry.name}`);
        const expected = [
          '/academy',
          '/academy/hello-world',
          ...lessons,
        ].sort();
        if (
          JSON.stringify([...inventory].sort()) !== JSON.stringify(expected)
        ) {
          throw new Error('routes-inventory.json does not match lesson routes');
        }
        // A date of routes-lastmod.json is in the sitemap and on its lesson:
        // it must describe the sources this build reads.
        const stale = staleRoutes();
        if (stale.length) {
          throw new Error(
            `routes-lastmod.json is out of date (run node scripts/routes-lastmod.mjs and commit it):\n${stale.join('\n')}`,
          );
        }
        await staticAdapter.adapt(builder);
        for (const route of inventory) {
          const relative = route.slice('/academy'.length).replace(/^\//, '');
          const file = join(
            'build',
            relative ? `${relative}.html` : 'index.html',
          );
          if (!(await stat(file).catch(() => null))?.isFile()) {
            throw new Error(`Missing prerendered route ${route}: ${file}`);
          }
        }
      },
    },
    alias: {
      $assets: './src/assets',
      $lessons: './src/lessons',
    },
    paths: {
      base: '/academy',
      relative: false,
    },
  },
};

export default config;
