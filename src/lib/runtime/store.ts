import { create } from 'zustand';

export type PyodideState = 'idle' | 'loading' | 'ready' | 'busy' | 'error';
export type LabState = 'unknown' | 'disconnected' | 'connecting' | 'connected' | 'error';

export interface LabConfig {
  url: string;
  token: string;
}

interface RuntimeStore {
  pyodide: { state: PyodideState; message?: string };
  lab: { state: LabState; message?: string; config: LabConfig | null; kernel?: 'idle' | 'busy' | 'starting' | 'dead' };
  setPyodide(state: PyodideState, message?: string): void;
  setLab(patch: Partial<RuntimeStore['lab']>): void;
}

const LAB_KEY = 'atlas-lab';

export function readLabConfig(): LabConfig | null {
  try {
    const raw = localStorage.getItem(LAB_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return typeof v?.url === 'string' && typeof v?.token === 'string' ? v : null;
  } catch {
    return null;
  }
}

export function writeLabConfig(cfg: LabConfig | null) {
  try {
    if (cfg) localStorage.setItem(LAB_KEY, JSON.stringify(cfg));
    else localStorage.removeItem(LAB_KEY);
  } catch {
    /* sin almacenamiento: la conexión dura solo esta visita */
  }
}

export const useRuntime = create<RuntimeStore>((set) => ({
  pyodide: { state: 'idle' },
  lab: { state: 'unknown', config: null },
  setPyodide: (state, message) => set({ pyodide: { state, message } }),
  setLab: (patch) => set((s) => ({ lab: { ...s.lab, ...patch } })),
}));

export function effectiveTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  const t = document.documentElement.dataset.theme;
  if (t === 'dark' || t === 'light') return t;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
