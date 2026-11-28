import { useRef, useState, type CSSProperties } from 'react';
import styles from './kit.module.css';
import { fmt } from './math';
import { useWidgetLocale } from './locale';

export interface MatrixInputProps {
  value: number[][];
  onChange?: (m: number[][]) => void;
  /** color por columna (por ejemplo, el de los vectores columna de la matriz) */
  columnColors?: (string | undefined)[];
  step?: number;
  min?: number;
  max?: number;
  digits?: number;
  /** nombre accesible (por ejemplo "A") */
  name?: string;
}

/**
 * Matriz editable: cada celda se puede escribir o "arrastrar" horizontalmente para cambiar su valor
 * (como los números de Bret Victor). Sin onChange es de solo lectura.
 */
export function MatrixInput({ value, onChange, columnColors, step = 0.1, min = -10, max = 10, digits = 2, name }: MatrixInputProps) {
  const locale = useWidgetLocale();
  const matrixName = name ?? (locale === 'en' ? 'matrix' : 'matriz');
  const cols = value[0]?.length ?? 0;
  return (
    <div className={styles.matrix} role="group" aria-label={matrixName}>
      <span className={styles.bracket} data-side="l" />
      <div className={styles.matrixGrid} style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>
        {value.map((row, i) =>
          row.map((v, j) =>
            onChange ? (
              <ScrubCell
                key={`${i}-${j}`}
                value={v}
                color={columnColors?.[j]}
                step={step}
                min={min}
                max={max}
                digits={digits}
                label={`${matrixName}[${i + 1},${j + 1}]`}
                onChange={(nv) => {
                  const next = value.map((r) => [...r]);
                  next[i][j] = nv;
                  onChange(next);
                }}
              />
            ) : (
              <span key={`${i}-${j}`} className={styles.cell} style={columnColors?.[j] ? ({ '--col': columnColors[j] } as CSSProperties) : undefined}>
                {fmt(v, digits)}
              </span>
            ),
          ),
        )}
      </div>
      <span className={styles.bracket} data-side="r" />
    </div>
  );
}

function ScrubCell({ value, onChange, color, step, min, max, digits, label }: { value: number; onChange: (v: number) => void; color?: string; step: number; min: number; max: number; digits: number; label: string }) {
  const [text, setText] = useState<string | null>(null);
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null);
  const clampV = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  return (
    <input
      className={styles.cell}
      style={color ? ({ '--col': color } as CSSProperties) : undefined}
      aria-label={label}
      inputMode="decimal"
      value={text ?? fmt(value, digits).replace('−', '-')}
      onPointerDown={(e) => {
        if (document.activeElement === e.currentTarget) return;
        drag.current = { x: e.clientX, v: value, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (Math.abs(dx) > 3) d.moved = true;
        if (d.moved) onChange(clampV(d.v + Math.round(dx / 6) * step));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (d && !d.moved) e.currentTarget.focus();
        else e.currentTarget.blur();
      }}
      onFocus={(e) => {
        setText(fmt(value, digits).replace('−', '-'));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        setText(e.target.value);
        const v = Number(e.target.value.replace(',', '.'));
        if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
      }}
      onBlur={() => setText(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(clampV(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)));
          setText(null);
        } else if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

/** Matriz en LaTeX con un número fijo de decimales (para LiveTex y lecturas). */
export function texMatrix(m: number[][], digits = 2, env: 'bmatrix' | 'pmatrix' = 'bmatrix'): string {
  const f = (v: number) => {
    const s = Math.abs(v) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : v.toFixed(digits);
    return s;
  };
  return `\\begin{${env}} ${m.map((r) => r.map(f).join(' & ')).join(' \\\\ ')} \\end{${env}}`;
}

/** Vector columna en LaTeX. */
export function texVector(v: number[], digits = 2): string {
  return texMatrix(v.map((x) => [x]), digits);
}
