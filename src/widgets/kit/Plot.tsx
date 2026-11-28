import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent as RPointerEvent,
  type KeyboardEvent as RKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { ticks as d3ticks } from 'd3-array';
import { contours as d3contours } from 'd3-contour';
import { Tex } from '@/components/math/Tex';
import type { Vec2, Mat2 } from './math';
import { matVec2, clamp } from './math';
import styles from './kit.module.css';
import { useWidgetLocale } from './locale';

/* ------------------------------------------------------------------ */
/* Contexto del plano                                                  */
/* ------------------------------------------------------------------ */

export interface PlotContext {
  width: number;
  height: number;
  xDomain: [number, number];
  yDomain: [number, number];
  /** x matemático -> píxel */
  sx: (x: number) => number;
  /** y matemático -> píxel */
  sy: (y: number) => number;
  /** píxel -> coordenadas matemáticas */
  invert: (px: number, py: number) => Vec2;
  /** píxeles por unidad en x */
  unit: number;
  svg: SVGSVGElement | null;
  overlay: HTMLDivElement | null;
  clipId: string;
}

const Ctx = createContext<PlotContext | null>(null);

export function usePlot(): PlotContext {
  const c = useContext(Ctx);
  if (!c) throw new Error('usePlot debe usarse dentro de <Plot>');
  return c;
}

export interface PlotProps {
  x?: [number, number];
  y?: [number, number];
  /** mantiene la misma escala en ambos ejes (por defecto true: la geometría no se deforma) */
  equal?: boolean;
  /** altura fija en píxeles (si equal=false) o máxima (si equal=true) */
  height?: number;
  /** relación alto/ancho cuando equal=false y no hay height */
  aspect?: number;
  grid?: boolean | 'major';
  axes?: boolean;
  /** muestra números en los ejes */
  ticks?: boolean;
  xLabel?: string;
  yLabel?: string;
  /** márgenes interiores en píxeles (para etiquetas de ejes en gráficos de datos) */
  margin?: { top?: number; right?: number; bottom?: number; left?: number };
  /** paso de la rejilla y las marcas en x e y (por defecto, automático y separado por eje) */
  xStep?: number;
  yStep?: number;
  /** permite zoom con la rueda y desplazamiento arrastrando el fondo */
  zoomable?: boolean;
  /** se llama al pulsar en el fondo, con las coordenadas matemáticas */
  onClick?: (p: Vec2) => void;
  /** se llama al mover el puntero sobre el plano (null al salir) */
  onHover?: (p: Vec2 | null) => void;
  children?: ReactNode;
  ariaLabel?: string;
}

/**
 * Plano cartesiano SVG con coordenadas matemáticas. Los hijos (Arrow, Draggable, FunctionGraph...)
 * trabajan en coordenadas matemáticas; el plano se adapta al ancho disponible.
 */
export function Plot({
  x = [-5, 5],
  y = [-5, 5],
  equal = true,
  height,
  aspect = 0.62,
  grid = true,
  axes = true,
  ticks = true,
  xLabel,
  yLabel,
  margin,
  xStep,
  yStep,
  zoomable = false,
  onClick,
  onHover,
  children,
  ariaLabel,
}: PlotProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(640);
  const [view, setView] = useState<{ x: [number, number]; y: [number, number] }>({ x, y });
  const clipId = useId().replace(/:/g, '');
  const m = { top: 8, right: 8, bottom: 8, left: 8, ...margin };

  // el dominio externo manda si cambia
  const xKey = `${x[0]},${x[1]}`;
  const yKey = `${y[0]},${y[1]}`;
  useEffect(() => setView({ x, y }), [xKey, yKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const innerW = Math.max(10, width - m.left - m.right);
  const xs = view.x[1] - view.x[0];
  const ys = view.y[1] - view.y[0];
  let innerH: number;
  if (equal) {
    innerH = (innerW * ys) / xs;
    if (height && innerH > height - m.top - m.bottom) innerH = height - m.top - m.bottom;
  } else innerH = (height ?? Math.round(width * aspect)) - m.top - m.bottom;
  const totalH = Math.round(innerH + m.top + m.bottom);

  // con equal y altura limitada, se amplía el dominio x para conservar la escala
  let xDom = view.x;
  if (equal && Math.abs((innerW * ys) / xs - innerH) > 1) {
    const needXs = (innerW * ys) / innerH;
    const cx = (view.x[0] + view.x[1]) / 2;
    xDom = [cx - needXs / 2, cx + needXs / 2];
  }
  const yDom = view.y;

  const ctx = useMemo<PlotContext>(() => {
    const kx = innerW / (xDom[1] - xDom[0]);
    const ky = innerH / (yDom[1] - yDom[0]);
    return {
      width,
      height: totalH,
      xDomain: xDom,
      yDomain: yDom,
      sx: (v) => Math.round((m.left + (v - xDom[0]) * kx) * 100) / 100,
      sy: (v) => Math.round((m.top + (yDom[1] - v) * ky) * 100) / 100,
      invert: (px, py) => [xDom[0] + (px - m.left) / kx, yDom[1] - (py - m.top) / ky],
      unit: kx,
      svg,
      overlay,
      clipId,
    };
  }, [width, totalH, innerW, innerH, xDom[0], xDom[1], yDom[0], yDom[1], svg, overlay, clipId, m.left, m.top]); // eslint-disable-line react-hooks/exhaustive-deps

  // zoom y desplazamiento
  const pan = useRef<{ px: number; py: number; view: typeof view } | null>(null);
  const toLocal = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = svg!.getBoundingClientRect();
    return [((e.clientX - r.left) * width) / r.width, ((e.clientY - r.top) * totalH) / r.height];
  };
  useEffect(() => {
    if (!zoomable || !svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [px, py] = toLocal(e);
      const [mx, my] = ctx.invert(px, py);
      const f = Math.exp(e.deltaY * 0.0015);
      setView((v) => ({
        x: [mx + (v.x[0] - mx) * f, mx + (v.x[1] - mx) * f],
        y: [my + (v.y[0] - my) * f, my + (v.y[1] - my) * f],
      }));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }); // se reengancha en cada render: necesita el ctx actual

  const onPointerDown = (e: RPointerEvent<SVGRectElement>) => {
    if (zoomable) {
      const [px, py] = toLocal(e);
      pan.current = { px, py, view };
      (e.target as Element).setPointerCapture(e.pointerId);
    }
  };
  const onPointerMove = (e: RPointerEvent<SVGRectElement>) => {
    const [px, py] = toLocal(e);
    if (pan.current) {
      const p0 = pan.current;
      const dx = ((px - p0.px) / innerW) * (p0.view.x[1] - p0.view.x[0]);
      const dy = ((py - p0.py) / innerH) * (p0.view.y[1] - p0.view.y[0]);
      setView({ x: [p0.view.x[0] - dx, p0.view.x[1] - dx], y: [p0.view.y[0] + dy, p0.view.y[1] + dy] });
    }
    onHover?.(ctx.invert(px, py));
  };
  const onPointerUp = (e: RPointerEvent<SVGRectElement>) => {
    const moved = pan.current && (Math.abs(toLocal(e)[0] - pan.current.px) > 3 || Math.abs(toLocal(e)[1] - pan.current.py) > 3);
    pan.current = null;
    if (!moved && onClick) {
      const [px, py] = toLocal(e);
      onClick(ctx.invert(px, py));
    }
  };

  return (
    <Ctx.Provider value={ctx}>
      <div ref={wrap} className={styles.plot} style={{ aspectRatio: `${width} / ${totalH}` }}>
        <svg
          ref={setSvg}
          viewBox={`0 0 ${width} ${totalH}`}
          width={width}
          height={totalH}
          role="img"
          aria-label={ariaLabel}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={m.left} y={m.top} width={innerW} height={innerH} />
            </clipPath>
          </defs>
          <rect
            x={m.left}
            y={m.top}
            width={innerW}
            height={innerH}
            fill="transparent"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => onHover?.(null)}
            style={{ cursor: zoomable ? 'move' : onClick ? 'crosshair' : 'default' }}
          />
          {grid && <GridLines major={grid === 'major'} xStep={xStep} yStep={yStep} />}
          {axes && <Axes ticks={ticks} xLabel={xLabel} yLabel={yLabel} xStep={xStep} yStep={yStep} />}
          <g clipPath={`url(#${clipId})`} style={{ pointerEvents: 'none' }}>
            <g style={{ pointerEvents: 'auto' }}>{children}</g>
          </g>
        </svg>
        <div ref={setOverlay} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
      </div>
    </Ctx.Provider>
  );
}

/** Paso "bonito" de rejilla para el rango y el tamaño en píxeles. */
function niceStep(span: number, px: number, target = 60) {
  const raw = (span * target) / px;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
}

/** Pasos de rejilla de cada eje: el de y se calcula con su propia altura (no con el de x). */
function useSteps(xStep?: number, yStep?: number) {
  const { xDomain, yDomain, width, height } = usePlot();
  return {
    sxStep: xStep ?? niceStep(xDomain[1] - xDomain[0], width),
    syStep: yStep ?? niceStep(yDomain[1] - yDomain[0], height),
  };
}

function GridLines({ major, xStep, yStep }: { major: boolean; xStep?: number; yStep?: number }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const { sxStep, syStep } = useSteps(xStep, yStep);
  const lines: ReactNode[] = [];
  const draw = (stx: number, sty: number, cls: string, keyp: string) => {
    for (let v = Math.ceil(xDomain[0] / stx) * stx; v <= xDomain[1] + 1e-9; v += stx)
      lines.push(<line key={`${keyp}x${v.toFixed(6)}`} className={cls} x1={sx(v)} x2={sx(v)} y1={sy(yDomain[0])} y2={sy(yDomain[1])} />);
    for (let v = Math.ceil(yDomain[0] / sty) * sty; v <= yDomain[1] + 1e-9; v += sty)
      lines.push(<line key={`${keyp}y${v.toFixed(6)}`} className={cls} y1={sy(v)} y2={sy(v)} x1={sx(xDomain[0])} x2={sx(xDomain[1])} />);
  };
  const minorOk = (xDomain[1] - xDomain[0]) / (sxStep / 5) < 120 && (yDomain[1] - yDomain[0]) / (syStep / 5) < 120;
  if (!major && minorOk) draw(sxStep / 5, syStep / 5, styles.gridMinor, 'm');
  draw(sxStep, syStep, styles.gridMajor, 'M');
  return <g aria-hidden="true">{lines}</g>;
}

function Axes({ ticks, xLabel, yLabel, xStep, yStep }: { ticks: boolean; xLabel?: string; yLabel?: string; xStep?: number; yStep?: number }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const { sxStep, syStep } = useSteps(xStep, yStep);
  const x0 = clamp(0, xDomain[0], xDomain[1]);
  const y0 = clamp(0, yDomain[0], yDomain[1]);
  const fmtTick = (v: number) => {
    const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
    const s = String(r);
    return s.startsWith('-') ? `−${s.slice(1)}` : s;
  };
  const xt: number[] = [];
  const yt: number[] = [];
  for (let v = Math.ceil(xDomain[0] / sxStep) * sxStep; v <= xDomain[1] + 1e-9; v += sxStep) if (Math.abs(v) > 1e-9) xt.push(v);
  for (let v = Math.ceil(yDomain[0] / syStep) * syStep; v <= yDomain[1] + 1e-9; v += syStep) if (Math.abs(v) > 1e-9) yt.push(v);
  const yAxisAtEdge = x0 !== 0;
  const xAxisAtEdge = y0 !== 0;
  return (
    <g aria-hidden="true">
      <line className={styles.axis} x1={sx(xDomain[0])} x2={sx(xDomain[1])} y1={sy(y0)} y2={sy(y0)} />
      <line className={styles.axis} y1={sy(yDomain[0])} y2={sy(yDomain[1])} x1={sx(x0)} x2={sx(x0)} />
      {ticks &&
        xt.map((v) => (
          <text key={`tx${v}`} className={styles.tick} x={sx(v)} y={sy(y0) + (xAxisAtEdge && y0 === yDomain[1] ? -6 : 15)} textAnchor="middle">
            {fmtTick(v)}
          </text>
        ))}
      {ticks &&
        yt.map((v) => (
          <text key={`ty${v}`} className={styles.tick} x={sx(x0) + (yAxisAtEdge && x0 === xDomain[1] ? -6 : -7)} y={sy(v) + 4} textAnchor="end">
            {fmtTick(v)}
          </text>
        ))}
      {xLabel && (
        <text className={styles.axisLabel} x={sx(xDomain[1]) - 4} y={sy(y0) - 8} textAnchor="end">
          {xLabel}
        </text>
      )}
      {yLabel && (
        <text className={styles.axisLabel} x={sx(x0) + 8} y={sy(yDomain[1]) + 14}>
          {yLabel}
        </text>
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Primitivas en coordenadas matemáticas                               */
/* ------------------------------------------------------------------ */

interface StrokeProps {
  color?: string;
  width?: number;
  dashed?: boolean;
  opacity?: number;
}

const dash = (d?: boolean) => (d ? '5 5' : undefined);

export function Arrow({
  from = [0, 0],
  to,
  color = 'var(--viz-1)',
  width = 2.5,
  dashed,
  opacity = 1,
  label,
  labelOffset = [10, -10],
  headSize = 10,
}: StrokeProps & { from?: Vec2; to: Vec2; label?: string; labelOffset?: Vec2; headSize?: number }) {
  const { sx, sy } = usePlot();
  const x1 = sx(from[0]);
  const y1 = sy(from[1]);
  const x2 = sx(to[0]);
  const y2 = sy(to[1]);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const h = Math.min(headSize, len * 0.45);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const bx = x2 - h * Math.cos(ang);
  const by = y2 - h * Math.sin(ang);
  const w = h * 0.55;
  // a centésimas: Math.sin/cos difieren en el último dígito entre Node (SSR) y el navegador (aviso de hidratación)
  const q = (v: number) => Math.round(v * 100) / 100;
  const head = `M${q(x2)},${q(y2)} L${q(bx - w * Math.sin(ang))},${q(by + w * Math.cos(ang))} L${q(bx + w * Math.sin(ang))},${q(by - w * Math.cos(ang))} Z`;
  return (
    <g opacity={opacity} style={{ color }}>
      {len > 0.5 && (
        <>
          <line x1={q(x1)} y1={q(y1)} x2={q(bx)} y2={q(by)} stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeDasharray={dash(dashed)} />
          <path d={head} fill="currentColor" stroke="currentColor" strokeWidth={1} strokeLinejoin="round" />
        </>
      )}
      {label && <Label at={to} tex={label} offset={labelOffset} />}
    </g>
  );
}

export function Segment({ from, to, color = 'var(--ink-2)', width = 2, dashed, opacity = 1 }: StrokeProps & { from: Vec2; to: Vec2 }) {
  const { sx, sy } = usePlot();
  return (
    <line x1={sx(from[0])} y1={sy(from[1])} x2={sx(to[0])} y2={sy(to[1])} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash(dashed)} opacity={opacity} />
  );
}

/** Recta infinita que pasa por un punto con una dirección dada (se recorta a la vista). */
export function InfiniteLine({ point, direction, color = 'var(--ink-2)', width = 1.5, dashed, opacity = 1 }: StrokeProps & { point: Vec2; direction: Vec2 }) {
  const { xDomain, yDomain } = usePlot();
  const big = 4 * Math.max(xDomain[1] - xDomain[0], yDomain[1] - yDomain[0]);
  const n = Math.hypot(direction[0], direction[1]) || 1;
  const d: Vec2 = [(direction[0] / n) * big, (direction[1] / n) * big];
  return <Segment from={[point[0] - d[0], point[1] - d[1]]} to={[point[0] + d[0], point[1] + d[1]]} color={color} width={width} dashed={dashed} opacity={opacity} />;
}

export function PointMark({ at, color = 'var(--viz-1)', r = 5, label, labelOffset = [10, -10], hollow = false }: { at: Vec2; color?: string; r?: number; label?: string; labelOffset?: Vec2; hollow?: boolean }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      <circle cx={sx(at[0])} cy={sy(at[1])} r={r} fill={hollow ? 'var(--viz-surface)' : color} stroke={hollow ? color : 'var(--viz-surface)'} strokeWidth={2} />
      {label && <Label at={at} tex={label} offset={labelOffset} />}
    </g>
  );
}

/** Polilínea o curva a partir de puntos en coordenadas matemáticas. */
export function Curve({ points, color = 'var(--viz-1)', width = 2, dashed, opacity = 1, closed = false, fill }: StrokeProps & { points: Vec2[]; closed?: boolean; fill?: string }) {
  const { sx, sy } = usePlot();
  if (points.length < 2) return null;
  let d = '';
  let pen = false;
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${sx(x).toFixed(2)},${sy(y).toFixed(2)}`;
    pen = true;
  }
  if (closed) d += 'Z';
  return (
    <path d={d} fill={fill ?? 'none'} stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dash(dashed)} opacity={opacity} />
  );
}

/** Gráfica de y = f(x) muestreada en el dominio visible (o el indicado). */
export function FunctionGraph({ f, domain, samples = 400, ...rest }: StrokeProps & { f: (x: number) => number; domain?: [number, number]; samples?: number }) {
  const { xDomain, yDomain } = usePlot();
  const [a, b] = domain ?? xDomain;
  const span = yDomain[1] - yDomain[0];
  const pts: Vec2[] = [];
  for (let i = 0; i <= samples; i++) {
    const x = a + ((b - a) * i) / samples;
    const yv = f(x);
    // corta asíntotas: valores muy fuera de la vista rompen el trazo
    pts.push([x, Number.isFinite(yv) && Math.abs(yv) < 50 * span + Math.abs(yDomain[1]) * 50 ? yv : NaN]);
  }
  return <Curve points={pts} {...rest} />;
}

/** Curva paramétrica t -> (x(t), y(t)). */
export function Parametric({ f, t = [0, 2 * Math.PI], samples = 300, ...rest }: StrokeProps & { f: (t: number) => Vec2; t?: [number, number]; samples?: number; closed?: boolean; fill?: string }) {
  const pts: Vec2[] = [];
  for (let i = 0; i <= samples; i++) pts.push(f(t[0] + ((t[1] - t[0]) * i) / samples));
  return <Curve points={pts} {...rest} />;
}

export function Polygon({ points, fill = 'var(--viz-1)', fillOpacity = 0.12, stroke, width = 1.5 }: { points: Vec2[]; fill?: string; fillOpacity?: number; stroke?: string; width?: number }) {
  const { sx, sy } = usePlot();
  return (
    <polygon
      points={points.map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ')}
      fill={fill}
      fillOpacity={fillOpacity}
      stroke={stroke ?? fill}
      strokeWidth={width}
      strokeLinejoin="round"
    />
  );
}

/** Área entre y = f(x) y y = g(x) (por defecto el eje) en [a, b]. */
export function Region({ f, g = () => 0, a, b, color = 'var(--viz-1)', opacity = 0.14, samples = 200 }: { f: (x: number) => number; g?: (x: number) => number; a: number; b: number; color?: string; opacity?: number; samples?: number }) {
  const top: Vec2[] = [];
  const bottom: Vec2[] = [];
  for (let i = 0; i <= samples; i++) {
    const x = a + ((b - a) * i) / samples;
    top.push([x, f(x)]);
    bottom.push([x, g(x)]);
  }
  return <Polygon points={[...top, ...bottom.reverse()]} fill={color} fillOpacity={opacity} width={0} stroke="none" />;
}

/** Imagen de la cuadrícula del plano bajo una matriz 2x2: muestra cómo una transformación lineal deforma el espacio. */
export function TransformedGrid({ matrix, step = 1, extent = 12, color = 'var(--viz-1)', opacity = 0.35, width = 1, highlightAxes = true }: { matrix: Mat2; step?: number; extent?: number; color?: string; opacity?: number; width?: number; highlightAxes?: boolean }) {
  const { sx, sy } = usePlot();
  const lines: ReactNode[] = [];
  for (let k = -extent; k <= extent + 1e-9; k += step) {
    const a1 = matVec2(matrix, [k, -extent]);
    const b1 = matVec2(matrix, [k, extent]);
    const a2 = matVec2(matrix, [-extent, k]);
    const b2 = matVec2(matrix, [extent, k]);
    const axis = Math.abs(k) < 1e-9 && highlightAxes;
    lines.push(
      <line key={`v${k}`} x1={sx(a1[0])} y1={sy(a1[1])} x2={sx(b1[0])} y2={sy(b1[1])} stroke={color} strokeWidth={axis ? width * 2 : width} opacity={axis ? Math.min(1, opacity * 2) : opacity} />,
      <line key={`h${k}`} x1={sx(a2[0])} y1={sy(a2[1])} x2={sx(b2[0])} y2={sy(b2[1])} stroke={color} strokeWidth={axis ? width * 2 : width} opacity={axis ? Math.min(1, opacity * 2) : opacity} />,
    );
  }
  return <g aria-hidden="true">{lines}</g>;
}

/** Campo vectorial: flechas pequeñas de f(x, y) en una rejilla. */
export function VectorField({ f, step = 0.5, scale = 0.35, color = 'var(--ink-3)', normalize = false }: { f: (p: Vec2) => Vec2; step?: number; scale?: number; color?: string; normalize?: boolean }) {
  const { xDomain, yDomain } = usePlot();
  const arrows: ReactNode[] = [];
  for (let x = Math.ceil(xDomain[0] / step) * step; x <= xDomain[1]; x += step)
    for (let y = Math.ceil(yDomain[0] / step) * step; y <= yDomain[1]; y += step) {
      let v = f([x, y]);
      const n = Math.hypot(v[0], v[1]);
      if (n < 1e-9) continue;
      if (normalize) v = [v[0] / n, v[1] / n];
      arrows.push(<Arrow key={`${x.toFixed(3)},${y.toFixed(3)}`} from={[x, y]} to={[x + v[0] * scale * step, y + v[1] * scale * step]} color={color} width={1.2} headSize={5} />);
    }
  return <g>{arrows}</g>;
}

/** Curvas de nivel de f(x, y) (d3-contour). */
export function Contours({ f, levels, color = 'var(--viz-1)', width = 1.2, resolution = 120, fillRamp }: { f: (x: number, y: number) => number; levels: number[]; color?: string | ((level: number, i: number) => string); width?: number; resolution?: number; fillRamp?: (level: number, i: number) => string }) {
  const { xDomain: vx, yDomain: vy, sx, sy } = usePlot();
  // se muestrea un dominio un 8% mayor: los tramos de borde que genera d3-contour quedan fuera del recorte
  const px = (vx[1] - vx[0]) * 0.08;
  const py = (vy[1] - vy[0]) * 0.08;
  const xDomain: [number, number] = [vx[0] - px, vx[1] + px];
  const yDomain: [number, number] = [vy[0] - py, vy[1] + py];
  const nx = resolution;
  const ny = Math.max(10, Math.round((resolution * (yDomain[1] - yDomain[0])) / (xDomain[1] - xDomain[0])));
  const paths = useMemo(() => {
    const values = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = xDomain[0] + ((xDomain[1] - xDomain[0]) * (i + 0.5)) / nx;
        const y = yDomain[1] - ((yDomain[1] - yDomain[0]) * (j + 0.5)) / ny;
        values[j * nx + i] = f(x, y);
      }
    const gen = d3contours().size([nx, ny]).thresholds(levels);
    return gen(Array.from(values));
  }, [f, levels, nx, ny, xDomain[0], xDomain[1], yDomain[0], yDomain[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const toPx = (gx: number, gy: number) => {
    // d3-contour sitúa la muestra (i, j) en (i + 0.5, j + 0.5), igual que el muestreo de arriba
    const x = xDomain[0] + ((xDomain[1] - xDomain[0]) * gx) / nx;
    const y = yDomain[1] - ((yDomain[1] - yDomain[0]) * gy) / ny;
    return `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`;
  };
  return (
    <g>
      {paths.map((mp, i) => {
        const d = mp.coordinates
          .map((poly) => poly.map((ring) => `M${ring.map(([gx, gy]) => toPx(gx, gy)).join('L')}Z`).join(''))
          .join('');
        const c = typeof color === 'function' ? color(mp.value, i) : color;
        return <path key={i} d={d} fill={fillRamp ? fillRamp(mp.value, i) : 'none'} stroke={c} strokeWidth={width} strokeLinejoin="round" />;
      })}
    </g>
  );
}

/** Imagen ráster de f(x, y) coloreada (mapa de calor continuo), dibujada en un canvas y colocada en el SVG. */
export function HeatmapImage({ f, color, resolution = 160, opacity = 1 }: { f: (x: number, y: number) => number; color: (v: number) => string; resolution?: number; opacity?: number }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const [href, setHref] = useState<string>('');
  const nx = resolution;
  const ny = Math.max(8, Math.round((resolution * (yDomain[1] - yDomain[0])) / (xDomain[1] - xDomain[0])));
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = nx;
    c.height = ny;
    const g = c.getContext('2d')!;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = xDomain[0] + ((xDomain[1] - xDomain[0]) * (i + 0.5)) / nx;
        const y = yDomain[1] - ((yDomain[1] - yDomain[0]) * (j + 0.5)) / ny;
        g.fillStyle = color(f(x, y));
        g.fillRect(i, j, 1, 1);
      }
    setHref(c.toDataURL());
  }, [f, color, nx, ny, xDomain[0], xDomain[1], yDomain[0], yDomain[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!href) return null;
  return (
    <image
      href={href}
      x={sx(xDomain[0])}
      y={sy(yDomain[1])}
      width={sx(xDomain[1]) - sx(xDomain[0])}
      height={sy(yDomain[0]) - sy(yDomain[1])}
      preserveAspectRatio="none"
      opacity={opacity}
      style={{ imageRendering: 'auto' }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Etiquetas                                                           */
/* ------------------------------------------------------------------ */

/** Etiqueta HTML (KaTeX si tex, texto si text) anclada a un punto matemático, con desplazamiento en píxeles. */
export function Label({ at, tex, text, offset = [0, 0], color, size }: { at: Vec2; tex?: string; text?: string; offset?: Vec2; color?: string; size?: number }) {
  const { sx, sy, overlay } = usePlot();
  if (!overlay) return null;
  return createPortal(
    <div className={styles.htmlLabel} style={{ left: sx(at[0]) + offset[0], top: sy(at[1]) + offset[1], color, fontSize: size }}>
      {tex ? <Tex>{tex}</Tex> : text}
    </div>,
    overlay,
  );
}

/* ------------------------------------------------------------------ */
/* Interacción: puntos arrastrables                                    */
/* ------------------------------------------------------------------ */

export interface DraggableProps {
  value: Vec2;
  onChange: (v: Vec2) => void;
  color?: string;
  r?: number;
  label?: string;
  labelOffset?: Vec2;
  /** redondeo a una rejilla (por ejemplo 0.5); también lo usan las flechas del teclado */
  snap?: number;
  /** restringe la posición (por ejemplo, proyectar sobre una curva) */
  constrain?: (v: Vec2) => Vec2;
  /** nombre accesible */
  name?: string;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

/** Punto que se arrastra con ratón, táctil o teclado (flechas; Mayús para pasos finos). */
export function Draggable({ value, onChange, color = 'var(--viz-1)', r = 7, label, labelOffset = [12, -12], snap, constrain, name, onDragStart, onDragEnd }: DraggableProps) {
  const locale = useWidgetLocale();
  const { sx, sy, invert, svg, width, height } = usePlot();
  const [dragging, setDragging] = useState(false);
  const apply = useCallback(
    (v: Vec2) => {
      let p = v;
      if (snap) p = [Math.round(p[0] / snap) * snap, Math.round(p[1] / snap) * snap];
      if (constrain) p = constrain(p);
      onChange(p);
    },
    [snap, constrain, onChange],
  );
  const toMath = (e: RPointerEvent): Vec2 => {
    const rct = svg!.getBoundingClientRect();
    return invert(((e.clientX - rct.left) * width) / rct.width, ((e.clientY - rct.top) * height) / rct.height);
  };
  const onDown = (e: RPointerEvent<SVGGElement>) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragging(true);
    onDragStart?.();
  };
  const onMove = (e: RPointerEvent<SVGGElement>) => {
    if (dragging) apply(toMath(e));
  };
  const onUp = () => {
    if (dragging) onDragEnd?.();
    setDragging(false);
  };
  const onKey = (e: RKeyboardEvent<SVGGElement>) => {
    const s = (snap ?? 0.1) * (e.shiftKey ? 0.1 : 1);
    const d: Record<string, Vec2> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] };
    const delta = d[e.key];
    if (delta) {
      e.preventDefault();
      apply([value[0] + delta[0], value[1] + delta[1]]);
    }
  };
  const cx = sx(value[0]);
  const cy = sy(value[1]);
  return (
    <g
      className={styles.handle}
      style={{ color }}
      tabIndex={0}
      role="slider"
      aria-label={`${name ?? label ?? (locale === 'en' ? 'point' : 'punto')}: (${value[0].toFixed(2)}, ${value[1].toFixed(2)})`}
      aria-valuetext={`(${value[0].toFixed(2)}, ${value[1].toFixed(2)})`}
      data-dragging={dragging || undefined}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
    >
      <circle className={styles.halo} cx={cx} cy={cy} r={r * 2.6} />
      <circle className={styles.ring} cx={cx} cy={cy} r={r} fill="currentColor" stroke="var(--viz-surface)" strokeWidth={2.5} />
      {label && <Label at={value} tex={label} offset={labelOffset} />}
    </g>
  );
}

/** Vector arrastrable desde un origen (por defecto 0): flecha + asa en la punta. */
export function DraggableVector({ value, onChange, origin = [0, 0], color = 'var(--viz-1)', label, labelOffset, snap, constrain, name, width = 2.75 }: Omit<DraggableProps, 'r'> & { origin?: Vec2; width?: number }) {
  return (
    <g>
      <Arrow from={origin} to={[origin[0] + value[0], origin[1] + value[1]]} color={color} width={width} />
      <Draggable
        value={[origin[0] + value[0], origin[1] + value[1]]}
        onChange={(p) => onChange([p[0] - origin[0], p[1] - origin[1]])}
        color={color}
        r={6}
        label={label}
        labelOffset={labelOffset}
        snap={snap}
        constrain={constrain ? (p) => { const q = constrain([p[0] - origin[0], p[1] - origin[1]]); return [q[0] + origin[0], q[1] + origin[1]]; } : undefined}
        name={name}
      />
    </g>
  );
}

/** Marcas de valores sobre un eje (por ejemplo, raíces o puntos críticos). */
export function useNiceTicks(domain: [number, number], count = 6) {
  return useMemo(() => d3ticks(domain[0], domain[1], count), [domain[0], domain[1], count]); // eslint-disable-line react-hooks/exhaustive-deps
}
