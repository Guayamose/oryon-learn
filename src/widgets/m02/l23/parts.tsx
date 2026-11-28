import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { heatStyle, maxAbs, num, px, svgText, useElementWidth } from './lib';

/* ------------------------------------------------------------------ */
/* BarEditor: barras verticales que se arrastran                       */
/* ------------------------------------------------------------------ */

export interface BarGeom {
  /** centro x del casillero i (índice de casillero, no de valor) */
  sx: (i: number) => number;
  /** valor -> y */
  sy: (v: number) => number;
  /** ancho de casillero */
  sw: number;
  y0: number;
  w: number;
  h: number;
  /** y máxima del área de dibujo (sobre las etiquetas) */
  yBottom: number;
  yTop: number;
}

interface BarEditorProps {
  values: number[];
  /** si se omite, las barras son de solo lectura */
  onChange?: (v: number[]) => void;
  /** número de casilleros (por defecto, uno por valor); `offset` es el casillero del primer valor */
  slots?: number;
  offset?: number;
  domain?: [number, number];
  height?: number;
  color?: string;
  step?: number;
  /** etiqueta del casillero i (índice de valor, puede ser negativo o mayor que el rango) */
  tickLabel?: (valueIndex: number) => string;
  ariaLabel: string;
  locale?: 'es' | 'en';
  /** dibujo bajo las barras y sobre ellas, en coordenadas de píxel del panel */
  behind?: (g: BarGeom) => ReactNode;
  front?: (g: BarGeom) => ReactNode;
  /** casilleros de relleno (fuera del rango editable) se dibujan con rayado tenue */
  showPadding?: boolean;
  handles?: boolean;
  style?: CSSProperties;
}

/**
 * Panel de barras (tallos) editable con el puntero o el teclado. Las coordenadas se calculan en píxeles y se
 * redondean a centésimas.
 */
export function BarEditor({
  values,
  onChange,
  slots,
  offset = 0,
  domain = [-1, 1],
  height = 110,
  color = 'var(--viz-1)',
  step = 0.05,
  tickLabel,
  ariaLabel,
  locale = 'es',
  behind,
  front,
  showPadding = true,
  handles = true,
  style,
}: BarEditorProps) {
  const [wrap, W] = useElementWidth<HTMLDivElement>(420);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const nSlots = slots ?? values.length;
  const padL = 6;
  const padR = 6;
  const padT = 8;
  const padB = tickLabel ? 20 : 8;
  const innerW = Math.max(40, W - padL - padR);
  const sw = innerW / nSlots;
  const yTop = padT;
  const yBottom = height - padB;
  const sy = (v: number) => px(yTop + ((domain[1] - v) / (domain[1] - domain[0])) * (yBottom - yTop));
  const sx = (i: number) => px(padL + (i + 0.5) * sw);
  const y0 = sy(0);
  const geom: BarGeom = { sx, sy, sw, y0, w: W, h: height, yBottom, yTop };
  const editable = !!onChange;

  const snap = (v: number) => {
    const r = Math.round(v / step) * step;
    return Math.min(domain[1], Math.max(domain[0], Number(r.toFixed(6))));
  };
  const apply = (e: PointerEvent<SVGSVGElement>) => {
    if (!onChange || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const kx = W / (r.width || W);
    const x = (e.clientX - r.left) * kx;
    const y = (e.clientY - r.top) * (height / (r.height || height));
    const slot = Math.floor((x - padL) / sw);
    const idx = slot - offset;
    if (idx < 0 || idx >= values.length) return;
    const frac = Math.min(1, Math.max(0, (y - yTop) / (yBottom - yTop)));
    const v = snap(domain[1] - frac * (domain[1] - domain[0]));
    if (v !== values[idx]) {
      const next = values.slice();
      next[idx] = v;
      onChange(next);
    }
  };
  const onKey = (idx: number) => (e: KeyboardEvent) => {
    if (!onChange) return;
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = values.slice();
    next[idx] = snap(values[idx] + d * step * (e.shiftKey ? 0.2 : 1));
    onChange(next);
  };

  const bw = Math.min(sw * 0.56, 26);
  return (
    <div ref={wrap} style={{ width: '100%', minWidth: 0, ...style }}>
      <svg
        ref={svgRef}
        width={W}
        height={height}
        viewBox={`0 0 ${W} ${height}`}
        style={{ display: 'block', maxWidth: '100%', touchAction: editable ? 'none' : 'auto', cursor: editable ? 'ns-resize' : 'default', userSelect: 'none' }}
        role="group"
        aria-label={ariaLabel}
        onPointerDown={(e) => {
          if (!editable) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          apply(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) apply(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      >
        {showPadding && offset > 0 && <rect x={padL} y={yTop} width={px(offset * sw)} height={yBottom - yTop} fill="var(--viz-grid)" opacity={0.25} />}
        {showPadding && offset + values.length < nSlots && (
          <rect x={px(padL + (offset + values.length) * sw)} y={yTop} width={px((nSlots - offset - values.length) * sw)} height={yBottom - yTop} fill="var(--viz-grid)" opacity={0.25} />
        )}
        {behind?.(geom)}
        <line x1={padL} x2={W - padR} y1={y0} y2={y0} stroke="var(--viz-axis)" strokeWidth={1.25} />
        {values.map((v, i) => {
          const cx = sx(i + offset);
          const yv = sy(v);
          return (
            <g key={i}>
              <line x1={cx} x2={cx} y1={y0} y2={yv} stroke={color} strokeWidth={px(bw)} strokeLinecap="butt" opacity={0.28} />
              <line x1={cx} x2={cx} y1={y0} y2={yv} stroke={color} strokeWidth={2.25} />
              {handles && (
                <circle
                  cx={cx}
                  cy={yv}
                  r={editable ? 5 : 3.5}
                  fill={color}
                  stroke="var(--viz-surface)"
                  strokeWidth={1.5}
                  tabIndex={editable ? 0 : undefined}
                  role={editable ? 'slider' : undefined}
                  aria-label={editable ? `${ariaLabel}, ${locale === 'en' ? 'position' : 'posición'} ${i}` : undefined}
                  aria-valuemin={editable ? domain[0] : undefined}
                  aria-valuemax={editable ? domain[1] : undefined}
                  aria-valuenow={editable ? v : undefined}
                  onKeyDown={editable ? onKey(i) : undefined}
                />
              )}
            </g>
          );
        })}
        {tickLabel &&
          Array.from({ length: nSlots }, (_, s) => (
            <text key={s} x={sx(s)} y={height - 5} textAnchor="middle" style={{ ...svgText, fontSize: 10.5 }}>
              {tickLabel(s - offset)}
            </text>
          ))}
        {front?.(geom)}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* MatrixHeat: mapa de calor de una matriz con resaltado de filas      */
/* ------------------------------------------------------------------ */

interface MatrixHeatProps {
  M: number[][];
  maxCell?: number;
  showValues?: boolean;
  decimals?: number;
  hiRows?: number[];
  hiCols?: number[];
  /** celdas con contorno grueso */
  outline?: [number, number][];
  /** si se da, barras a la derecha alineadas con las filas (por ejemplo, el vector de salida) */
  sideValues?: number[];
  sideColor?: string;
  sideHi?: number;
  sideLabel?: string;
  vmax?: number;
  rowLabel?: (i: number) => string;
  colLabel?: (j: number) => string;
  ariaLabel: string;
  /** reserva de ancho a la derecha para las barras */
  sideWidth?: number;
  /** colores de las celdas [positivo, negativo] */
  colors?: [string, string];
}

export function MatrixHeat({
  M,
  maxCell = 30,
  showValues = false,
  decimals = 1,
  hiRows = [],
  hiCols = [],
  outline = [],
  sideValues,
  sideColor = 'var(--viz-5)',
  sideHi,
  sideLabel,
  vmax,
  rowLabel,
  colLabel,
  ariaLabel,
  sideWidth = 64,
  colors,
}: MatrixHeatProps) {
  const [wrap, W] = useElementWidth<HTMLDivElement>(300);
  const rows = M.length;
  const cols = M[0]?.length ?? 0;
  const padL = rowLabel ? 20 : 3;
  const padT = colLabel ? 16 : 3;
  const sideW = sideValues ? sideWidth : 0;
  const cell = Math.max(8, Math.min(maxCell, Math.floor((W - padL - sideW - 6) / cols)));
  const vm = vmax ?? (maxAbs(M) || 1);
  const gridW = cell * cols;
  const H = padT + rows * cell + 4;
  const totalW = padL + gridW + sideW + 6;
  const sideMax = sideValues ? maxAbs(sideValues) || 1 : 1;
  const cx0 = padL + gridW + 8 + (sideW - 8) / 2;
  const fs = Math.max(8, Math.min(11, cell * 0.38));
  return (
    <div ref={wrap} style={{ width: '100%', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
      <svg width={px(totalW)} height={H} viewBox={`0 0 ${px(totalW)} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={ariaLabel}>
        {colLabel &&
          Array.from({ length: cols }, (_, j) => (
            <text key={j} x={px(padL + (j + 0.5) * cell)} y={11} textAnchor="middle" style={{ ...svgText, fontSize: 10, fontWeight: hiCols.includes(j) ? 700 : 400 }}>
              {colLabel(j)}
            </text>
          ))}
        {rowLabel &&
          Array.from({ length: rows }, (_, i) => (
            <text key={i} x={padL - 5} y={px(padT + (i + 0.5) * cell + 3.5)} textAnchor="end" style={{ ...svgText, fontSize: 10, fontWeight: hiRows.includes(i) ? 700 : 400 }}>
              {rowLabel(i)}
            </text>
          ))}
        {M.map((row, i) =>
          row.map((v, j) => {
            const hs = heatStyle(v, vm, colors);
            return (
              <g key={`${i}-${j}`}>
                <rect x={px(padL + j * cell + 0.5)} y={px(padT + i * cell + 0.5)} width={cell - 1} height={cell - 1} rx={2} fill={hs.fill} opacity={hs.opacity} />
                {showValues && Math.abs(v) > 1e-9 && cell >= 18 && (
                  <text
                    x={px(padL + (j + 0.5) * cell)}
                    y={px(padT + (i + 0.5) * cell + fs * 0.36)}
                    textAnchor="middle"
                    style={{ fontFamily: 'var(--font-sans)', fontSize: fs, fontWeight: 600, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
                  >
                    {num(v, decimals)}
                  </text>
                )}
              </g>
            );
          }),
        )}
        {hiRows.map((i) => (
          <rect key={`hr${i}`} x={padL - 1} y={px(padT + i * cell - 0.5)} width={gridW + 2} height={cell + 1} rx={3} fill="none" stroke="var(--accent)" strokeWidth={2} />
        ))}
        {hiCols.map((j) => (
          <rect key={`hc${j}`} x={px(padL + j * cell - 0.5)} y={padT - 1} width={cell + 1} height={rows * cell + 2} rx={3} fill="none" stroke="var(--accent)" strokeWidth={2} />
        ))}
        {outline.map(([i, j]) => (
          <rect key={`o${i}-${j}`} x={px(padL + j * cell + 0.5)} y={px(padT + i * cell + 0.5)} width={cell - 1} height={cell - 1} rx={2} fill="none" stroke="var(--ink)" strokeWidth={2} />
        ))}
        {sideValues && (
          <g>
            <line x1={px(cx0)} x2={px(cx0)} y1={padT} y2={padT + rows * cell} stroke="var(--viz-axis)" strokeWidth={1} />
            {sideValues.map((v, i) => {
              const len = (Math.abs(v) / sideMax) * ((sideW - 14) / 2);
              const on = sideHi === i;
              return (
                <rect
                  key={i}
                  x={px(v >= 0 ? cx0 : cx0 - len)}
                  y={px(padT + i * cell + cell * 0.2)}
                  width={px(Math.max(len, 0.8))}
                  height={px(cell * 0.6)}
                  fill={sideColor}
                  opacity={sideHi === undefined || on ? 0.95 : 0.35}
                  stroke={on ? 'var(--ink)' : 'none'}
                  strokeWidth={1.25}
                />
              );
            })}
            {sideLabel && (
              <text x={px(cx0)} y={11} textAnchor="middle" style={{ ...svgText, fontSize: 10 }}>
                {sideLabel}
              </text>
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
