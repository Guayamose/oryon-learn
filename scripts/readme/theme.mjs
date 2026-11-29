// Tokens y estilos comunes de las imágenes del README: los mismos de src/styles/tokens.css y del Oryon Design Kit.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { ROOT } from './data.mjs';

const url = (path) => pathToFileURL(join(ROOT, path)).href;

export const THEMES = {
  light: {
    bg: '#ffffff', surface: '#ffffff', surface2: '#f6f7f9', surface3: '#eef0f3',
    ink: '#141314', ink2: '#4f535b', ink3: '#676c75', muted: '#8b9098',
    line: 'rgba(20, 19, 20, 0.1)', lineStrong: 'rgba(20, 19, 20, 0.18)',
    brand: '#1478d5', brandLight: '#5aa9ef', brandSoft: '#e4f0fb', accent: '#0f63b3',
    shadow: '0 1px 2px rgba(20,19,20,.06), 0 12px 40px -12px rgba(20,19,20,.18)',
    logo: url('public/brand/oryon-learn/oryon-learn-horizontal-offblack-blue.svg'),
    isotype: url('public/brand/oryon-learn/oryon-isotipo-blue.svg'),
  },
  dark: {
    bg: '#141314', surface: '#1b1b1d', surface2: '#171719', surface3: '#252528',
    ink: '#f4f4f4', ink2: '#b2bbc5', ink3: '#98a1ac', muted: '#7b838d',
    line: 'rgba(255, 255, 255, 0.1)', lineStrong: 'rgba(255, 255, 255, 0.18)',
    brand: '#1478d5', brandLight: '#6db3f2', brandSoft: '#10263d', accent: '#5aa9ef',
    shadow: '0 1px 2px rgba(0,0,0,.4), 0 16px 48px -12px rgba(0,0,0,.7)',
    logo: url('public/brand/oryon-learn/oryon-learn-horizontal-white-blue.svg'),
    isotype: url('public/brand/oryon-learn/oryon-isotipo-blue.svg'),
  },
};

export const FLOW_HERO = url('src/lib/brand/flow-hero.js');

export function baseCss(t) {
  const font = (pkg, file) => url(`node_modules/@fontsource-variable/${pkg}/files/${file}`);
  return `
@font-face { font-family: 'Inter'; font-weight: 100 900; src: url('${font('inter', 'inter-latin-wght-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'Inter Tight'; font-weight: 100 900; src: url('${font('inter-tight', 'inter-tight-latin-wght-normal.woff2')}') format('woff2'); }
@font-face { font-family: 'JetBrains Mono'; font-weight: 100 800; src: url('${font('jetbrains-mono', 'jetbrains-mono-latin-wght-normal.woff2')}') format('woff2'); }
:root {
  --bg: ${t.bg}; --surface: ${t.surface}; --surface-2: ${t.surface2}; --surface-3: ${t.surface3};
  --ink: ${t.ink}; --ink-2: ${t.ink2}; --ink-3: ${t.ink3}; --muted: ${t.muted};
  --line: ${t.line}; --line-strong: ${t.lineStrong};
  --brand: ${t.brand}; --brand-light: ${t.brandLight}; --brand-soft: ${t.brandSoft}; --accent: ${t.accent};
  --shadow: ${t.shadow};
}
* { box-sizing: border-box; }
html, body { margin: 0; background: transparent; }
body { color: var(--ink); font-family: 'Inter', system-ui, sans-serif; -webkit-font-smoothing: antialiased; font-feature-settings: 'cv11', 'ss01'; }
#frame { position: relative; overflow: hidden; background: var(--bg); }
.eyebrow { font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 500; letter-spacing: 0.16em; text-transform: uppercase; color: var(--ink-3); margin: 0; }
.eyebrow.blue { color: var(--accent); }
.display { font-family: 'Inter Tight', 'Inter', sans-serif; font-weight: 450; letter-spacing: -0.045em; line-height: 1; margin: 0; }
.title { font-family: 'Inter Tight', 'Inter', sans-serif; font-weight: 500; letter-spacing: -0.03em; line-height: 1.1; margin: 0; }
.mono { font-family: 'JetBrains Mono', monospace; }
.wave { position: absolute; pointer-events: none; }
.wave canvas { display: block; width: 100%; height: 100%; }
`;
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
