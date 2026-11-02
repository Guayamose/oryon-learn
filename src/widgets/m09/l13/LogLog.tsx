/*
  Gráfico log-log compartido por los interactivos de m09-l13 (no es un interactivo por sí mismo).
  El LineChart del kit no recorta los valores fuera del dominio, no admite rectas de referencia con etiqueta
  ni permite elegir un valor de x pulsando o arrastrando sobre el gráfico, que aquí es la interacción principal.
*/
import { useId, useRef, type PointerEvent as RPointerEvent } from 'react';
import { useWidth, r2 } from '@/widgets/kit';

export interface LLSeries {
  name: string;
  points: [number, number][];
  color: string;
  kind?: 'line' | 'dash' | 'dots';
  width?: number;
  opacity?: number;
}
export interface LLRule {
  at: number;
  dir: 'h' | 'v';
  label?: string;
  color?: string;
  dashed?: boolean;
}
export interface LLMark {
  at: [number, number];
  color: string;
  hollow?: boolean;
  label?: string;
}

export const sup = (k: number) =>
  String(k)
    .split('')
    .map((ch) => ({ '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' })[ch] ?? ch)
    .join('');
/** notación científica legible: 2.4·10⁻⁹ (0 exacto se escribe «0») */
export function sci(v: number, digits = 1): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'NaN' : '∞';
  if (v === 0) return '0';
  const s = v < 0 ? '−' : '';
  const a = Math.abs(v);
  let e = Math.floor(Math.log10(a));
  let mant = a / 10 ** e;
  if (Number(mant.toFixed(digits)) >= 10) {
    e += 1;
    mant /= 10;
  }
  if (e >= -2 && e <= 3) {
    let t = a.toPrecision(digits + 1);
    if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, '');
    return s + t;
  }
  return `${s}${mant.toFixed(digits)}·10${sup(e)}`;
}
const L = Math.log10;
const TXT = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' } as const;

export default function LogLog({
  x,
  y,
  series,
  rules = [],
  marks = [],
  marker,
  onPick,
  height = 280,
  ariaLabel,
  xStep = 1,
  yStep,
}: {
  x: { domain: [number, number]; label: string };
  y: { domain: [number, number]; label: string };
  series: LLSeries[];
  rules?: LLRule[];
  marks?: LLMark[];
  marker?: number;
  onPick?: (xv: number) => void;
  height?: number;
  ariaLabel: string;
  xStep?: number;
  yStep?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(560, 240);
  const clip = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const narrow = width < 420;
  // margen izquierdo: etiquetas como 10⁻¹² (unos 28 px) más el título rotado del eje (unos 14 px)
  const m = { top: 10, right: 12, bottom: 36, left: 50 };
  const W = width;
  const H = height;
  const iw = W - m.left - m.right;
  const ih = H - m.top - m.bottom;
  const [lx0, lx1] = [L(x.domain[0]), L(x.domain[1])];
  const [ly0, ly1] = [L(y.domain[0]), L(y.domain[1])];
  const px = (v: number) => r2(m.left + ((L(v) - lx0) / (lx1 - lx0)) * iw);
  const py = (v: number) => r2(m.top + (1 - (L(Math.max(v, 1e-300)) - ly0) / (ly1 - ly0)) * ih);
  const ys = yStep ?? Math.max(1, Math.ceil((ly1 - ly0) / Math.max(3, Math.floor(ih / 26))));
  const xs = Math.max(xStep, Math.ceil((lx1 - lx0) / Math.max(2, Math.floor(iw / 46))));
  const yt: number[] = [];
  for (let k = Math.ceil(ly0); k <= ly1 + 1e-9; k++) if (k % ys === 0) yt.push(k);
  const xt: number[] = [];
  for (let k = Math.ceil(lx0); k <= lx1 + 1e-9; k++) if (k % xs === 0) xt.push(k);
  const ok = (v: number) => Number.isFinite(v) && v > 0;
  const path = (pts: [number, number][]) => {
    let d = '';
    let pen = false;
    for (const [a, b] of pts) {
      if (!ok(b)) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${px(a)},${py(b)}`;
      pen = true;
    }
    return d;
  };
  const pick = (e: RPointerEvent) => {
    if (!onPick || !svgRef.current) return;
    const rc = svgRef.current.getBoundingClientRect();
    const sx = ((e.clientX - rc.left) * W) / rc.width;
    const t = Math.min(1, Math.max(0, (sx - m.left) / iw));
    onPick(10 ** (lx0 + t * (lx1 - lx0)));
  };
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg
        ref={svgRef}
        width={W}
        height={H}
        role="img"
        aria-label={ariaLabel}
        style={{ display: 'block', overflow: 'visible', touchAction: onPick ? 'pan-y' : undefined, cursor: onPick ? 'ew-resize' : undefined }}
        onPointerDown={(e) => {
          if (!onPick) return;
          dragging.current = true;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => dragging.current && pick(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <defs>
          <clipPath id={clip}>
            <rect x={m.left} y={m.top - 2} width={iw} height={ih + 4} />
          </clipPath>
        </defs>
        <rect x={m.left} y={m.top} width={iw} height={ih} fill="transparent" />
        {yt.map((k) => (
          <g key={`y${k}`}>
            <line x1={m.left} x2={m.left + iw} y1={py(10 ** k)} y2={py(10 ** k)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={m.left - 5} y={py(10 ** k) + 4} textAnchor="end" style={TXT}>
              {k === 0 ? '1' : `10${sup(k)}`}
            </text>
          </g>
        ))}
        {xt.map((k) => (
          <g key={`x${k}`}>
            <line x1={px(10 ** k)} x2={px(10 ** k)} y1={m.top} y2={m.top + ih} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={px(10 ** k)} y={m.top + ih + 14} textAnchor={k === xt[xt.length - 1] && px(10 ** k) > m.left + iw - 12 ? 'end' : 'middle'} style={TXT}>
              {k === 0 ? '1' : `10${sup(k)}`}
            </text>
          </g>
        ))}
        <line x1={m.left} x2={m.left + iw} y1={m.top + ih} y2={m.top + ih} stroke="var(--viz-axis)" strokeWidth={1} />
        <line x1={m.left} x2={m.left} y1={m.top} y2={m.top + ih} stroke="var(--viz-axis)" strokeWidth={1} />
        <text x={m.left + iw / 2} y={H - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
          {x.label}
        </text>
        <text x={11} y={m.top + ih / 2} textAnchor="middle" transform={`rotate(-90 11 ${r2(m.top + ih / 2)})`} style={{ ...TXT, fill: 'var(--ink-2)' }}>
          {y.label}
        </text>
        <g clipPath={`url(#${clip})`}>
          {rules.map((r, i) =>
            r.dir === 'h' ? (
              ok(r.at) && <line key={`r${i}`} x1={m.left} x2={m.left + iw} y1={py(r.at)} y2={py(r.at)} stroke={r.color ?? 'var(--ink-3)'} strokeWidth={1.25} strokeDasharray={r.dashed === false ? undefined : '5 4'} />
            ) : (
              <line key={`r${i}`} x1={px(r.at)} x2={px(r.at)} y1={m.top} y2={m.top + ih} stroke={r.color ?? 'var(--ink-3)'} strokeWidth={1.25} strokeDasharray={r.dashed === false ? undefined : '5 4'} />
            ),
          )}
          {series.map((s) =>
            s.kind === 'dots' ? (
              <g key={s.name}>
                {s.points.filter((p) => ok(p[1])).map((p, i) => (
                  <circle key={i} cx={px(p[0])} cy={py(p[1])} r={3} fill={s.color} opacity={s.opacity ?? 1} />
                ))}
              </g>
            ) : (
              <path
                key={s.name}
                d={path(s.points)}
                fill="none"
                stroke={s.color}
                strokeWidth={s.width ?? 2}
                strokeOpacity={s.opacity ?? 1}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={s.kind === 'dash' ? '5 4' : undefined}
              />
            ),
          )}
          {marker !== undefined && <line x1={px(marker)} x2={px(marker)} y1={m.top} y2={m.top + ih} stroke="var(--ink-2)" strokeWidth={1.25} />}
          {marks.filter((k) => ok(k.at[1])).map((k, i) => (
            <circle key={`m${i}`} cx={px(k.at[0])} cy={py(k.at[1])} r={k.hollow ? 5 : 4.5} fill={k.hollow ? 'var(--viz-surface)' : k.color} stroke={k.hollow ? k.color : 'var(--viz-surface)'} strokeWidth={2} />
          ))}
        </g>
        {rules.map((r, i) => {
          if (!r.label) return null;
          if (r.dir === 'h') {
            if (!ok(r.at) || r.at < y.domain[0] || r.at > y.domain[1]) return null;
            return (
              <text key={`rl${i}`} x={m.left + iw - 4} y={py(r.at) - 5} textAnchor="end" style={{ ...TXT, fill: 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                {r.label}
              </text>
            );
          }
          const xx = px(r.at);
          const right = xx < m.left + iw * 0.6;
          return (
            <text key={`rl${i}`} x={right ? xx + 5 : xx - 5} y={m.top + 12} textAnchor={right ? 'start' : 'end'} style={{ ...TXT, fill: 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              {r.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

/** leyenda en línea con muestras de trazo */
export function LLLegend({ items }: { items: { label: string; color: string; kind?: 'line' | 'dash' | 'dot' }[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.9rem', margin: '0 0 0.3rem 0.25rem', font: '0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
      {items.map((s) => (
        <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <svg width="20" height="10" aria-hidden>
            {s.kind === 'dot' ? <circle cx="10" cy="5" r="3.5" fill={s.color} /> : <line x1="1" x2="19" y1="5" y2="5" stroke={s.color} strokeWidth={2} strokeDasharray={s.kind === 'dash' ? '4 3' : undefined} />}
          </svg>
          {s.label}
        </span>
      ))}
    </div>
  );
}
