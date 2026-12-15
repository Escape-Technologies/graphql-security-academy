<script lang="ts">
  // This component is browser only thanks to `{#await}` in its parent
  import { base } from '$app/paths';
  import logo from '$assets/logo.svg?url';
  import type { WebContainer } from '@webcontainer/api';
  import { onMount, type ComponentType } from 'svelte';
  import Explorer from './Explorer.svelte';
  import Pane, { open } from './Pane.svelte';
  import type { PaneChild } from './panes/index.js';
  import { ShellService } from './shell.js';

  export let container: WebContainer;
  export let Readme: ComponentType;
  export let dirty = false;
  /** A file has edits that are not saved */
  export let unsaved = false;

  $: dirty = children.some(({ type }) => type !== 'markdown');
  // `selected` too: saving the selected file only updates `selected`
  $: unsaved =
    (selected, children.some((child) => child.type === 'file' && child.dirty));

  const shellService = new ShellService(container);

  let children: PaneChild[] = [
    {
      type: 'markdown',
      name: 'README.md',
      context: { contents: Readme },
    },
  ];
  let selected = children[0];
  let saving = false;
  let menuHeight = 0;

  onMount(() =>
    container.on('server-ready', (port, url) => {
      $open({
        name: 'Preview',
        type: 'browser',
        context: { url },
      } satisfies PaneChild<'browser'>);
    }),
  );

  const saveAll = async () => {
    if (saving) return;
    saving = true;
    try {
      for (const child of children.filter(
        (child): child is PaneChild<'file'> => child.type === 'file',
      )) {
        await container.fs.writeFile(
          child.name,
          child.context.contents,
          'utf8',
        );
        child.dirty = false;
      }
      children = [...children];
    } catch (error) {
      console.error(error);
    } finally {
      saving = false;
    }
  };

  const save = async () => {
    if (saving) return;
    saving = true;
    try {
      if (selected.type !== 'file') return;
      const child = selected as PaneChild<'file'>;
      await container.fs.writeFile(child.name, child.context.contents, 'utf8');
      selected.dirty = false;
    } finally {
      saving = false;
    }
  };

  const openBrowser = () => {
    $open({
      name: 'Browser',
      type: 'browser',
      context: { url: `${base}/hello-world` },
    } satisfies PaneChild<'browser'>);
  };

  const openFile = async (path: string) => {
    const name = path.slice(1);

    const matching = children.find((child) => child.name === name);
    if (matching) {
      selected = matching;
      return;
    }

    $open(
      name === 'README.md'
        ? ({
            type: 'markdown',
            name,
            context: {
              contents: Readme,
            },
          } satisfies PaneChild<'markdown'>)
        : ({
            type: 'file',
            name,
            context: {
              contents: await container.fs.readFile(path, 'utf8'),
              path,
              extension: path.split('.').pop() ?? '',
            },
          } satisfies PaneChild<'file'>),
    );
  };

  const openTerminal = () => {
    $open({
      type: 'terminal',
      name: 'Terminal',
      context: {
        async attach(terminal) {
          await shellService.initTerminal(terminal);
        },
      },
    } satisfies PaneChild<'terminal'>);
  };
</script>

<svelte:window
  on:keydown={async (event) => {
    if (event.key === 's' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      await save();
    }
  }}
/>

<main style:--menu-height="{menuHeight}px">
  <div class="menu" bind:offsetHeight={menuHeight}>
    <a href="{base}/" style:text-decoration="none">
      <img src={logo} alt="Home" />
    </a>
    <button on:click={save}>Save</button>
    <button on:click={saveAll}>Save All</button>
    <button on:click={openBrowser}>New browser</button>
    <button on:click={openTerminal}>New terminal</button>
  </div>
  <div class="directory container">
    <Explorer
      name="/"
      path=""
      {container}
      on:click={({ detail: path }) => openFile(path)}
    />
  </div>
  <div class="container" style:grid-area="main">
    <Pane bind:children bind:selected activeOnMount />
  </div>
</main>

<style lang="scss">
  main {
    box-sizing: content-box;
    display: grid;

    /*
     * The sticky toolbar cannot leave its containing block, this element. An
     * empty last row as tall as the toolbar, laid over what follows, lets it
     * stay below the shell header until the editor's last row has scrolled
     * under it.
     */
    grid-template:
      'menu menu' auto
      'directory main' 1fr
      '. .' var(--menu-height) / 15em 1fr;
    height: calc(
      100dvh - var(--escape-shell-header-height, 0px) + var(--menu-height)
    );
    margin-bottom: calc(-1 * var(--menu-height));

    /* clip, not hidden: a scroll container would keep the toolbar from sticking */
    overflow: clip;
    user-select: none;

    > * {
      display: block;
      width: 100%;
      height: 100%;
    }

    /* Below about 600 px the file tree goes above the pane, which gets the full width */
    /* stylelint-disable-next-line media-feature-range-notation */
    @media (max-width: 37.5rem) {
      grid-template:
        'menu' auto
        'directory' auto
        'main' minmax(0, 1fr)
        '.' var(--menu-height) / minmax(0, 1fr);

      .directory {
        height: auto;
        max-height: 8em;
        overflow: auto;
      }
    }
  }

  img {
    width: 1.5em;
    height: 1.5em;
    vertical-align: bottom;
  }

  .directory {
    grid-area: directory;
  }

  .container {
    overflow: hidden;
    border: 1px solid black;
  }

  .menu {
    /* The toolbar stays below the shell header while the editor is in view */
    position: sticky;
    top: var(--escape-shell-header-height, 0);
    z-index: 2;
    display: flex;
    grid-area: menu;
    gap: 0.25em;
    padding: 0.25em;
    background: var(--bg);

    button {
      padding: 0.25em 0.5em;
    }

    a {
      padding: 0.25em;
    }

    button,
    a {
      font-family: inherit;
      color: inherit;
      background: none;
      border: none;
      border-radius: 0.25em;
      transition: background 0.2s ease-in-out;

      &:hover,
      &:focus {
        background: var(--hovered);
      }
    }
  }
</style>
