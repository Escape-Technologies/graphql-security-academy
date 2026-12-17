import { lessons } from '$lessons';
import { error } from '@sveltejs/kit';
import type { FileSystemTree } from '@webcontainer/api';
import inventory from '../../../routes-inventory.json';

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
  return {
    readme,
    files,
    title: readme.metadata.searchTitle ?? readme.metadata.title,
    description: readme.metadata.description,
  };
};
