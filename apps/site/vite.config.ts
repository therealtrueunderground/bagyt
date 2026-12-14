import { defineConfig } from 'vite';
import { siteReleaseGate } from './release-check.mjs';
import { pages } from './src/links';

// Real directory entry points on a plain local file server, not only SPA fallback.
// The hashed client bundle and teaching photograph stay shared across languages.
export default defineConfig({
  plugins: [siteReleaseGate(), {
    name: 'bagyt-site-pages',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const entry = bundle['index.html'];
      if (entry?.type !== 'asset') throw new Error('Missing site entry');
      for (const page of pages) {
        if (page !== 'home') this.emitFile({type:'asset', fileName:page + '/index.html', source:entry.source});
      }
    }
  }]
});
