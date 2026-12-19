import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

test('the built Academy trail follows the catalogue and each lesson heading', () => {
  const build = new URL('../build/', import.meta.url);
  for (const file of readdirSync(build).filter((name) =>
    name.endsWith('.html'),
  )) {
    const html = readFileSync(new URL(file, build), 'utf8');
    const nav =
      /<nav class="site-breadcrumb" aria-label="Breadcrumb">(.*?)<\/nav>/.exec(
        html,
      );
    const lists = [
      ...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),
    ]
      .map((match) => JSON.parse(match[1]))
      .filter((node) => node['@type'] === 'BreadcrumbList');
    if (file === 'landing.html' || file === '404.html') {
      assert.equal(nav, null);
      assert.equal(lists.length, 0);
      continue;
    }
    assert.ok(nav, file);
    assert.equal(lists.length, 1);
    const names = ['Home', 'Academy'];
    const paths = ['/', '/academy/'];
    if (file !== 'index.html') {
      names.push(/<h1[^>]*>([^<]+)<\/h1>/.exec(html)[1].trim());
      paths.push('/academy/' + file.slice(0, -5));
    }
    assert.deepEqual(
      [...nav[1].matchAll(/<(?:span|a) [^>]+>([^<]+)/g)].map((m) => m[1]),
      names,
    );
    assert.deepEqual(
      [...nav[1].matchAll(/href="([^"]+)"/g)].map((m) => m[1]),
      paths.slice(0, -1),
    );
    assert.deepEqual(
      lists[0].itemListElement,
      names.map((name, i) => ({
        '@type': 'ListItem',
        'position': i + 1,
        name,
        'item': 'https://escape.tech' + paths[i],
      })),
    );
  }
});
