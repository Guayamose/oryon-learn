// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { remarkCodeCells } from './src/lib/mdx/remark-code-cells.mjs';
import { KATEX_MACROS } from './src/lib/math/macros.mjs';

// https://astro.build/config
export default defineConfig({
  site: 'http://localhost:4321',
  trailingSlash: 'always',
  integrations: [react(), mdx()],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath, remarkCodeCells],
      rehypePlugins: [[rehypeKatex, { macros: KATEX_MACROS, strict: 'ignore', trust: false, throwOnError: false }]],
    }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark-dimmed' },
      defaultColor: false,
      wrap: false,
    },
  },
  vite: {
    worker: { format: 'es' },
    optimizeDeps: { exclude: ['pyodide'] },
  },
  devToolbar: { enabled: false },
});
