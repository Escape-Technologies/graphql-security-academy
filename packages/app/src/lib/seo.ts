/**
 * The public origin of the academy. Every URL in a head tag, in the sitemap
 * and in the structured data is built on it, never on the host that serves the
 * build (GitHub Pages, under another path).
 */
export const SITE = 'https://escape.tech';

/** The public path of the academy, the app's base path. */
const ACADEMY = '/academy';

/** The catalogue, at the slashed root; the bare path is the landing page. */
export const CATALOGUE_PATH = `${ACADEMY}/`;

/** The image a shared page shows, with the real size of the file. */
export const SHARE_IMAGE = {
  url: `${SITE}${ACADEMY}/Escape_academy_logo.jpg`,
  width: 1466,
  height: 766,
  alt: 'API Security Academy',
};

// escape.tech defines its organization and its site once, on its own pages. The
// academy refers to them by `@id` and never defines them again.
const organization = { '@id': `${SITE}/#organization` };
const website = { '@id': `${SITE}/#website` };
const course = { '@id': `${SITE}${CATALOGUE_PATH}#course` };

export type JsonLd = Record<string, unknown>;

interface Page {
  /** The public path of the page, in the slash form it answers. */
  path: string;
  name: string;
  description: string;
}

/** What every node says about its page. */
const common = ({ path, name, description }: Page) => ({
  name,
  description,
  url: `${SITE}${path}`,
  inLanguage: 'en',
});

/** A page that is neither the catalogue nor a lesson. */
export const webPage = (page: Page): JsonLd => ({
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': `${SITE}${page.path}#webpage`,
  ...common(page),
  'publisher': organization,
  'isPartOf': website,
});

/**
 * The catalogue: the course and the lessons it lists. The catalogue says the
 * academy is free, so the course does too.
 */
export const courseNode = (
  page: Page,
  lessons: Array<{ path: string; name: string }>,
): JsonLd => ({
  '@context': 'https://schema.org',
  ...course,
  '@type': 'Course',
  ...common(page),
  'isAccessibleForFree': true,
  'provider': organization,
  'publisher': organization,
  'isPartOf': website,
  'hasPart': lessons.map(({ path, name }) => ({
    '@type': 'LearningResource',
    '@id': `${SITE}${path}#lesson`,
    name,
    'url': `${SITE}${path}`,
  })),
});

/** A lesson, with the date of its last update, which the lesson shows. */
export const lessonNode = (page: Page, dateModified: string): JsonLd => ({
  '@context': 'https://schema.org',
  '@type': 'LearningResource',
  '@id': `${SITE}${page.path}#lesson`,
  ...common(page),
  'learningResourceType': 'tutorial',
  dateModified,
  'provider': organization,
  'publisher': organization,
  'isPartOf': [course, website],
});

/**
 * The script element of a node, for `{@html}` in the head. `<` is escaped so
 * that no text of the node can close the element.
 */
export const jsonLdScript = (node: JsonLd) =>
  `<script type="application/ld+json">${JSON.stringify(node).replace(/</g, '\\u003c')}</script>`;
