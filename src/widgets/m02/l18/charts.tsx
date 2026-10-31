// Marco de gráfico SVG para los interactivos de m02-l18: ejes lineales o logarítmicos, marcas en potencias de 10,
// rejilla recesiva y arrastre opcional sobre el eje x. Usa las clases del kit para que el aspecto sea el de Oryon Learn.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import kit from '@/widgets/kit/kit.module.css';
import { pow10Label, r2 } from './lib';

export interface Axis {
  domain: [number, number];
  log?: boolean;
  label?: string;
  ticks?: number[];
  format?: (v: number) => string;
}

export type Scale = (v: number) => number;

export interface ChartCtx {
  sx: Scale;
  sy: Scale;
  x0: number;
  x1: number;
  y0: number; // abajo
  y1: number; // arriba
  width: number;
  height: number;
  /** Convierte una coordenada x de píxel a valor de datos. */
  invX: (px: number) => number;
}

const fmtDefault = (v: number) => {
  const s = Math.abs(v) >= 1000 || (Math.abs(v) < 0.01 && v !== 0) ? v.toExponential(0) : String(Number(v.toPrecision(3)));
  return s.replace('-', '−');
};

/** Potencias de 10 dentro del dominio, espaciadas para que no haya más de `max` marcas. */
export function logTicks([a, b]: [number, number], max = 6): number[] {
  const lo = Math.ceil(Math.log10(a) - 1e-9);
  const hi = Math.floor(Math.log10(b) + 1e-9);
  const span = hi - lo;
  const step = Math.max(1, Math.ceil(span / Math.max(1, max - 1)));
  const out: number[] = [];
  // alinea con 10⁰ para que el 1 aparezca si está dentro
  const start = lo + ((((-lo) % step) + step) % step);
  for (let k = start; k <= hi; k += step) out.push(10 ** k);
  return out;
}

export const logFormat = (v: number) => pow10Label(Math.round(Math.log10(v)));

function makeScale(ax: Axis, r0: number, r1: number): Scale {
  const [d0, d1] = ax.domain;
  if (ax.log) {
    const l0 = Math.log10(d0);
    const l1 = Math.log10(d1);
    return (v: number) => r0 + ((Math.log10(Math.max(v, 1e-300)) - l0) / (l1 - l0)) * (r1 - r0);
  }
  return (v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

function makeInv(ax: Axis, r0: number, r1: number) {
  const [d0, d1] = ax.domain;
  return (px: number) => {
    const u = (px - r0) / (r1 - r0);
    if (ax.log) return 10 ** (Math.log10(d0) + u * (Math.log10(d1) - Math.log10(d0)));
    return d0 + u * (d1 - d0);
  };
}

export function useElementWidth<T extends HTMLElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export interface ChartProps {
  x: Axis;
  y: Axis;
  height: number;
  margin?: { top: number; right: number; bottom: number; left: number };
  children: (c: ChartCtx) => ReactNode;
  /** Arrastre o clic sobre el área del gráfico: recibe el valor de x bajo el puntero. */
  onDragX?: (x: number) => void;
  ariaLabel?: string;
  title?: ReactNode;
}

export function Chart({ x, y, height, margin, children, onDragX, ariaLabel, title }: ChartProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>(560);
  const m = margin ?? { top: 10, right: 14, bottom: x.label ? 38 : 24, left: 50 };
  const x0 = m.left;
  const x1 = Math.max(m.left + 40, width - m.right);
  const y0 = height - m.bottom;
  const y1 = m.top;
  const sxRaw = makeScale(x, x0, x1);
  const syRaw = makeScale(y, y0, y1);
  const sx = (v: number) => r2(sxRaw(v));
  const sy = (v: number) => r2(syRaw(v));
  const invX = makeInv(x, x0, x1);
  const xt = x.ticks ?? (x.log ? logTicks(x.domain, Math.max(3, Math.floor(width / 80))) : []);
  const yt = y.ticks ?? (y.log ? logTicks(y.domain, Math.max(3, Math.floor(height / 42))) : []);
  const xf = x.format ?? (x.log ? logFormat : fmtDefault);
  const yf = y.format ?? (y.log ? logFormat : fmtDefault);
  const dragging = useRef(false);
  // Las marcas de datos salen de cálculos en coma flotante (SVD, ruido) que pueden diferir en el último dígito entre
  // el servidor y el navegador: se dibujan solo en el cliente para que la hidratación no encuentre diferencias.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const handle = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onDragX) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) * width) / r.width;
    const xv = invX(Math.min(x1, Math.max(x0, px)));
    onDragX(xv);
  };
  return (
    <div ref={ref} style={{ minWidth: 0, width: '100%' }}>
      {title}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible', touchAction: onDragX ? 'pan-y' : undefined, cursor: onDragX ? 'ew-resize' : undefined }}
        onPointerDown={(e) => {
          if (!onDragX) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          handle(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) handle(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      >
        <g aria-hidden="true">
          {yt.map((t) => (
            <g key={`y${t}`}>
              <line className={kit.gridMajor} x1={x0} x2={x1} y1={sy(t)} y2={sy(t)} />
              <text className={kit.tick} x={x0 - 7} y={sy(t) + 4} textAnchor="end">
                {yf(t)}
              </text>
            </g>
          ))}
          {xt.map((t) => (
            <g key={`x${t}`}>
              <line className={kit.gridMinor} x1={sx(t)} x2={sx(t)} y1={y0} y2={y1} />
              <text className={kit.tick} x={sx(t)} y={y0 + 15} textAnchor="middle">
                {xf(t)}
              </text>
            </g>
          ))}
          <line className={kit.axis} x1={x0} x2={x1} y1={y0} y2={y0} />
          {x.label && (
            <text className={kit.axisLabel} x={(x0 + x1) / 2} y={height - 5} textAnchor="middle">
              {x.label}
            </text>
          )}
          {y.label && (
            <text className={kit.axisLabel} x={12} y={(y0 + y1) / 2} textAnchor="middle" transform={`rotate(-90 12 ${r2((y0 + y1) / 2)})`}>
              {y.label}
            </text>
          )}
        </g>
        {mounted && children({ sx, sy, x0, x1, y0, y1, width, height, invX })}
      </svg>
    </div>
  );
}

/** Polilínea con recorte vertical al área del gráfico (los NaN cortan el trazo). */
export function pathFrom(points: [number, number][], c: ChartCtx, clip = true): string {
  let d = '';
  let pen = false;
  const lo = c.y1 - 2;
  const hi = c.y0 + 2;
  for (const [xv, yv] of points) {
    if (!Number.isFinite(xv) || !Number.isFinite(yv)) {
      pen = false;
      continue;
    }
    let py = c.sy(yv);
    if (clip) py = Math.min(hi, Math.max(lo, py));
    const px = c.sx(xv);
    d += `${pen ? 'L' : 'M'}${px},${r2(py)}`;
    pen = true;
  }
  return d;
}

/** Punto de serie con anillo del color de la superficie (método dataviz). */
export function Dot({ cx, cy, color, r = 3.5, hollow = false }: { cx: number; cy: number; color: string; r?: number; hollow?: boolean }) {
  return <circle cx={cx} cy={cy} r={r} fill={hollow ? 'var(--viz-surface)' : color} stroke={hollow ? color : 'var(--viz-surface)'} strokeWidth={hollow ? 1.6 : 1.5} />;
}

/** Título pequeño encima de un gráfico. */
export function ChartTitle({ children }: { children: ReactNode }) {
  return <div style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--ink)', margin: '0 0 4px 2px' }}>{children}</div>;
}

/** Texto de anotación en SVG (en tinta, con halo). */
export function Note({ x, y, children, anchor = 'start', muted = false }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; muted?: boolean }) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fill: muted ? 'var(--ink-3)' : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
    >
      {children}
    </text>
  );
}
