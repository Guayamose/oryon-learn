/*
  Marco de gráfico de datos para m12-l15 (copia del de m12-l13): ejes en los bordes del lienzo (no en el origen), rejilla y marcas.
  Plot del kit dibuja los ejes por el origen, que en curvas con valores positivos queda fuera o en medio del gráfico.
*/
import { useId, type ReactNode } from 'react';
import { useWidth } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;
export type Scale = (v: number) => number;
export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

export function niceTicks(lo: number, hi: number, target = 5): number[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toPrecision(10)));
  return out;
}

/** Ancho disponible y escalas lineales de un gráfico de datos. */
export function useChart(xd: [number, number], yd: [number, number], H: number, m: Margin) {
  const [ref, w] = useWidth<HTMLDivElement>(560, 240);
  const W = Math.max(240, w);
  const sx: Scale = (v) => p2(m.l + ((v - xd[0]) / (xd[1] - xd[0])) * (W - m.l - m.r));
  const sy: Scale = (v) => p2(H - m.b - ((v - yd[0]) / (yd[1] - yd[0])) * (H - m.t - m.b));
  return { ref, W, H, sx, sy, m, xd, yd };
}

export const pathOf = (pts: [number, number][], sx: Scale, sy: Scale) =>
  pts
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p, i) => `${i ? 'L' : 'M'}${sx(p[0])},${sy(p[1])}`)
    .join('');

export function ChartFrame({
  c,
  xTicks,
  yTicks,
  xLabel,
  yLabel,
  ariaLabel,
  fmtY = fmtTick,
  children,
}: {
  c: ReturnType<typeof useChart>;
  xTicks?: number[];
  yTicks?: number[];
  xLabel?: string;
  yLabel?: string;
  ariaLabel: string;
  fmtY?: (v: number) => string;
  children?: ReactNode;
}) {
  const id = useId().replace(/:/g, '');
  const { W, H, sx, sy, m, xd, yd } = c;
  const xt = xTicks ?? niceTicks(xd[0], xd[1], W < 420 ? 4 : 6);
  const yt = yTicks ?? niceTicks(yd[0], yd[1], 4);
  const x0 = m.l;
  const x1 = W - m.r;
  const y0 = m.t;
  const y1 = H - m.b;
  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };
  return (
    <div ref={c.ref} style={{ minWidth: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={ariaLabel} style={{ display: 'block', maxWidth: '100%' }}>
        <defs>
          <clipPath id={id}>
            <rect x={x0} y={y0 - 2} width={Math.max(1, x1 - x0)} height={Math.max(1, y1 - y0 + 4)} />
          </clipPath>
        </defs>
        <g aria-hidden="true">
          {xt.map((v) => (
            <line key={`gx${v}`} x1={sx(v)} x2={sx(v)} y1={y0} y2={y1} stroke="var(--viz-grid)" strokeWidth={1} />
          ))}
          {yt.map((v) => (
            <line key={`gy${v}`} x1={x0} x2={x1} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" strokeWidth={1} />
          ))}
          <line x1={x0} x2={x1} y1={y1} y2={y1} stroke="var(--viz-axis)" strokeWidth={1.25} />
          <line x1={x0} x2={x0} y1={y0} y2={y1} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {xt.map((v) => (
            <text key={`tx${v}`} x={sx(v)} y={y1 + 14} textAnchor="middle" style={txt}>
              {fmtTick(v)}
            </text>
          ))}
          {yt.map((v) => (
            <text key={`ty${v}`} x={x0 - 6} y={p2(sy(v) + 3.8)} textAnchor="end" style={txt}>
              {fmtY(v)}
            </text>
          ))}
          {xLabel && (
            <text x={x1 - 4} y={y1 - 6} textAnchor="end" style={{ ...txt, fill: 'var(--ink-2)', fontSize: 11.5, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              {xLabel}
            </text>
          )}
          {yLabel && (
            <text x={x0 + 6} y={y0 + 11} textAnchor="start" style={{ ...txt, fill: 'var(--ink-2)', fontSize: 11.5, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              {yLabel}
            </text>
          )}
        </g>
        <g clipPath={`url(#${id})`}>{children}</g>
      </svg>
    </div>
  );
}

/**
 * Lectura con varios valores que pueden partirse en líneas (el Readout del kit no envuelve su valor).
 * Cada valor puede resaltarse con un color.
 */
export function ValueList({ label, values }: { label: ReactNode; values: { text: string; color?: string; strong?: boolean }[] }) {
  return (
    <div style={{ display: 'grid', gap: '0.2rem', fontFamily: 'var(--font-sans)', fontSize: '0.8rem', color: 'var(--ink-2)', lineHeight: 1.35, minWidth: 0 }}>
      <div>{label}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.6rem', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
        {values.map((v, i) => (
          <span key={i} style={{ color: v.color ?? 'var(--ink)', fontWeight: v.strong ? 700 : 400, whiteSpace: 'nowrap' }}>
            {v.text}
          </span>
        ))}
      </div>
    </div>
  );
}
