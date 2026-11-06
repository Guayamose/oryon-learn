import type { CSSProperties } from 'react';
import { fitScales, type Scale } from './lib';

/*
  Nube de puntos 2D compartida por los interactivos de m12-l17. Misma unidad en x e y (las distancias de una
  incrustación se leen en el plano, no por eje), ajustada a los puntos o a un dominio dado.
*/

export interface Domain {
  cx: number;
  cy: number;
  /** semianchura visible en unidades de datos */
  half: number;
}

/** Dominio que encaja los puntos (con un margen) en un lienzo w × h. */
export function autoDomain(Y: ArrayLike<number>, n: number, w: number, h: number, robust = true): Domain {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    xs.push(Y[2 * i]);
    ys.push(Y[2 * i + 1]);
  }
  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  const q = (a: number[], f: number) => a[Math.min(a.length - 1, Math.max(0, Math.round(f * (a.length - 1))))];
  const lo = robust ? 0.005 : 0;
  const hi = robust ? 0.995 : 1;
  const x0 = q(xs, lo);
  const x1 = q(xs, hi);
  const y0 = q(ys, lo);
  const y1 = q(ys, hi);
  const half = Math.max(1e-9, ((x1 - x0) * h > (y1 - y0) * w ? (x1 - x0) / 2 : ((y1 - y0) / 2) * (w / h)) * 1.06);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, half };
}

export function domainScales(dom: Domain, w: number, h: number, pad = 0): { sx: Scale; sy: Scale; k: number } {
  const k = Math.max(1, w / 2 - pad) / dom.half;
  const r = (v: number) => Math.round(v * 100) / 100;
  return { sx: (v) => r(w / 2 + (v - dom.cx) * k), sy: (v) => r(h / 2 - (v - dom.cy) * k), k };
}

export interface Arrow2 {
  /** vectores (longitud 2n) en unidades de datos */
  v: Float64Array;
  color: string;
  /** píxeles por unidad de datos de fuerza */
  gain: number;
  /** longitud máxima en píxeles */
  max: number;
}

export function EmbeddingPlot({
  Y,
  n,
  w,
  h,
  colors,
  r = 2.6,
  dom,
  selected,
  onPick,
  arrows,
  links,
  frame = true,
  opacity = 0.88,
  ariaLabel,
  style,
  pad = 0,
}: {
  Y: ArrayLike<number>;
  n: number;
  w: number;
  h: number;
  colors: string[];
  r?: number;
  dom?: Domain;
  selected?: number | null;
  onPick?: (i: number) => void;
  arrows?: Arrow2[];
  /** líneas desde el punto i hasta cada j de `js` */
  links?: { i: number; js: number[]; color: string };
  frame?: boolean;
  opacity?: number;
  ariaLabel: string;
  style?: CSSProperties;
  /** margen en píxeles alrededor de los puntos (para que quepan las flechas) */
  pad?: number;
}) {
  const d = dom ?? autoDomain(Y, n, w, h);
  const { sx, sy } = domainScales(d, w, h, pad);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={ariaLabel} style={{ display: 'block', maxWidth: '100%', overflow: 'hidden', touchAction: 'manipulation', ...style }}>
      {frame && <rect x={0.5} y={0.5} width={w - 1} height={h - 1} fill="none" stroke="var(--viz-grid)" />}
      {arrows?.map((a, ai) => (
        <g key={`a${ai}`} stroke={a.color} strokeWidth={1.3} strokeLinecap="round" fill="none" opacity={0.85}>
          {Array.from({ length: n }, (_, i) => {
            let dx = a.v[2 * i] * a.gain;
            let dy = -a.v[2 * i + 1] * a.gain;
            const L = Math.hypot(dx, dy);
            if (L < 1.2) return null;
            if (L > a.max) {
              dx *= a.max / L;
              dy *= a.max / L;
            }
            const x0 = sx(Y[2 * i]);
            const y0 = sy(Y[2 * i + 1]);
            const x1 = r2(x0 + dx);
            const y1 = r2(y0 + dy);
            const l = Math.hypot(dx, dy);
            const ux = dx / l;
            const uy = dy / l;
            const hs = Math.min(4.5, l * 0.45);
            return (
              <path
                key={i}
                d={`M${x0},${y0}L${x1},${y1}M${r2(x1 - hs * (ux * 0.87 - uy * 0.5))},${r2(y1 - hs * (uy * 0.87 + ux * 0.5))}L${x1},${y1}L${r2(x1 - hs * (ux * 0.87 + uy * 0.5))},${r2(y1 - hs * (uy * 0.87 - ux * 0.5))}`}
              />
            );
          })}
        </g>
      ))}
      {links && (
        <g stroke={links.color} strokeWidth={1} opacity={0.55}>
          {links.js.map((j) => (
            <line key={j} x1={sx(Y[2 * links.i])} y1={sy(Y[2 * links.i + 1])} x2={sx(Y[2 * j])} y2={sy(Y[2 * j + 1])} />
          ))}
        </g>
      )}
      {Array.from({ length: n }, (_, i) => (
        <circle
          key={i}
          cx={sx(Y[2 * i])}
          cy={sy(Y[2 * i + 1])}
          r={selected === i ? r + 2.2 : r}
          fill={colors[i]}
          opacity={selected != null && selected !== i ? opacity * 0.9 : opacity}
          stroke={selected === i ? 'var(--ink)' : 'none'}
          strokeWidth={1.6}
          onClick={onPick ? () => onPick(i) : undefined}
          style={onPick ? { cursor: 'pointer' } : undefined}
        />
      ))}
    </svg>
  );
}

export { fitScales };
