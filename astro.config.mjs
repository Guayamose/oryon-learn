// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { remarkCodeCells } from './src/lib/mdx/remark-code-cells.mjs';
import { KATEX_MACROS } from './src/lib/math/macros.mjs';

// https://astro.build/config
export default defineConfig({
  site: 'https://learn.oryontechnology.com',
  trailingSlash: 'always',
  integrations: [
    react(),
    mdx(),
    // mapa del sitio para los buscadores, con cada página enlazada a su versión en el otro idioma
    sitemap({
      filter: (page) => !/\/404\/?$/.test(page),
      i18n: { defaultLocale: 'es', locales: { es: 'es-ES', en: 'en-US' } },
    }),
  ],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath, remarkCodeCells],
      rehypePlugins: [[rehypeKatex, { macros: KATEX_MACROS, strict: 'ignore', trust: false, throwOnError: false }]],
    }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark-dimmed' },
      // Shiki no trae gramática de CUDA ni de Dafny: CUDA es C++ con extensiones y Dafny sigue la familia de C#.
      langAlias: { cuda: 'cpp', dafny: 'csharp' },
      defaultColor: false,
      wrap: false,
    },
  },
  vite: {
    worker: { format: 'es' },
    // carpetas de trabajo con decenas de miles de ficheros (experimentos, entorno de Python): vigilarlas bloquea el arranque
    server: { watch: { ignored: ['**/.reports/**', '**/.venv/**', '**/.lab/**'] } },
    // dependencias pre-optimizadas: evita recargas de página en desarrollo al descubrirlas sobre la marcha
    optimizeDeps: {
      exclude: ['pyodide'],
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'zustand',
        'zustand/middleware',
        'katex',
        'd3',
        'd3-array',
        'd3-scale',
        'd3-shape',
        'd3-contour',
        'd3-zoom',
        'd3-selection',
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        'lucide-react',
        '@codemirror/state',
        '@codemirror/view',
        '@codemirror/commands',
        '@codemirror/language',
        '@codemirror/lang-python',
        '@codemirror/autocomplete',
        '@lezer/highlight',
      ],
    },
  },
  devToolbar: { enabled: false },
});
