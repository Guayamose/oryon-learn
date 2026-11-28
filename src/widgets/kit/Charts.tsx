import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { scaleLinear, scaleLog, scaleBand, type ScaleLinear, type ScaleLogarithmic } from 'd3-scale';
import { line as d3line, area as d3area, curveMonotoneX, curveLinear } from 'd3-shape';
import { bin as d3bin, extent as d3extent } from 'd3-array';
import { Legend } from './Widget';
import { RichText } from '@/components/math/Tex';
import { useWidgetLocale } from './locale';
import styles from './kit.module.css';

/*
  Gráficos de datos según docs/DESIGN_SYSTEM.md (método dataviz):
  líneas de 2px, rejilla y ejes en línea fina recesiva, leyenda siempre con 2 o más series,
  etiquetas de texto en tinta (nunca en el color de la serie), tooltip al pasar el ratón.
*/

type Scale = ScaleLinear<number, number> | ScaleLogarithmic<number, number>;

export interface AxisSpec {
  label?: string;
  domain?: [number, number];
  log?: boolean;
  format?: (v: number) => string;
  ticks?: number;
}

const defaultFmt = (v: number) => {
  const a = Math.abs(v);
  let s: string;
  if (a === 0) s = '0';
  else if (a >= 1e4 || a < 1e-3) s = v.toExponential(0).replace('e+', 'e');
  else s = String(Number(v.toPrecision(4)));
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(200, Math.round(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const M = { top: 12, right: 16, bottom: 40, left: 52 };

function makeScale(spec: AxisSpec | undefined, dom: [number, number], range: [number, number]): Scale {
  const s = spec?.log ? scaleLog().domain(dom).range(range) : scaleLinear().domain(dom).range(range);
  return spec?.domain ? s : (s as ScaleLinear<number, number>).nice?.() ?? s;
}

/** Marcas de un eje. En escala logarítmica, d3 devuelve 1..9 × 10^k en cada década y las etiquetas se pisan:
 * si el dominio abarca al menos una década se usan solo potencias de 10 (saltando décadas si no caben). */
function axisTicks(s: Scale, spec: AxisSpec | undefined, count: number): number[] {
  if (!spec?.log) return (s as ScaleLinear<number, number>).ticks(count);
  const [a, b] = (s.domain() as number[]).map(Math.abs).sort((p, q) => p - q);
  const k0 = Math.ceil(Math.log10(a));
  const k1 = Math.floor(Math.log10(b));
  if (k1 - k0 < 1) return (s as ScaleLogarithmic<number, number>).ticks(count).filter((_, i, arr) => arr.length <= count || i % Math.ceil(arr.length / count) === 0);
  const every = Math.max(1, Math.ceil((k1 - k0 + 1) / count));
  const out: number[] = [];
  for (let k = k0; k <= k1; k += every) out.push(10 ** k);
  return out;
}

function Frame({ width, height, x, y, xs, ys, children, onMove, onLeave }: { width: number; height: number; x?: AxisSpec; y?: AxisSpec; xs: Scale; ys: Scale; children: ReactNode; onMove?: (px: number, py: number) => void; onLeave?: () => void }) {
  const xt = axisTicks(xs, x, x?.ticks ?? Math.max(3, Math.floor(width / 90)));
  const yt = axisTicks(ys, y, y?.ticks ?? 5);
  const xf = x?.format ?? defaultFmt;
  const yf = y?.format ?? defaultFmt;
  const [x0, x1] = xs.range();
  const [y0, y1] = ys.range();
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }}
      onPointerMove={(e) => {
        if (!onMove) return;
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        onMove(((e.clientX - r.left) * width) / r.width, ((e.clientY - r.top) * height) / r.height);
      }}
      onPointerLeave={onLeave}
    >
      <g aria-hidden="true">
        {yt.map((t) => (
          <g key={`y${t}`}>
            <line className={styles.gridMajor} x1={x0} x2={x1} y1={ys(t)} y2={ys(t)} />
            <text className={styles.tick} x={x0 - 8} y={ys(t) + 4} textAnchor="end">
              {yf(t)}
            </text>
          </g>
        ))}
        {xt.map((t) => (
          <text key={`x${t}`} className={styles.tick} x={xs(t)} y={y0 + 16} textAnchor="middle">
            {xf(t)}
          </text>
        ))}
        <line className={styles.axis} x1={x0} x2={x1} y1={y0} y2={y0} />
        {x?.label && (
          <text className={styles.axisLabel} x={(x0 + x1) / 2} y={height - 4} textAnchor="middle">
            {x.label}
          </text>
        )}
        {y?.label && (
          <text className={styles.axisLabel} x={12} y={(y0 + y1) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(y0 + y1) / 2})`}>
            {y.label}
          </text>
        )}
      </g>
      {children}
    </svg>
  );
}

/* ------------------------------------------------------------------ */

export interface Series {
  name: string;
  points: [number, number][];
  /** color; por defecto el slot categórico por orden */
  color?: string;
  dashed?: boolean;
  /** banda de incertidumbre opcional: [x, bajo, alto] */
  band?: [number, number, number][];
  smooth?: boolean;
}

export interface LineChartProps {
  series: Series[];
  x?: AxisSpec;
  y?: AxisSpec;
  height?: number;
  /** marca vertical (por ejemplo, la iteración actual) */
  marker?: number;
  /** muestra un punto en el último valor de cada serie */
  endDots?: boolean;
  hover?: boolean;
}

/** Gráfico de líneas (curvas de pérdida, trayectorias, convergencia...). */
export function LineChart({ series, x, y, height = 280, marker, endDots = true, hover = true }: LineChartProps) {
  const [ref, width] = useWidth();
  const [hx, setHx] = useState<number | null>(null);
  const colored = series.map((s, i) => ({ ...s, color: s.color ?? `var(--viz-${Math.min(i + 1, 8)})` }));
  const all = colored.flatMap((s) => [...s.points, ...(s.band?.flatMap(([bx, lo, hi]) => [[bx, lo], [bx, hi]] as [number, number][]) ?? [])]);
  const xd = x?.domain ?? (d3extent(all, (p) => p[0]) as [number, number]);
  const yd = y?.domain ?? (d3extent(all, (p) => p[1]) as [number, number]);
  const xs = makeScale(x, xd[0] === undefined ? [0, 1] : xd, [M.left, width - M.right]);
  const ys = makeScale(y, yd[0] === undefined ? [0, 1] : yd[0] === yd[1] ? [yd[0] - 1, yd[1] + 1] : yd, [height - M.bottom, M.top]);
  const nearest = (s: Series, vx: number) => {
    let best = s.points[0];
    for (const p of s.points) if (Math.abs(p[0] - vx) < Math.abs(best[0] - vx)) best = p;
    return best;
  };
  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', minWidth: 0 }}>
      {colored.length > 1 && (
        <div style={{ marginBottom: 6 }}>
          <Legend items={colored.map((s) => ({ label: s.name, color: s.color, kind: s.dashed ? 'dash' : 'line' }))} />
        </div>
      )}
      <Frame
        width={width}
        height={height}
        x={x}
        y={y}
        xs={xs}
        ys={ys}
        onMove={hover ? (px) => setHx(xs.invert(px)) : undefined}
        onLeave={() => setHx(null)}
      >
        {colored.map((s) =>
          s.band ? (
            <path
              key={`b-${s.name}`}
              d={d3area<[number, number, number]>().x((d) => xs(d[0])).y0((d) => ys(d[1])).y1((d) => ys(d[2]))(s.band) ?? ''}
              fill={s.color}
              opacity={0.12}
            />
          ) : null,
        )}
        {colored.map((s) => (
          <path
            key={s.name}
            d={d3line<[number, number]>().defined((d) => Number.isFinite(d[1])).x((d) => xs(d[0])).y((d) => ys(d[1])).curve(s.smooth ? curveMonotoneX : curveLinear)(s.points) ?? ''}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={s.dashed ? '5 4' : undefined}
          />
        ))}
        {endDots &&
          colored.map((s) => {
            const p = s.points[s.points.length - 1];
            return p && Number.isFinite(p[1]) ? <circle key={`e-${s.name}`} cx={Math.round(xs(p[0]) * 100) / 100} cy={Math.round(ys(p[1]) * 100) / 100} r={4} fill={s.color} stroke="var(--viz-surface)" strokeWidth={2} /> : null;
          })}
        {marker !== undefined && <line x1={xs(marker)} x2={xs(marker)} y1={M.top} y2={height - M.bottom} stroke="var(--ink-3)" strokeWidth={1} />}
        {hx !== null && (
          <g>
            <line x1={xs(hx)} x2={xs(hx)} y1={M.top} y2={height - M.bottom} stroke="var(--axis)" strokeWidth={1} />
            {colored.map((s) => {
              const p = nearest(s, hx);
              return p ? <circle key={`h-${s.name}`} cx={xs(p[0])} cy={ys(p[1])} r={4} fill={s.color} stroke="var(--viz-surface)" strokeWidth={2} /> : null;
            })}
          </g>
        )}
      </Frame>
      {hx !== null && colored[0]?.points.length > 0 && (
        <div className={styles.tooltip} style={{ left: `${(xs(nearest(colored[0], hx)[0]) / width) * 100}%`, top: '45%' }}>
          <div className={styles.ttTitle}>
            {x?.label ?? 'x'} = {(x?.format ?? defaultFmt)(nearest(colored[0], hx)[0])}
          </div>
          {colored.map((s) => (
            <div key={s.name} className={styles.ttRow}>
              <span className={styles.swatch} style={{ background: s.color }} />
              <RichText text={s.name} />: {(y?.format ?? defaultFmt)(nearest(s, hx)[1])}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export interface HistogramProps {
  values: number[];
  bins?: number;
  domain?: [number, number];
  /** normaliza a densidad (área 1), para comparar con una pdf */
  density?: boolean;
  color?: string;
  /** curva teórica superpuesta (por ejemplo la densidad normal) */
  overlay?: { f: (x: number) => number; name: string; color?: string };
  x?: AxisSpec;
  y?: AxisSpec;
  height?: number;
  name?: string;
}

/** Histograma con superposición opcional de una densidad teórica. */
export function Histogram({ values, bins = 30, domain, density = false, color = 'var(--viz-1)', overlay, x, y, height = 260, name }: HistogramProps) {
  const en = useWidgetLocale() === 'en';
  const densityLabel = en ? 'density' : 'densidad';
  const frequencyLabel = en ? 'frequency' : 'frecuencia';
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const dom = domain ?? (d3extent(values) as [number, number]);
  const safeDom: [number, number] = dom[0] === undefined ? [0, 1] : dom[0] === dom[1] ? [dom[0] - 0.5, dom[1] + 0.5] : dom;
  const data = useMemo(() => {
    const step = (safeDom[1] - safeDom[0]) / bins;
    const thresholds = Array.from({ length: bins - 1 }, (_, i) => safeDom[0] + step * (i + 1));
    return d3bin().domain(safeDom).thresholds(thresholds)(values.filter((v) => v >= safeDom[0] && v <= safeDom[1]));
  }, [values, bins, safeDom[0], safeDom[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = values.length || 1;
  const h = (b: (typeof data)[number]) => (density ? b.length / n / ((b.x1 ?? 0) - (b.x0 ?? 0) || 1) : b.length);
  let ymax = Math.max(1e-9, ...data.map(h));
  const ov = overlay ? Array.from({ length: 200 }, (_, i) => safeDom[0] + ((safeDom[1] - safeDom[0]) * i) / 199).map((t) => [t, overlay.f(t)] as [number, number]) : [];
  if (ov.length) ymax = Math.max(ymax, ...ov.map((p) => p[1]));
  const xs = scaleLinear().domain(safeDom).range([M.left, width - M.right]);
  const ys = scaleLinear().domain([0, y?.domain?.[1] ?? ymax * 1.08]).range([height - M.bottom, M.top]);
  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', minWidth: 0 }}>
      {overlay && (
        <div style={{ marginBottom: 6 }}>
          <Legend items={[{ label: name ?? (en ? 'Samples' : 'Muestras'), color, kind: 'area' }, { label: overlay.name, color: overlay.color ?? 'var(--viz-2)', kind: 'line' }]} />
        </div>
      )}
      <Frame width={width} height={height} x={x} y={{ label: density ? densityLabel : frequencyLabel, ...y }} xs={xs} ys={ys}>
        {data.map((b, i) => {
          const x0 = xs(b.x0 ?? 0) + 1;
          const x1 = xs(b.x1 ?? 0) - 1;
          const top = ys(h(b));
          const base = ys(0);
          const r = Math.min(4, (x1 - x0) / 2, base - top);
          return (
            <path
              key={i}
              d={`M${x0},${base} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x1 - r} Q${x1},${top} ${x1},${top + r} V${base} Z`}
              fill={color}
              opacity={hover === null || hover === i ? 0.85 : 0.45}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            />
          );
        })}
        {ov.length > 0 && (
          <path d={d3line<[number, number]>().x((d) => xs(d[0])).y((d) => ys(d[1]))(ov) ?? ''} fill="none" stroke={overlay?.color ?? 'var(--viz-2)'} strokeWidth={2} />
        )}
      </Frame>
      {hover !== null && data[hover] && (
        <div className={styles.tooltip} style={{ left: `${(xs(((data[hover].x0 ?? 0) + (data[hover].x1 ?? 0)) / 2) / width) * 100}%`, top: '40%' }}>
          <div className={styles.ttTitle}>
            [{defaultFmt(data[hover].x0 ?? 0)}, {defaultFmt(data[hover].x1 ?? 0)})
          </div>
          <div className={styles.ttRow}>
            {data[hover].length} {en ? 'samples' : 'muestras'}{density ? ` · ${densityLabel} ${defaultFmt(h(data[hover]))}` : ''}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export interface ScatterPoint {
  x: number;
  y: number;
  /** índice de grupo (0, 1, 2...) para el color */
  group?: number;
  label?: string;
}

/** Diagrama de dispersión (hasta 3 grupos de color, regla de la paleta para formas "todos los pares"). */
export function ScatterPlot({ points, groups, x, y, height = 300, r = 4 }: { points: ScatterPoint[]; groups?: string[]; x?: AxisSpec; y?: AxisSpec; height?: number; r?: number }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const xd = x?.domain ?? (d3extent(points, (p) => p.x) as [number, number]);
  const yd = y?.domain ?? (d3extent(points, (p) => p.y) as [number, number]);
  const xs = makeScale(x, xd[0] === undefined ? [0, 1] : xd, [M.left, width - M.right]);
  const ys = makeScale(y, yd[0] === undefined ? [0, 1] : yd, [height - M.bottom, M.top]);
  const color = (g?: number) => `var(--viz-${Math.min((g ?? 0) + 1, 3)})`;
  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', minWidth: 0 }}>
      {groups && groups.length > 1 && (
        <div style={{ marginBottom: 6 }}>
          <Legend items={groups.map((g, i) => ({ label: g, color: color(i), kind: 'dot' }))} />
        </div>
      )}
      <Frame width={width} height={height} x={x} y={y} xs={xs} ys={ys}>
        {points.map((p, i) => (
          <circle
            key={i}
            cx={xs(p.x)}
            cy={ys(p.y)}
            r={hover === i ? r + 2 : r}
            fill={color(p.group)}
            fillOpacity={0.85}
            stroke="var(--viz-surface)"
            strokeWidth={1.5}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
          />
        ))}
      </Frame>
      {hover !== null && points[hover] && (
        <div className={styles.tooltip} style={{ left: `${(xs(points[hover].x) / width) * 100}%`, top: `${(ys(points[hover].y) / height) * 100}%` }}>
          {points[hover].label && <div className={styles.ttTitle}>{points[hover].label}</div>}
          <div className={styles.ttRow}>
            ({defaultFmt(points[hover].x)}, {defaultFmt(points[hover].y)})
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Barras horizontales o verticales de una sola serie (categorías nominales, color único). */
export function BarChart({ data, height = 260, color = 'var(--viz-1)', y, format = defaultFmt, highlight }: { data: { label: string; value: number }[]; height?: number; color?: string; y?: AxisSpec; format?: (v: number) => string; highlight?: string }) {
  const [ref, width] = useWidth();
  const xs = scaleBand<string>().domain(data.map((d) => d.label)).range([M.left, width - M.right]).padding(0.25);
  const vmax = Math.max(0, ...data.map((d) => d.value));
  const vmin = Math.min(0, ...data.map((d) => d.value));
  const ys = scaleLinear().domain(y?.domain ?? [vmin, vmax * 1.1]).nice().range([height - M.bottom, M.top]);
  const bw = Math.min(24, xs.bandwidth());
  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', minWidth: 0 }}>
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }}>
        {ys.ticks(5).map((t) => (
          <g key={t}>
            <line className={styles.gridMajor} x1={M.left} x2={width - M.right} y1={ys(t)} y2={ys(t)} />
            <text className={styles.tick} x={M.left - 8} y={ys(t) + 4} textAnchor="end">
              {format(t)}
            </text>
          </g>
        ))}
        {data.map((d) => {
          const cx = (xs(d.label) ?? 0) + xs.bandwidth() / 2;
          const top = ys(Math.max(0, d.value));
          const bot = ys(Math.min(0, d.value));
          return (
            <g key={d.label}>
              <rect x={cx - bw / 2} y={top} width={bw} height={Math.max(0, bot - top)} rx={3} fill={color} opacity={highlight && highlight !== d.label ? 0.4 : 0.9} />
              <text className={styles.tick} x={cx} y={height - M.bottom + 16} textAnchor="middle">
                {d.label}
              </text>
              <text className={styles.tick} x={cx} y={top - 6} textAnchor="middle" style={{ fill: 'var(--ink)' }}>
                {format(d.value)}
              </text>
            </g>
          );
        })}
        <line className={styles.axis} x1={M.left} x2={width - M.right} y1={ys(0)} y2={ys(0)} />
        {y?.label && (
          <text className={styles.axisLabel} x={12} y={height / 2} textAnchor="middle" transform={`rotate(-90 12 ${height / 2})`}>
            {y.label}
          </text>
        )}
      </svg>
    </div>
  );
}
