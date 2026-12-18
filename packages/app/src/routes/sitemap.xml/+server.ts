import { SITE } from '$lib/seo.js';
import lastmod from '../../../routes-lastmod.json';

export const prerender = true;

/**
 * /academy/sitemap.xml: every page of routes-lastmod.json, which the build
 * keeps equal to the landing, the catalogue and the routes of
 * routes-inventory.json (scripts/routes-lastmod.mjs), on its escape.tech URL.
 */
export const GET = () =>
  new Response(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...Object.entries(lastmod).map(
        ([path, { lastmod }]) =>
          `  <url><loc>${SITE}${path}</loc><lastmod>${lastmod}</lastmod></url>`,
      ),
      '</urlset>',
      '',
    ].join('\n'),
    { headers: { 'Content-Type': 'application/xml' } },
  );
