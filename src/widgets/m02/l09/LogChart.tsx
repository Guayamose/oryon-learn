import { useId, type ReactNode } from 'react';
import { useElementWidth } from './lib';

/*
  Gráfico log-log compartido por los interactivos de m02-l09 (no es un interactivo por sí mismo).
  El LineChart del kit no admite rectas de referencia con etiqueta directa ni marcas con exponentes en
  superíndice, que aquí son la lectura principal: la pendiente de cada curva frente a uκ², uκ y u.
*/

export interface LogSeries {
  name: string;
  color: string;
  points: [number, number][];
  dashed?: boolean;
  dots?: boolean;
}

export interface LogGuide {
  /** texto plano (con caracteres Unicode), se dibuja junto al extremo visible indicado (por defecto, el derecho) */
  label: string;
  points: [number, number][];
  anchor?: 'start' | 'end';
}

export interface LogChartProps {
  x: { domain: [number, number]; label: string; step?: number };
  y: { domain: [number, number]; label: string; step?: number };
  series: LogSeries[];
  guides?: LogGuide[];
  /** marca vertical en este valor de x, con un punto por serie */
  marker?: { x: number; values: { color: string; y: number }[] };
  /** banda horizontal sombreada (por ejemplo, «ortogonalidad perdida») */
  band?: { from: number; to: number; label: string };
  height?: number;
  ariaLabel: string;
  children?: ReactNode;
}

const L = Math.log10;
const TXT = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' } as const;

export default function LogChart({ x, y, series, guides = [], marker, band, height = 260, ariaLabel }: LogChartProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>(560);
  const clip = useId().replace(/:/g, '');
  const m = { top: 10, right: guides.length ? 34 : 12, bottom: 38, left: 50 };
  const W = Math.max(240, width);
  const H = height;
  const [lx0, lx1] = [L(x.domain[0]), L(x.domain[1])];
  const [ly0, ly1] = [L(y.domain[0]), L(y.domain[1])];
  const iw = W - m.left - m.right;
  const ih = H - m.top - m.bottom;
  const px = (v: number) => m.left + ((L(v) - lx0) / (lx1 - lx0)) * iw;
  const py = (v: number) => m.top + (1 - (L(Math.max(v, 1e-300)) - ly0) / (ly1 - ly0)) * ih;
  const clampY = (v: number) => Math.min(Math.max(v, y.domain[0]), y.domain[1]);
  const xStep = x.step ?? (iw < 360 ? 4 : 2);
  const yStep = y.step ?? 4;
  const xt: number[] = [];
  for (let k = Math.ceil(lx0); k <= lx1 + 1e-9; k++) if ((k - Math.ceil(lx0)) % xStep === 0) xt.push(k);
  const yt: number[] = [];
  for (let k = Math.ceil(ly0); k <= ly1 + 1e-9; k++) if (k % yStep === 0) yt.push(k);
  const path = (pts: [number, number][], clampToDomain = true) => {
    let d = '';
    let pen = false;
    for (const [a, b] of pts) {
      if (!Number.isFinite(b) || !(b > 0)) {
        pen = false;
        continue;
      }
      const yy = clampToDomain ? clampY(b) : b;
      d += `${pen ? 'L' : 'M'}${px(a).toFixed(1)},${py(yy).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const pow = (k: number) => (
    <>
      10
      <tspan dy="-0.5em" fontSize="0.78em">
        {String(k).replace('-', '−')}
      </tspan>
    </>
  );
  return (
    <div ref={ref} style={{ width: '100%' }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }}>
        <defs>
          <clipPath id={clip}>
            <rect x={m.left} y={m.top - 4} width={iw + 4} height={ih + 8} />
          </clipPath>
        </defs>
        {band && (
          <g>
            <rect x={m.left} width={iw} y={py(Math.min(band.to, y.domain[1]))} height={Math.max(0, py(Math.max(band.from, y.domain[0])) - py(Math.min(band.to, y.domain[1])))} fill="var(--ink-muted)" opacity={0.14} />
            <text x={m.left + 6} y={py(Math.min(band.to, y.domain[1])) + 13} style={{ ...TXT, fill: 'var(--ink-3)' }}>
              {band.label}
            </text>
          </g>
        )}
        <g aria-hidden="true">
          {yt.map((k) => (
            <g key={`y${k}`}>
              <line x1={m.left} x2={m.left + iw} y1={py(10 ** k)} y2={py(10 ** k)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.left - 7} y={py(10 ** k) + 4} textAnchor="end" style={TXT}>
                {pow(k)}
              </text>
            </g>
          ))}
          {xt.map((k) => (
            <g key={`x${k}`}>
              <line x1={px(10 ** k)} x2={px(10 ** k)} y1={m.top} y2={m.top + ih} stroke="var(--viz-grid)" strokeWidth={1} opacity={0.6} />
              <text x={px(10 ** k)} y={m.top + ih + 16} textAnchor="middle" style={TXT}>
                {pow(k)}
              </text>
            </g>
          ))}
          <line x1={m.left} x2={m.left + iw} y1={m.top + ih} y2={m.top + ih} stroke="var(--viz-axis)" strokeWidth={1.25} />
          <text x={m.left + iw / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fontSize: 12, fontWeight: 560, fill: 'var(--ink-2)' }}>
            {x.label}
          </text>
          <text x={12} y={m.top + ih / 2} textAnchor="middle" transform={`rotate(-90 12 ${m.top + ih / 2})`} style={{ ...TXT, fontSize: 12, fontWeight: 560, fill: 'var(--ink-2)' }}>
            {y.label}
          </text>
        </g>
        <g clipPath={`url(#${clip})`}>
          {guides.map((g) => (
            <path key={g.label} d={path(g.points, false)} fill="none" stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
          ))}
          {series.map((s) => (
            <path key={s.name} d={path(s.points)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '6 4' : undefined} />
          ))}
          {series.map((s) =>
            s.dots
              ? s.points.map(([a, b], i) =>
                  Number.isFinite(b) && b > 0 ? <circle key={`${s.name}${i}`} cx={px(a)} cy={py(clampY(b))} r={2.6} fill={s.color} stroke="var(--viz-surface)" strokeWidth={1.2} /> : null,
                )
              : null,
          )}
        </g>
        {guides.map((g) => {
          // etiqueta en el último punto visible de la guía
          const vis = g.points.filter(([a, b]) => a >= x.domain[0] && a <= x.domain[1] && b >= y.domain[0] && b <= y.domain[1]);
          const last = g.anchor === 'start' ? vis[0] : vis[vis.length - 1];
          if (!last) return null;
          if (g.anchor === 'start')
            return (
              <text key={`l${g.label}`} x={px(last[0]) + 6} y={py(last[1]) - 7} textAnchor="start" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)', fontStyle: 'italic' }}>
                {g.label}
              </text>
            );
          const atTop = py(last[1]) < m.top + 8;
          return (
            <text key={`l${g.label}`} x={px(last[0]) + (atTop ? -4 : 5)} y={py(last[1]) + (atTop ? 12 : 4)} textAnchor={atTop ? 'end' : 'start'} style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)', fontStyle: 'italic' }}>
              {g.label}
            </text>
          );
        })}
        {marker && marker.x >= x.domain[0] && marker.x <= x.domain[1] && (
          <g>
            <line x1={px(marker.x)} x2={px(marker.x)} y1={m.top} y2={m.top + ih} stroke="var(--ink-2)" strokeWidth={1.25} />
            {marker.values.map((v, i) =>
              Number.isFinite(v.y) && v.y > 0 ? <circle key={i} cx={px(marker.x)} cy={py(clampY(v.y))} r={5} fill={v.color} stroke="var(--viz-surface)" strokeWidth={2} /> : null,
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
