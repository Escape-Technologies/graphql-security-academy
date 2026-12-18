<script context="module" lang="ts">
  /** The Academy landing page, outside this app's base path */
  export const academyHref = '/academy';
</script>

<script lang="ts">
  import { page } from '$app/stores';
  import '$assets/markdown-content.scss';
  import '$assets/prism.scss';
  import { getAuthorsDetails } from '$lessons';
  import {
    deleteCompleted,
    getCompleted,
    markCompleted,
  } from '$lib/progress.js';
  import { confetti } from '@neoconfetti/svelte';
  import { onMount, tick } from 'svelte';
  import Github from '~icons/simple-icons/github';
  import type { PageData } from './$types.js';

  $: ({ readme, updated } = $page.data as PageData);

  /** The same text on the server and in every browser: one locale, UTC. */
  const longDate = new Intl.DateTimeFormat('en', {
    dateStyle: 'long',
    timeZone: 'UTC',
  });

  let completed = false;
  onMount(() => {
    completed = getCompleted().has($page.params.lesson);
  });

  let showConfetti = false;
</script>

<article class="markdown-content">
  {#if showConfetti}
    <div
      style="position: absolute; inset: 0;
      display: flex; justify-content: center; pointer-events: none"
    >
      <div use:confetti />
    </div>
  {/if}

  <p>
    <a href={academyHref} data-sveltekit-reload>Back to Academy</a>
  </p>

  <h1>{readme.metadata.title}</h1>

  <aside>
    <p>{readme.metadata.description}</p>
    <p>
      Last updated
      <time datetime={updated}>{longDate.format(new Date(updated))}</time>
    </p>
    {#if readme.metadata.authors?.length}
      <ul class="authors">
        <li>Lesson written by:</li>
        {#each getAuthorsDetails(readme.metadata.authors) as { name, github }}
          <li>
            <a href="https://github.com/{github}" target="_blank">
              <img
                src="https://avatars.githubusercontent.com/{github}?s=48"
                alt=""
                width="24"
                height="24"
                crossorigin="anonymous"
                loading="lazy"
              />
              {name}
            </a>
          </li>
        {/each}
      </ul>
    {/if}
    <p>
      <a
        href="https://github.com/Escape-Technologies/graphql-security-academy/tree/main/packages/lessons/{$page
          .params.lesson}/"
      >
        <Github /> Improve this lesson on GitHub
      </a>
    </p>
  </aside>

  <svelte:component this={readme.default} />

  <footer>
    <h2>Well done!</h2>

    <p>Track your progression and gain points!</p>

    <p>
      <button
        on:click={() => {
          if (completed) {
            deleteCompleted($page.params.lesson);
            completed = false;
          } else {
            showConfetti = false;
            tick().then(() => (showConfetti = true));
            markCompleted($page.params.lesson);
            completed = true;
          }
        }}
      >
        {#if completed}
          Mark lesson as ongoing
        {:else}
          Mark lesson as completed
        {/if}
      </button>
    </p>
  </footer>
</article>

<style lang="scss">
  aside,
  footer {
    padding: 0 1rem;
    margin-block: 1rem;
    border: 0.125rem solid var(--dark);
    border-radius: 0.25rem;

    > * {
      margin-block: 1rem;
    }
  }

  a {
    color: inherit;
    text-decoration: inherit;
  }

  .authors {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5em;
    padding: 0;
    list-style: none;

    li a {
      display: flex;
      gap: 0.25rem;
      align-items: center;

      img {
        width: 1.5em;
        height: 1.5em;
        border-radius: 50%;
      }
    }
  }
</style>
