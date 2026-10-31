import { defineConfig, devices } from '@playwright/test';

// el proyecto no carga los tipos de Node (las islas son de navegador): basta con declarar lo que se usa aquí
declare const process: { env: Record<string, string | undefined> };

// Pruebas de humo de extremo a extremo contra el servidor de desarrollo (npm run dev).
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: process.env.ATLAS_BASE ?? 'http://localhost:4321',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'movil', use: { ...devices['Pixel 7'] } },
  ],
});
