<script lang="ts">
  import { page } from '$app/stores';
  import { jsonLdScript, SHARE_IMAGE, SITE } from '$lib/seo.js';
  import '../app.scss';
</script>

<svelte:head>
  <title>{$page.data.title}</title>
  <meta name="title" property="og:title" content={$page.data.title} />
  <meta name="image" property="og:image" content={SHARE_IMAGE.url} />
  <meta property="og:image:width" content={String(SHARE_IMAGE.width)} />
  <meta property="og:image:height" content={String(SHARE_IMAGE.height)} />
  <meta property="og:image:alt" content={SHARE_IMAGE.alt} />
  <meta
    name="description"
    property="og:description"
    content={$page.data.description}
  />
  <meta property="og:url" content="{SITE}{$page.data.path}" />
  <meta property="og:type" content="website" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="author" content="Escape AppSec Company" />
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- built by jsonLdScript, which escapes the node -->
  {@html jsonLdScript($page.data.jsonLd)}
</svelte:head>

<slot />
