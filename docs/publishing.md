# Publishing the academy on escape.tech

The academy is a static SvelteKit site served at `https://escape.tech/academy`. It is built here, published to GitHub Pages, and escape.tech proxies its `/academy` paths to that build.

## Release

A push to `main` is the production release. `.github/workflows/pages.yaml` installs the dependencies (`YARN_CHECKSUM_BEHAVIOR=ignore yarn install --immutable`), runs `yarn build`, copies `packages/app/routes-inventory.json` into the build and deploys `packages/app/build/` to GitHub Pages (`https://escape-technologies.github.io/graphql-security-academy/`).

The same workflow also runs every day on a schedule and can be started by hand (`workflow_dispatch`). The daily run rebuilds `main` so that a release of escape.tech's top bar and footer reaches the academy within a day (see [The shell](#the-shell)).

## The build

`yarn build` in `packages/app` runs `svelte-kit sync`, `svelte-check`, `vite build` (adapter-static, base path `/academy`) and then `scripts/insert-shell.mjs`. The output in `packages/app/build/` is the released artifact:

| File                           | Page                                                                |
| ------------------------------ | ------------------------------------------------------------------- |
| `index.html`                   | The lesson catalogue (`routes/+page.svelte`), public at `/academy/` |
| `landing.html`                 | The landing page (`routes/landing/`), public at `/academy`          |
| `<lesson>.html`                | A lesson, public at `/academy/<lesson>`                             |
| `404.html`                     | The page GitHub Pages answers for a missing file                    |
| `_shell/` or `shell-fallback/` | The escape.tech shell set the pages load (exactly one)              |

Routes keep the academy's slashless convention (`trailingSlash = 'never'` in `routes/+layout.ts`): a nested route is written as `<route>.html`, never `<route>/index.html`.

The landing page is a static document: `routes/landing/+page.ts` sets `csr = false`, so it loads no client router and never boots a WebContainer. Its link to `/academy/` opens the catalogue.

## The shell

escape.tech publishes its top bar and footer as a versioned set of files at `https://escape.tech/_shell/` (escape.tech `docs/shell-contract.md`). `scripts/insert-shell.mjs` inserts that set at build time into every page of `build/`:

- It fetches `version.json` and every file it lists from `https://escape.tech/_shell/` (`SHELL_ORIGIN` overrides the origin). When every fetch succeeds and the versions agree (the contract's version rule), it moves the set's URLs to `/academy/_shell/` and publishes the files in `build/_shell/`, so the published pages never load a file from `escape.tech/_shell/`, which the next escape.tech release replaces.
- Otherwise it uses the whole bundled set in `packages/app/static/shell-fallback/`, published at `/academy/shell-fallback/`. Live and bundled files are never mixed, and the build output holds exactly one set.
- In each page it inserts `head.html` at the end of `<head>` (its tags keep `crossorigin="anonymous"`, which the lessons need under `Cross-Origin-Embedder-Policy: require-corp`), `header.html` first in `<body>` and `footer.html` last in `<body>`. It adds the canonical link (`https://escape.tech/academy/` for the catalogue, `https://escape.tech/academy` for the landing, `https://escape.tech/academy/<lesson>` for a lesson; none for `404.html`) and `<meta name="build-sha">` (`GITHUB_SHA`, `unknown` locally).
- A small script after the header sets `--escape-shell-header-height` on the root element to the height of the sticky header; the lesson editor's height subtracts it, so the exercise fits below the bar.

The build log names the set it used, for example `shell: live set <sha> inserted into 20 pages, published at /academy/_shell/`. The inserted version is also in each page as `<meta name="escape-shell-version">`.

To refresh the bundled set, build an escape.tech checkout and run its export with the academy prefix:

```sh
node scripts/build/shell-export.mjs --prefix /academy/shell-fallback --out <academy>/packages/app/static/shell-fallback
```

The bundled set is generated, minified output: `.lintignore`, `.prettierignore`, `.stylelintignore` and `eslint.config.mjs` keep the linters and the pre-commit hook away from it.

## How escape.tech serves it

escape.tech's `config/external-projects.yaml` registers the academy (rendered into `vercel.json` and the local Caddyfile):

- `/academy/<rest>` is proxied to `https://escape-technologies.github.io/graphql-security-academy/<rest>`; `/academy/` is the catalogue (`index.html`).
- The bare `/academy` is the landing page. Once escape.tech hands the landing over to the academy (et-academy-handover), it maps `/academy` to this build's `landing.html`.
- A slashed nested path (`/academy/<rest>/`) answers 301 to `/academy/<rest>`.
- `/academy/` and everything below it get `Cross-Origin-Embedder-Policy: require-corp` and `Cross-Origin-Opener-Policy: same-origin`, so the lessons are `crossOriginIsolated` and their WebContainers start. The landing page at `/academy` is not covered and needs neither.

To check a build locally through escape.tech's Caddy, put `packages/app/build/` at escape.tech's `ACADEMY_BUILD_DIR` (default `.tmp/academy-build`): Caddy then serves `/academy/*` from it with the isolation headers instead of proxying GitHub Pages.
