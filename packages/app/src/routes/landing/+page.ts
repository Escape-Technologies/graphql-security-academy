import { base } from '$app/paths';
import { webPage } from '$lib/seo.js';

// The /academy landing page escape.tech serves at the bare /academy path. It
// stays a static document: no client router and no WebContainer boot.
export const csr = false;

export const load = () => {
  const description =
    'Explore Escape Academy resources on application security.';
  return {
    title: 'Free API Security Training Online | Escape Academy',
    description,
    path: base,
    jsonLd: webPage({ path: base, name: 'Escape Academy', description }),
  };
};
