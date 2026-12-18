import { base } from '$app/paths';
import { webPage } from '$lib/seo.js';

// The page a lesson's browser pane opens first. It is no lesson, so it names
// its own title and description: without them the layout printed `undefined`.
export const load = () => {
  const path = `${base}/hello-world`;
  const title = 'Hello World | Escape Academy';
  const description =
    'The page the browser pane of an Escape Academy lesson shows before the lesson starts its own GraphQL application.';
  return {
    title,
    description,
    path,
    jsonLd: webPage({ path, name: 'Hello World!', description }),
  };
};
