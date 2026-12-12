/* Piezas compartidas de los interactivos de m02-l21: gráfico log-log en SVG con rejilla por décadas. */
import { useRef, type ReactNode } from 'react';
import { r2, sup, useElementWidth } from './lib';

export interface LLSeries {
  name: string;
  points: [number, number][];
  color: string;
  dashed?: boolean;
  dashPattern?: string;
  width?: number;
  opacity?: number;
}

export interface LLDot {
  at: [number, number];
  color: string;
  hollow?: boolean;
  r?: number;
}

export interface LLNote {
  at: [number, number];
  text: string;
  anchor?: 'start' | 'middle' | 'end';
  dx?: number;
  dy?: number;
  muted?: boolean;
}

export interface LogLogChartProps {
  /** exponentes decimales del dominio en x: [lo, hi] */
  xDec: [number, number];
  yDec: [number, number];
  series: LLSeries[];
  dots?: LLDot[];
  notes?: LLNote[];
  /** recta vertical (por ejemplo, el h elegido) */
  vline?: { x: number; color?: string };
  /** bandas sombreadas en x */
  bands?: { x0: number; x1: number; fill: string; opacity?: number }[];
  onPickX?: (x: number) => void;
  xLabel: string;
  yLabel: string;
  height?: number;
  xStep?: number;
  yStep?: number;
  ariaLabel?: string;
  children?: ReactNode;
}

const L10 = Math.log10;

/** Gráfico log-log con rejilla por décadas; las series cortan el trazo en valores no positivos o no finitos. */
export function LogLogChart({ xDec, yDec, series, dots = [], notes = [], vline, bands = [], onPickX, xLabel, yLabel, height = 260, xStep, yStep, ariaLabel }: LogLogChartProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>(560);
  const svgRef = useRef<SVGSVGElement>(null);
  const m = { l: 44, r: 12, t: 10, b: 38 };
  const W = Math.max(120, width - m.l - m.r);
  const H = Math.max(80, height - m.t - m.b);
  const sx = (x: number) => r2(m.l + ((L10(x) - xDec[0]) / (xDec[1] - xDec[0])) * W);
  const sy = (y: number) => r2(m.t + (1 - (L10(y) - yDec[0]) / (yDec[1] - yDec[0])) * H);
  const xs = xStep ?? (xDec[1] - xDec[0] > 9 || W < 300 ? 2 : 1);
  const ys = yStep ?? (yDec[1] - yDec[0] > 9 ? 2 : 1);
  const xt: number[] = [];
  for (let k = Math.ceil(xDec[0]); k <= xDec[1]; k++) xt.push(k);
  const yt: number[] = [];
  for (let k = Math.ceil(yDec[0]); k <= yDec[1]; k++) yt.push(k);
  const clipId = `ll-clip-${xDec.join('_')}-${yDec.join('_')}`.replace(/[.-]/g, 'm');

  const path = (pts: [number, number][]) => {
    let d = '';
    let pen = false;
    for (const [x, y] of pts) {
      if (!(x > 0) || !(y > 0) || !Number.isFinite(y)) {
        pen = false;
        continue;
      }
      const ly = Math.max(yDec[0] - 1, Math.min(yDec[1] + 1, L10(y)));
      const py = r2(m.t + (1 - (ly - yDec[0]) / (yDec[1] - yDec[0])) * H);
      d += `${pen ? 'L' : 'M'}${sx(x)},${py}`;
      pen = true;
    }
    return d;
  };

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onPickX || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const t = Math.min(1, Math.max(0, (px - m.l) / W));
    onPickX(10 ** (xDec[0] + t * (xDec[1] - xDec[0])));
  };

  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        style={{ display: 'block', touchAction: onPickX ? 'none' : undefined, cursor: onPickX ? 'ew-resize' : undefined, fontFamily: 'var(--font-sans)' }}
        onPointerDown={(e) => {
          if (!onPickX) return;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => {
          if (onPickX && e.buttons) pick(e);
        }}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={m.l} y={m.t} width={W} height={H} />
          </clipPath>
        </defs>
        {bands.map((b, i) => (
          <rect key={i} x={sx(Math.max(b.x0, 10 ** xDec[0]))} y={m.t} width={Math.max(0, sx(Math.min(b.x1, 10 ** xDec[1])) - sx(Math.max(b.x0, 10 ** xDec[0])))} height={H} fill={b.fill} opacity={b.opacity ?? 0.08} />
        ))}
        {xt.map((k) => (
          <line key={`gx${k}`} x1={sx(10 ** k)} x2={sx(10 ** k)} y1={m.t} y2={m.t + H} stroke="var(--viz-grid)" strokeWidth={1} />
        ))}
        {yt.map((k) => (
          <line key={`gy${k}`} y1={sy(10 ** k)} y2={sy(10 ** k)} x1={m.l} x2={m.l + W} stroke="var(--viz-grid)" strokeWidth={1} />
        ))}
        <line x1={m.l} x2={m.l + W} y1={m.t + H} y2={m.t + H} stroke="var(--viz-axis)" />
        <line x1={m.l} x2={m.l} y1={m.t} y2={m.t + H} stroke="var(--viz-axis)" />
        {xt
          .filter((k) => (k - Math.ceil(xDec[0])) % xs === 0)
          .map((k) => (
            <text key={`tx${k}`} x={sx(10 ** k)} y={m.t + H + 15} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
              10{sup(k)}
            </text>
          ))}
        {yt
          .filter((k) => (k - Math.ceil(yDec[0])) % ys === 0)
          .map((k) => (
            <text key={`ty${k}`} x={m.l - 6} y={sy(10 ** k) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)">
              10{sup(k)}
            </text>
          ))}
        <text x={m.l + W / 2} y={height - 4} textAnchor="middle" fontSize={12} fill="var(--ink-2)">
          {xLabel}
        </text>
        <text x={12} y={m.t + H / 2} textAnchor="middle" fontSize={12} fill="var(--ink-2)" transform={`rotate(-90 12 ${r2(m.t + H / 2)})`}>
          {yLabel}
        </text>
        <g clipPath={`url(#${clipId})`}>
          {series.map((s) => (
            <path key={s.name} d={path(s.points)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dashPattern ?? (s.dashed ? '5 4' : undefined)} opacity={s.opacity ?? 1} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {vline && <line x1={sx(vline.x)} x2={sx(vline.x)} y1={m.t} y2={m.t + H} stroke={vline.color ?? 'var(--ink-2)'} strokeWidth={1.5} strokeDasharray="3 3" />}
          {dots.map((d, i) =>
            d.at[1] > 0 && Number.isFinite(d.at[1]) ? (
              <circle key={i} cx={sx(d.at[0])} cy={sy(Math.max(10 ** yDec[0], Math.min(10 ** yDec[1], d.at[1])))} r={d.r ?? 4.5} fill={d.hollow ? 'var(--viz-surface)' : d.color} stroke={d.hollow ? d.color : 'var(--viz-surface)'} strokeWidth={2} />
            ) : null,
          )}
        </g>
        {notes.map((n, i) => (
          <text key={i} x={sx(n.at[0]) + (n.dx ?? 0)} y={sy(n.at[1]) + (n.dy ?? 0)} textAnchor={n.anchor ?? 'start'} fontSize={11.5} fill={n.muted ? 'var(--ink-3)' : 'var(--ink-2)'} style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            {n.text}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** Rótulo pequeño encima de un lienzo. */
export function PanelTitle({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: '0.78rem', fontWeight: 600, letterSpacing: '0.02em', color: 'var(--ink-2)', margin: '0 0 4px 2px' }}>{children}</div>;
}
