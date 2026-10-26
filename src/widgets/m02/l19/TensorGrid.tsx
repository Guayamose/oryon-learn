/*
  Dibujo de un tensor pequeño (orden 0 a 4) como rejilla de celdas numeradas, con etiquetas de ejes.
  Orden 2: matriz (primer eje hacia abajo, segundo hacia la derecha). Orden 3: un panel por valor del primer eje.
  Orden 4: rejilla de paneles (primer eje en filas de paneles, segundo en columnas).
  Lo usan el visualizador de einsum y el de reshape/permute.
*/
import type { ReactNode } from 'react';
import { prod, rowMajorStrides } from './lib';

export interface CellLook {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
  text?: string;
  textColor?: string;
  bold?: boolean;
  opacity?: number;
  title?: string;
}

export interface TensorGridProps {
  shape: number[];
  /** letras de los ejes (una por eje) para las etiquetas; opcional */
  axes?: string[];
  cell: number;
  look: (flat: number, idx: number[]) => CellLook;
  onCell?: (flat: number, idx: number[]) => void;
  onHover?: (flat: number | null) => void;
  /** nombre que se dibuja encima */
  title?: ReactNode;
  ariaLabel: string;
}

const PANEL_GAP = 10;
const LABEL = 15;

/** Medidas de la rejilla (para que el llamador pueda decidir el tamaño de celda). */
export function gridSize(shape: number[], cell: number, withAxes = true) {
  const r = shape.length;
  const lab = withAxes ? LABEL : 0;
  const panelRows = r >= 2 ? shape[r - 2] : 1;
  const panelCols = r >= 1 ? shape[r - 1] : 1;
  const nPanelsX = r === 3 ? shape[0] : r === 4 ? shape[1] : 1;
  const nPanelsY = r === 4 ? shape[0] : 1;
  const extraTop = r >= 3 ? 13 : 0;
  const extraLeft = r === 4 ? 30 : 0;
  const pw = panelCols * cell;
  const ph = panelRows * cell;
  const w = extraLeft + lab + nPanelsX * pw + (nPanelsX - 1) * PANEL_GAP + 2;
  const h = lab + nPanelsY * (ph + extraTop) + (nPanelsY - 1) * PANEL_GAP + 2;
  return { w, h, pw, ph, nPanelsX, nPanelsY, panelRows, panelCols, extraTop, extraLeft, lab };
}

export function TensorGrid({ shape, axes, cell, look, onCell, onHover, title, ariaLabel }: TensorGridProps) {
  const r = shape.length;
  const withAxes = !!axes && r > 0;
  const g = gridSize(shape, cell, withAxes);
  const strides = rowMajorStrides(shape);
  const n = prod(shape);
  const fs = cell >= 26 ? 11.5 : cell >= 20 ? 10.5 : 9;
  const cells: ReactNode[] = [];
  const panelLabels: ReactNode[] = [];
  for (let flat = 0; flat < n; flat++) {
    const idx = strides.map((s, k) => Math.floor(flat / s) % shape[k]);
    const row = r >= 2 ? idx[r - 2] : 0;
    const col = r >= 1 ? idx[r - 1] : 0;
    const px = r === 3 ? idx[0] : r === 4 ? idx[1] : 0;
    const py = r === 4 ? idx[0] : 0;
    const x0 = g.extraLeft + g.lab + px * (g.pw + PANEL_GAP);
    const y0 = g.lab + py * (g.ph + g.extraTop + PANEL_GAP) + g.extraTop;
    const x = Math.round((x0 + col * cell + 1) * 100) / 100;
    const y = Math.round((y0 + row * cell + 1) * 100) / 100;
    const L = look(flat, idx);
    cells.push(
      <g
        key={flat}
        opacity={L.opacity ?? 1}
        onClick={onCell ? () => onCell(flat, idx) : undefined}
        onPointerEnter={onHover ? () => onHover(flat) : undefined}
        onPointerLeave={onHover ? () => onHover(null) : undefined}
        style={{ cursor: onCell ? 'pointer' : undefined }}
      >
        <rect
          x={x + 0.5}
          y={y + 0.5}
          width={cell - 2}
          height={cell - 2}
          rx={3}
          fill={L.fill ?? 'var(--surface)'}
          stroke={L.stroke ?? 'var(--line-strong)'}
          strokeWidth={L.strokeWidth ?? 1}
          strokeDasharray={L.dashed ? '3 2' : undefined}
        />
        {L.text !== undefined && (
          <text
            x={x + cell / 2 - 0.5}
            y={y + cell / 2 + fs * 0.35}
            textAnchor="middle"
            fontSize={fs}
            fontFamily="var(--font-mono)"
            fontWeight={L.bold ? 700 : 500}
            fill={L.textColor ?? 'var(--ink)'}
            style={{ pointerEvents: 'none' }}
          >
            {L.text}
          </text>
        )}
        {L.title && <title>{L.title}</title>}
      </g>,
    );
  }
  // etiquetas de panel
  if (r >= 3 && axes) {
    for (let px = 0; px < g.nPanelsX; px++)
      for (let py = 0; py < g.nPanelsY; py++) {
        const x0 = g.extraLeft + g.lab + px * (g.pw + PANEL_GAP);
        const y0 = g.lab + py * (g.ph + g.extraTop + PANEL_GAP);
        const txt = r === 3 ? `${axes[0]}=${px}` : `${axes[1]}=${px}`;
        if (r === 3 || py === 0)
          panelLabels.push(
            <text key={`p${px}-${py}`} x={x0 + g.pw / 2} y={y0 + 9} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
              {txt}
            </text>,
          );
        if (r === 4 && px === 0)
          panelLabels.push(
            <text key={`q${py}`} x={0} y={y0 + g.extraTop + g.ph / 2 + 3} textAnchor="start" fontSize={9.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
              {`${axes[0]}=${py}`}
            </text>,
          );
      }
  }
  // flechas de ejes de fila y columna
  const axisMarks: ReactNode[] = [];
  if (withAxes && axes) {
    const colAxis = axes[r - 1];
    const x0 = g.extraLeft + g.lab;
    axisMarks.push(
      <text key="ca" x={x0 + 1} y={10} fontSize={10} fill="var(--ink-2)" fontFamily="var(--font-mono)" fontWeight={600}>
        {`${colAxis} →`}
      </text>,
    );
    if (r >= 2) {
      const rowAxis = axes[r - 2];
      const y0 = g.lab + g.extraTop + 4;
      axisMarks.push(
        <text key="ra" x={g.extraLeft + 2} y={y0 + 8} fontSize={10} fill="var(--ink-2)" fontFamily="var(--font-mono)" fontWeight={600}>
          {rowAxis}
        </text>,
        <text key="rb" x={g.extraLeft + 2} y={y0 + 19} fontSize={10} fill="var(--ink-2)" fontFamily="var(--font-mono)">
          ↓
        </text>,
      );
    }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0 }}>
      {title && <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-sans)', lineHeight: 1.2 }}>{title}</div>}
      <svg width={g.w} height={g.h} role="img" aria-label={ariaLabel} style={{ display: 'block', overflow: 'visible', maxWidth: '100%' }}>
        {axisMarks}
        {panelLabels}
        {cells}
      </svg>
    </div>
  );
}
