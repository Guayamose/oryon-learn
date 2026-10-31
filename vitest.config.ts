import { defineConfig } from 'vitest/config';

// Pruebas unitarias (lógica pura y datos del temario). Las de extremo a extremo van con Playwright en tests/e2e.
export default defineConfig({
  resolve: { alias: { '@': '/src' } },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
