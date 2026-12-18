import { base } from '$app/paths';
import { lessons } from '$lessons';
import { lessonNode } from '$lib/seo.js';
import { error } from '@sveltejs/kit';
import type { FileSystemTree } from '@webcontainer/api';
import inventory from '../../../routes-inventory.json';
import lastmod from '../../../routes-lastmod.json';

export const entries = () =>
  inventory
    .filter((route) => route !== '/academy' && route !== '/academy/hello-world')
    .map((route) => ({ lesson: route.slice('/academy/'.length) }));

export const load = async ({ params }) => {
  const load = lessons.get(params.lesson);
  if (!load) error(404, `Lesson ${params.lesson} found`);
  // https://github.com/sveltejs/kit/issues/9296
  const [files, readme] = await Promise.all([
    import(`../../lessons/${params.lesson}/files.json`).then(
      (module) => module.default as FileSystemTree,
    ),
    load(),
  ]);
  const path = `${base}/${params.lesson}`;
  const { title, searchTitle, description } = readme.metadata;
  // The build fails while a lesson has no entry (scripts/routes-lastmod.mjs)
  const updated = (lastmod as Record<string, { lastmod: string }>)[path]
    .lastmod;
  return {
    readme,
    files,
    title: searchTitle ?? title,
    description,
    path,
    updated,
    jsonLd: lessonNode({ path, name: title, description }, updated),
  };
};
