import { useEffect, useState } from 'react';

/** Lee el valor resuelto de una variable CSS del tema actual (para canvas y three.js, que no entienden var()). */
export function cssVar(name: string, el: Element = document.documentElement): string {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

export type ThemeName = 'light' | 'dark';

function currentTheme(): ThemeName {
  if (typeof document === 'undefined') return 'light';
  const t = document.documentElement.dataset.theme;
  if (t === 'light' || t === 'dark') return t;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Tema efectivo (claro/oscuro); se actualiza al cambiar el conmutador o la preferencia del sistema. */
export function useThemeName(): ThemeName {
  const [theme, setTheme] = useState<ThemeName>('light');
  useEffect(() => {
    const update = () => setTheme(currentTheme());
    update();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', update);
    window.addEventListener('atlas:theme', update);
    return () => {
      mq.removeEventListener('change', update);
      window.removeEventListener('atlas:theme', update);
    };
  }, []);
  return theme;
}

export interface ThemeTokens {
  theme: ThemeName;
  viz: string[];
  surface: string;
  bg: string;
  ink: string;
  ink2: string;
  ink3: string;
  grid: string;
  axis: string;
  accent: string;
  divNeg: string;
  divMid: string;
  divPos: string;
  seq: string[];
}

/** Colores resueltos del tema actual. Úsalo solo cuando dibujes en canvas/WebGL; en SVG usa var(--viz-1) etc. */
export function useThemeTokens(): ThemeTokens {
  const theme = useThemeName();
  const [tokens, setTokens] = useState<ThemeTokens>(() => fallbackTokens(theme));
  useEffect(() => {
    // espera un frame para que los estilos del nuevo tema estén aplicados
    const id = requestAnimationFrame(() => {
      setTokens({
        theme,
        viz: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => cssVar(`--viz-${i}`)),
        surface: cssVar('--viz-surface'),
        bg: cssVar('--bg'),
        ink: cssVar('--ink'),
        ink2: cssVar('--ink-2'),
        ink3: cssVar('--ink-3'),
        grid: cssVar('--viz-grid'),
        axis: cssVar('--viz-axis'),
        accent: cssVar('--accent'),
        divNeg: cssVar('--div-neg'),
        divMid: cssVar('--div-mid'),
        divPos: cssVar('--div-pos'),
        seq: [100, 200, 300, 400, 500, 600, 700].map((s) => cssVar(`--seq-${s}`)),
      });
    });
    return () => cancelAnimationFrame(id);
  }, [theme]);
  return tokens;
}

function fallbackTokens(theme: ThemeName): ThemeTokens {
  return {
    theme,
    viz: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'],
    surface: '#fcfcfb',
    bg: '#f9f9f7',
    ink: '#0b0b0b',
    ink2: '#52514e',
    ink3: '#6f6d68',
    grid: '#e1e0d9',
    axis: '#c3c2b7',
    accent: '#256abf',
    divNeg: '#2a78d6',
    divMid: '#f0efec',
    divPos: '#e34948',
    seq: ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'],
  };
}

/** Color categórico por índice (fijo, nunca cíclico: más de 8 series es un error de diseño). */
export const VIZ = (i: number) => `var(--viz-${Math.min(Math.max(1, i), 8)})`;

/** Colores semánticos de la notación: base canónica y papeles habituales (ver docs/DESIGN_SYSTEM.md). */
export const ROLE = {
  e1: 'var(--viz-2)', // primer vector de la base (naranja)
  e2: 'var(--viz-3)', // segundo vector de la base (aguamarina)
  e3: 'var(--viz-7)', // tercero (violeta)
  u: 'var(--viz-1)', // vector principal (azul)
  v: 'var(--viz-8)', // vector secundario (rojo)
  w: 'var(--viz-5)', // resultado / tercer vector (magenta)
  data: 'var(--viz-1)',
  model: 'var(--viz-2)',
  truth: 'var(--ink-2)',
};
