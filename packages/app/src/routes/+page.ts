import { base } from '$app/paths';
import { lessons } from '$lessons';
import { CATALOGUE_PATH, courseNode } from '$lib/seo.js';

export const load = async () => {
  const list = await Promise.all(
    [...lessons].map(async ([path, load]) => {
      const { metadata } = await load();
      return { path, ...metadata };
    }),
  );
  const description =
    'The API Security Academy is a set of free and interactive online modules that will teach you how to secure your GraphQL applications.';
  return {
    lessons: list,
    title: 'API Security Academy – Master GraphQL API vulnerabilities',
    description,
    path: CATALOGUE_PATH,
    jsonLd: courseNode(
      { path: CATALOGUE_PATH, name: 'API Security Academy', description },
      list.map(({ path, title }) => ({
        path: `${base}/${path}`,
        name: title,
      })),
    ),
  };
};
