import type { WebContainer } from '@webcontainer/api';
import 'unplugin-icons/types/svelte';

// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
  namespace App {
    // interface Error {}
    // interface Locals {}
    // What the layout's head tags read: every page's `load` returns them.
    interface PageData {
      title: string;
      description: string;
      /** The public path of the page, in the slash form it answers. */
      path: string;
      jsonLd: import('$lib/seo.js').JsonLd;
    }
    // interface Platform {}
  }

  interface Window {
    webcontainer: Promise<WebContainer>;
  }
}
