/*
  Gráfico con eje y logarítmico (y x lineal o logarítmico) compartido por los interactivos de m09-l05.
  No es un interactivo por sí mismo. El LineChart del kit no recorta los valores fuera del dominio, no dibuja
  series de puntos sueltos ni rectas de referencia con etiqueta directa, que aquí son la lectura principal
  (pendientes uκ², uκ, u; umbral de la tolerancia; nivel de ruido).
*/
import { useId } from 'react';
import { useWidth, r2 } from '@/widgets/kit';
import { sup } from './lib';

export interface ChartSeries {
  name: string;
  points: [number, number][];
  color: string;
  kind?: 'line' | 'dash' | 'dots' | 'linedots';
  width?: number;
}

export interface ChartRule {
  /** horizontal (valor de y) o vertical (valor de x) */
  at: number;
  dir: 'h' | 'v';
  label?: string;
  color?: string;
  dashed?: boolean;
}

export interface LogChartProps {
  x: { domain: [number, number]; label: string; log?: boolean; ticks?: number[]; format?: (v: number) => string };
  y: { domain: [number, number]; label: string; step?: number };
  series: ChartSeries[];
  rules?: ChartRule[];
  /** marca vertical con un punto por serie en ese x */
  marker?: number;
  height?: number;
  ariaLabel: string;
  legend?: boolean;
}

const L = Math.log10;
export const TXT = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11,
  fill: 'var(--viz-text)',
  paintOrder: 'stroke',
  stroke: 'var(--viz-surface)',
  strokeWidth: 3,
  strokeLinejoin: 'round',
} as const;

export default function LogChart({ x, y, series, rules = [], marker, height = 240, ariaLabel, legend = true }: LogChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>(560, 240);
  const clip = useId().replace(/:/g, '');
  const m = { top: 10, right: 14, bottom: 38, left: 50 };
  const W = width;
  const H = height;
  const xl = !!x.log;
  const fx = (v: number) => (xl ? L(v) : v);
  const [ax0, ax1] = [fx(x.domain[0]), fx(x.domain[1])];
  const [ly0, ly1] = [L(y.domain[0]), L(y.domain[1])];
  const iw = W - m.left - m.right;
  const ih = H - m.top - m.bottom;
  const px = (v: number) => r2(m.left + ((fx(v) - ax0) / (ax1 - ax0)) * iw);
  const py = (v: number) => r2(m.top + (1 - (L(Math.max(v, 1e-300)) - ly0) / (ly1 - ly0)) * ih);
  const yStep = y.step ?? Math.max(1, Math.ceil((ly1 - ly0) / Math.max(3, Math.floor(ih / 28))));
  const yt: number[] = [];
  for (let k = Math.ceil(ly0); k <= ly1 + 1e-9; k++) if (k % yStep === 0) yt.push(k);
  let xt: number[];
  if (x.ticks) xt = x.ticks;
  else if (xl) {
    const span = ax1 - ax0;
    const st = Math.max(1, Math.ceil(span / Math.max(2, Math.floor(iw / 56))));
    xt = [];
    for (let k = Math.ceil(ax0); k <= ax1 + 1e-9; k++) if (k % st === 0) xt.push(10 ** k);
  } else {
    const span = ax1 - ax0;
    const raw = span / Math.max(2, Math.floor(iw / 60));
    const p = 10 ** Math.floor(L(raw));
    const st = [1, 2, 5, 10].map((f) => f * p).find((s) => s >= raw) ?? raw;
    xt = [];
    for (let v = Math.ceil(x.domain[0] / st) * st; v <= x.domain[1] + 1e-9; v += st) xt.push(Number(v.toPrecision(6)));
  }
  const xfmt = x.format ?? ((v: number) => (xl ? `10${sup(Math.round(L(v)))}` : String(v)));
  const inY = (v: number) => Number.isFinite(v) && v > 0;
  const path = (pts: [number, number][]) => {
    let d = '';
    let pen = false;
    for (const [a, b] of pts) {
      if (!inY(b)) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${px(a)},${py(b)}`;
      pen = true;
    }
    return d;
  };
  const nearestY = (s: ChartSeries, v: number) => {
    let best: [number, number] | null = null;
    for (const p of s.points) if (!best || Math.abs(fx(p[0]) - fx(v)) < Math.abs(fx(best[0]) - fx(v))) best = p;
    return best;
  };
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      {legend && series.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.9rem', margin: '0 0 0.3rem 0.25rem', font: '0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          {series.filter((s) => s.name.trim() !== '').map((s) => (
            <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <svg width="20" height="10" aria-hidden>
                {s.kind === 'dots' ? (
                  <circle cx="10" cy="5" r="3.5" fill={s.color} />
                ) : (
                  <line x1="1" x2="19" y1="5" y2="5" stroke={s.color} strokeWidth={2} strokeDasharray={s.kind === 'dash' ? '4 3' : undefined} />
                )}
              </svg>
              {s.name}
            </span>
          ))}
        </div>
      )}
      <svg width={W} height={H} role="img" aria-label={ariaLabel} style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          <clipPath id={clip}>
            <rect x={m.left} y={m.top - 2} width={iw} height={ih + 4} />
          </clipPath>
        </defs>
        {yt.map((k) => (
          <g key={`y${k}`}>
            <line x1={m.left} x2={m.left + iw} y1={py(10 ** k)} y2={py(10 ** k)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={m.left - 6} y={py(10 ** k) + 4} textAnchor="end" style={{ ...TXT, stroke: 'none' }}>
              {k === 0 ? '1' : `10${sup(k)}`}
            </text>
          </g>
        ))}
        {xt.map((v) => (
          <g key={`x${v}`}>
            <line x1={px(v)} x2={px(v)} y1={m.top} y2={m.top + ih} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={px(v)} y={m.top + ih + 15} textAnchor={px(v) > m.left + iw - 10 ? 'end' : 'middle'} style={{ ...TXT, stroke: 'none' }}>
              {xfmt(v)}
            </text>
          </g>
        ))}
        <line x1={m.left} x2={m.left + iw} y1={m.top + ih} y2={m.top + ih} stroke="var(--viz-axis)" strokeWidth={1} />
        <line x1={m.left} x2={m.left} y1={m.top} y2={m.top + ih} stroke="var(--viz-axis)" strokeWidth={1} />
        <text x={m.left + iw / 2} y={H - 4} textAnchor="middle" style={{ ...TXT, stroke: 'none', fill: 'var(--ink-2)' }}>
          {x.label}
        </text>
        <text x={12} y={m.top + ih / 2} textAnchor="middle" transform={`rotate(-90 12 ${r2(m.top + ih / 2)})`} style={{ ...TXT, stroke: 'none', fill: 'var(--ink-2)' }}>
          {y.label}
        </text>
        <g clipPath={`url(#${clip})`}>
          {rules.map((r, i) =>
            r.dir === 'h' ? (
              inY(r.at) && <line key={`r${i}`} x1={m.left} x2={m.left + iw} y1={py(r.at)} y2={py(r.at)} stroke={r.color ?? 'var(--ink-3)'} strokeWidth={1.5} strokeDasharray={r.dashed === false ? undefined : '5 4'} />
            ) : (
              <line key={`r${i}`} x1={px(r.at)} x2={px(r.at)} y1={m.top} y2={m.top + ih} stroke={r.color ?? 'var(--ink-3)'} strokeWidth={1.5} strokeDasharray={r.dashed === false ? undefined : '5 4'} />
            ),
          )}
          {series.map((s) =>
            s.kind === 'dots' ? null : (
              <path key={s.name} d={path(s.points)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.kind === 'dash' ? '5 4' : undefined} />
            ),
          )}
          {series.map((s) =>
            s.kind === 'dots' || s.kind === 'linedots'
              ? s.points.filter((p) => inY(p[1])).map((p, i) => <circle key={`${s.name}-${i}`} cx={px(p[0])} cy={py(p[1])} r={s.kind === 'dots' ? 4 : 3} fill={s.color} stroke="var(--viz-surface)" strokeWidth={1.25} />)
              : null,
          )}
          {marker !== undefined && (
            <g>
              <line x1={px(marker)} x2={px(marker)} y1={m.top} y2={m.top + ih} stroke="var(--ink-2)" strokeWidth={1} />
              {series
                .filter((s) => s.kind !== 'dots' && s.kind !== 'dash')
                .map((s) => {
                  const p = nearestY(s, marker);
                  return p && inY(p[1]) ? <circle key={`mk-${s.name}`} cx={px(p[0])} cy={py(p[1])} r={4.5} fill={s.color} stroke="var(--viz-surface)" strokeWidth={2} /> : null;
                })}
            </g>
          )}
        </g>
        {rules.map((r, i) => {
          if (!r.label) return null;
          if (r.dir === 'h') {
            if (!inY(r.at) || r.at < y.domain[0] || r.at > y.domain[1]) return null;
            return (
              <text key={`rl${i}`} x={m.left + iw - 4} y={py(r.at) - 5} textAnchor="end" style={{ ...TXT, fill: 'var(--ink-2)' }}>
                {r.label}
              </text>
            );
          }
          const xx = px(r.at);
          const right = xx < m.left + iw * 0.7;
          return (
            <text key={`rl${i}`} x={right ? xx + 5 : xx - 5} y={m.top + 12} textAnchor={right ? 'start' : 'end'} style={{ ...TXT, fill: 'var(--ink-2)' }}>
              {r.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
