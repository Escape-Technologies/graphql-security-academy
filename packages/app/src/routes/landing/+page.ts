// The /academy landing page escape.tech serves at the bare /academy path. It
// stays a static document: no client router and no WebContainer boot.
export const csr = false;

export const load = () => ({
  title: 'Free API Security Training Online | Escape Academy',
  description: 'Explore Escape Academy resources on application security.',
});
