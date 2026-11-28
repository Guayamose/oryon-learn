import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { clamp, fx, panelTitle, r2, svgHalo, svgText, useNarrow, useWidth } from './lib';

/*
  Interactivo 3 de m04-l07: cuando el orden de suma importa.
  Pregunta: ¿cuándo se puede intercambiar el orden de una suma (o integral) doble?
  La matriz infinita con a_ii = 1 y a_{i,i+1} = −1 (con un decaimiento opcional ρ^(i+j)) se suma por filas, por columnas o por
  bloques N×N. Con ρ = 1 las filas suman 0 cada una (total 0) y las columnas suman 1, 0, 0, ... (total 1): dos respuestas. Con valores absolutos
  todo diverge (Σ|a_ij| = ∞), y la hipótesis de Fubini falla. Con ρ < 1, Σ|a_ij| = ρ²/(1 − ρ) es finita y los dos órdenes
  coinciden en ρ²/(1 + ρ), que tiende a 1/2 (la media de 0 y 1) cuando ρ sube hacia 1.
*/

const K = 10;
type Order = 'rows' | 'cols' | 'block';
const COL: Record<Order, string> = { rows: 'var(--viz-2)', cols: 'var(--viz-3)', block: 'var(--viz-7)' };
const NAME: Record<Order, string> = { rows: 'filas enteras primero', cols: 'columnas enteras primero', block: 'bloques N × N' };

/** a_ij con i, j desde 1 (valor con signo o absoluto, con decaimiento ρ^(i+j)). */
const entry = (i: number, j: number, rho: number, abs: boolean) => {
  const base = i === j ? 1 : j === i + 1 ? -1 : 0;
  const v = base * rho ** (i + j);
  return abs ? Math.abs(v) : v;
};
/** suma exacta de la fila entera i (serie infinita) */
const rowSum = (i: number, rho: number, abs: boolean) => (abs ? rho ** (2 * i) * (1 + rho) : rho ** (2 * i) * (1 - rho));
/** suma exacta de la columna entera j */
const colSum = (j: number, rho: number, abs: boolean) => (j === 1 ? rho ** 2 : abs ? rho ** (2 * j - 1) * (1 + rho) : -(rho ** (2 * j - 1)) * (1 - rho));

function partialTotal(order: Order, n: number, rho: number, abs: boolean): number {
  let s = 0;
  if (order === 'rows') for (let i = 1; i <= n; i++) s += rowSum(i, rho, abs);
  else if (order === 'cols') for (let j = 1; j <= n; j++) s += colSum(j, rho, abs);
  else for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) s += entry(i, j, rho, abs);
  return s;
}

export default function FubiniOrder({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [order, setOrder] = useState<Order>('rows');
  const [abs, setAbs] = useState<'val' | 'abs'>('val');
  const [n, setN] = useState(4);
  const [rho, setRho] = useState(1);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640, 280);
  const isAbs = abs === 'abs';
  const exact = rho >= 0.9999;

  const colW = narrow ? W : Math.max(220, (W - 16) / 2);
  const cell = clamp((colW - 66) / K, 20, 38);
  const mx = 6;
  const my = 22;
  const wM = mx + cell * K + 58;
  const hM = my + cell * K + 36;
  const showVal = cell >= 27;

  /* ------------------------- límites de las sumas iteradas ------------------------- */
  const limRows = exact ? (isAbs ? Infinity : 0) : isAbs ? rho ** 2 / (1 - rho) : rho ** 2 / (1 + rho);
  const limCols = exact ? (isAbs ? Infinity : 1) : isAbs ? rho ** 2 / (1 - rho) : rho ** 2 / (1 + rho);
  const absTotal = exact ? Infinity : rho ** 2 / (1 - rho);
  const tRows = partialTotal('rows', n, rho, isAbs);
  const tCols = partialTotal('cols', n, rho, isAbs);
  const tBlock = partialTotal('block', n, rho, isAbs);

  const status = (() => {
    if (exact && !isAbs) return { tone: 'warn' as const, text: (en ? "Summing by rows gives $0$ (each row sums to $0$), by columns $1$ (only the first column contributes), and by $N \\times N$ blocks $1$. The double sum is not well-defined: order cannot be exchanged." : 'Sumando por filas sale $0$ (cada fila suma $0$), por columnas sale $1$ (solo la primera columna suma algo) y por bloques $N \\times N$ sale $1$. La suma doble no está bien definida: no se puede intercambiar el orden.') };
    if (exact && isAbs) return { tone: 'info' as const, text: (en ? "With absolute values every order gives $+\\infty$ (Tonelli: for nonnegative terms order does not matter, even if the result is infinite). Since $\\sum \\abs{a_{ij}} = \\infty$, the function is not integrable and Fubini does not apply." : 'Con valores absolutos todos los órdenes dan $+\\infty$ (Tonelli: con términos no negativos el orden no importa, aunque el resultado sea infinito). Como $\\sum \\abs{a_{ij}} = \\infty$, la función no es integrable y Fubini no se aplica.') };
    if (!isAbs) return { tone: 'good' as const, text: (en ? `Now $\\sum \\abs{a_{ij}} = \\rho^2/(1 - \\rho) = ${fx(absTotal, 2)}$ is finite, Fubini applies and rows and columns give the same result: $\\rho^2/(1 + \\rho) = ${fx(limRows, 4)}$. As $\\rho \\to 1$ they tend to $1/2$, not $0$ or $1$.` : `Ahora $\\sum \\abs{a_{ij}} = \\rho^2/(1 - \\rho) = ${fx(absTotal, 2)}$ es finita, Fubini se aplica y filas y columnas dan lo mismo: $\\rho^2/(1 + \\rho) = ${fx(limRows, 4)}$. Con $\\rho \\to 1$ tienden a $1/2$, no a $0$ ni a $1$.`) };
    return { tone: 'good' as const, text: (en ? `With absolute values the sum is finite, $\\rho^2/(1 - \\rho) = ${fx(absTotal, 2)}$, and does not depend on order. This is what Fubini requires: integrability of $\\abs{a}$.` : `Con valores absolutos la suma es finita, $\\rho^2/(1 - \\rho) = ${fx(absTotal, 2)}$, y no depende del orden. Eso es lo que exige Fubini: integrabilidad de $\\abs{a}$.`) };
  })();

  /* ------------------------- gráfico de totales parciales ------------------------- */
  const ns = Array.from({ length: K }, (_, k) => k + 1);
  const series: Record<Order, number[]> = {
    rows: ns.map((m) => partialTotal('rows', m, rho, isAbs)),
    cols: ns.map((m) => partialTotal('cols', m, rho, isAbs)),
    block: ns.map((m) => partialTotal('block', m, rho, isAbs)),
  };
  const all = [...series.rows, ...series.cols, ...series.block];
  const yMax = Math.max(1.2, ...all) * 1.05;
  const yMin = Math.min(-0.2, ...all);
  const cW = Math.max(220, colW);
  const cH = narrow ? 200 : Math.max(220, hM - 6);
  const m = { l: 36, r: 12, t: 14, b: 30 };
  const px = (k: number) => m.l + ((k - 1) / (K - 1)) * (cW - m.l - m.r);
  const py = (v: number) => m.t + (1 - (v - yMin) / (yMax - yMin)) * (cH - m.t - m.b);
  const tickStep = yMax - yMin > 12 ? 5 : yMax - yMin > 4 ? 2 : yMax - yMin > 2 ? 1 : 0.5;
  const ticks: number[] = [];
  for (let v = Math.ceil(yMin / tickStep) * tickStep; v <= yMax; v += tickStep) ticks.push(Math.round(v * 100) / 100);

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setOrder('rows');
        setAbs('val');
        setN(4);
        setRho(1);
      }}
      hint={en ? "Change summation order with fixed $N$ and compare totals. Enable $\\abs{a_{ij}}$. Then lower $\\rho$ below 1: when do the two sums agree?" : "Cambia el orden de suma con $N$ fijo y compara los totales. Activa $\\abs{a_{ij}}$. Después baja $\\rho$ por debajo de 1: ¿cuándo coinciden las dos sumas?"}
      controls={
        <>
          <Segmented<Order>
            label={en ? "Summation order" : "Orden de suma"}
            value={order}
            onChange={setOrder}
            options={[
              { value: 'rows', label: (en ? "by rows" : 'por filas') },
              { value: 'cols', label: (en ? "by columns" : 'por columnas') },
              { value: 'block', label: (en ? "by blocks" : 'por bloques') },
            ]}
          />
          <Segmented<'val' | 'abs'>
            label={en ? "What is summed" : "Qué se suma"}
            value={abs}
            onChange={setAbs}
            options={[
              { value: 'val', label: '$a_{ij}$' },
              { value: 'abs', label: '$\\abs{a_{ij}}$' },
            ]}
          />
          <Slider label={en ? "Number of rows or columns, $N$" : "Cuántas filas o columnas, $N$"} value={n} min={1} max={K} step={1} onChange={setN} format={(v) => String(v)} color={COL[order]} />
          <Slider label={en ? "Decay $\\rho$ (at $\\rho = 1$, the original matrix)" : "Decaimiento $\\rho$ (en $\\rho = 1$, la matriz original)"} value={rho} min={0.5} max={1} step={0.01} onChange={setRho} format={(v) => fx(v, 2)} color="var(--viz-5)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Sum of all row sums" : "Suma de todas las sumas por filas"} value={fx(limRows, 3)} color={COL.rows} emphasis />
          <Readout label={en ? "Sum of all column sums" : "Suma de todas las sumas por columnas"} value={fx(limCols, 3)} color={COL.cols} emphasis />
          <Readout label="$\sum_{i,j} \abs{a_{ij}}$" value={fx(absTotal, 3)} />
          <Readout label={(en ? `Partial total with $N = ${n}$ (${en ? ({ rows: 'whole rows first', cols: 'whole columns first', block: 'N × N blocks' } as Record<Order, string>)[order] : NAME[order]})` : `Total parcial con $N = ${n}$ (${NAME[order]})`)} value={fx(order === 'rows' ? tRows : order === 'cols' ? tCols : tBlock, 3)} color={COL[order]} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.4rem 0.8rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(en ? `The matrix $a_{ij}$ (first ${K} rows and columns of infinitely many)` : `La matriz $a_{ij}$ (primeras ${K} filas y columnas de infinitas)`)} />
          </div>
          <svg width="100%" viewBox={`0 0 ${r2(wM)} ${r2(hM)}`} role="img" aria-label={en ? "Infinite matrix with ones on the diagonal and minus ones above, with row and column sums" : "Matriz infinita con unos en la diagonal y menos unos encima, con las sumas de cada fila y de cada columna"} style={{ display: 'block', maxWidth: 430, margin: '0 auto' }}>
            <text x={mx} y={13} style={{ ...svgText, fontSize: 10.5, fill: 'var(--ink-3)' }}>
              columnas j = 1, 2, 3 …
            </text>
            {/* celdas */}
            {ns.map((i) =>
              ns.map((j) => {
                const v = entry(i, j, rho, isAbs);
                const nz = Math.abs(v) > 1e-12;
                const sgn = i === j ? 1 : -1;
                const inRows = order === 'rows' && i <= n;
                const inCols = order === 'cols' && j <= n;
                const inBlock = order === 'block' && i <= n && j <= n;
                const on = inRows || inCols || inBlock;
                const x = mx + (j - 1) * cell;
                const y = my + (i - 1) * cell;
                return (
                  <g key={`${i}-${j}`}>
                    <rect x={r2(x + 1)} y={r2(y + 1)} width={r2(cell - 2)} height={r2(cell - 2)} rx={3} fill={nz ? (isAbs || sgn > 0 ? 'var(--viz-1)' : 'var(--viz-8)') : 'var(--surface)'} fillOpacity={nz ? 0.18 + 0.6 * Math.min(1, Math.abs(v)) : 1} stroke={on ? COL[order] : 'var(--viz-grid)'} strokeWidth={on ? 1.6 : 1} />
                    {nz && showVal && (
                      <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 4)} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fontWeight: 700, fill: 'var(--ink)' }}>
                        {rho >= 0.9999 ? (isAbs ? '1' : v > 0 ? '1' : '−1') : fx(v, 2)}
                      </text>
                    )}
                    {nz && !showVal && rho >= 0.9999 && (
                      <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 3.5)} textAnchor="middle" style={{ ...svgText, fontSize: 10, fontWeight: 700, fill: 'var(--ink)' }}>
                        {isAbs ? '1' : v > 0 ? '+' : '−'}
                      </text>
                    )}
                  </g>
                );
              }),
            )}
            {/* sumas de filas (serie infinita) */}
            {ns.map((i) => (
              <text key={`rs${i}`} x={r2(mx + K * cell + 6)} y={r2(my + (i - 1) * cell + cell / 2 + 4)} style={{ ...svgText, fontSize: 10.5, fontWeight: 700, fill: order === 'rows' && i <= n ? COL.rows : 'var(--ink-3)' }}>
                {`= ${fx(rowSum(i, rho, isAbs), rho >= 0.9999 ? 0 : 2)}`}
              </text>
            ))}
            {/* sumas de columnas */}
            {ns.map((j) => (
              <text key={`cs${j}`} x={r2(mx + (j - 1) * cell + cell / 2)} y={r2(my + K * cell + 14)} textAnchor="middle" style={{ ...svgText, fontSize: rho >= 0.9999 ? 10.5 : 9.5, fontWeight: 700, fill: order === 'cols' && j <= n ? COL.cols : 'var(--ink-3)' }}>
                {fx(colSum(j, rho, isAbs), rho >= 0.9999 ? 0 : 2).replace(/^0\./, '.').replace(/^−0\./, '−.')}
              </text>
            ))}
            <text x={r2(wM - 2)} y={r2(my - 8)} textAnchor="end" style={{ ...svgText, fontSize: 10, fill: 'var(--ink-3)' }}>
              suma fila
            </text>
            <text x={mx} y={r2(my + K * cell + 29)} style={{ ...svgText, fontSize: 10, fill: 'var(--ink-3)' }}>{en ? "sum of the whole column (the series continues to infinity)" : "\n              suma de la columna entera (la serie continúa hasta el infinito)\n            "}</text>
            {/* marco de la región sumada */}
            {order === 'rows' && <rect x={mx} y={my} width={r2(K * cell + 52)} height={r2(n * cell)} rx={4} fill={COL.rows} fillOpacity={0.1} stroke={COL.rows} strokeWidth={2} strokeDasharray="5 3" />}
            {order === 'cols' && <rect x={mx} y={my} width={r2(n * cell)} height={r2(K * cell + 20)} rx={4} fill={COL.cols} fillOpacity={0.1} stroke={COL.cols} strokeWidth={2} strokeDasharray="5 3" />}
            {order === 'block' && <rect x={mx} y={my} width={r2(n * cell)} height={r2(n * cell)} rx={4} fill={COL.block} fillOpacity={0.12} stroke={COL.block} strokeWidth={2} />}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={isAbs ? (en ? "Partial total of $\\abs{a_{ij}}$ when summing the first $N$ rows or columns" : 'Total parcial de $\\abs{a_{ij}}$ al sumar las primeras $N$ filas o columnas') : (en ? "Partial total of $a_{ij}$ when summing the first $N$ rows or columns" : 'Total parcial de $a_{ij}$ al sumar las primeras $N$ filas o columnas')} />
          </div>
          <svg width="100%" viewBox={`0 0 ${r2(cW)} ${cH}`} role="img" aria-label={en ? "Partial totals by summation order" : "Totales parciales según el orden de suma"} style={{ display: 'block', maxWidth: 430, margin: '0 auto' }}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={m.l} x2={r2(cW - m.r)} y1={r2(py(v))} y2={r2(py(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
                <text x={m.l - 5} y={r2(py(v) + 4)} textAnchor="end" style={svgText}>
                  {fx(v, tickStep < 1 ? 1 : 0)}
                </text>
              </g>
            ))}
            {ns.map((k) => (
              <text key={k} x={r2(px(k))} y={cH - 12} textAnchor="middle" style={{ ...svgText, fill: k === n ? 'var(--ink)' : 'var(--ink-3)', fontWeight: k === n ? 700 : 400 }}>
                {k}
              </text>
            ))}
            <text x={r2((m.l + cW - m.r) / 2)} y={cH - 1} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fill: 'var(--ink-3)' }}>
              N
            </text>
            <line x1={r2(px(n))} x2={r2(px(n))} y1={m.t} y2={cH - m.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
            {(['rows', 'cols', 'block'] as Order[]).filter((o) => o !== order).concat([order]).map((o) => {
              // el orden elegido se dibuja encima; los bloques (punteados y más finos) dejan ver la línea que tapan
              const pts = series[o].map((v, k) => `${r2(px(k + 1))},${r2(py(v))}`).join(' ');
              const sel = o === order;
              return (
                <g key={o} opacity={sel ? 1 : 0.6}>
                  <polyline points={pts} fill="none" stroke={COL[o]} strokeWidth={sel ? 2.6 : o === 'block' ? 1.4 : 2.2} strokeLinejoin="round" strokeDasharray={o === 'block' ? '2 3' : undefined} />
                  {series[o].map((v, k) => (
                    <circle key={k} cx={r2(px(k + 1))} cy={r2(py(v))} r={k + 1 === n ? 5 : sel ? 3 : 2.4} fill={COL[o]} stroke="var(--viz-surface)" strokeWidth={1} />
                  ))}
                </g>
              );
            })}
            <text x={r2(px(n) + 6)} y={r2(py(series[order][n - 1]) - 8)} style={{ ...svgHalo, fontSize: 11, fontWeight: 700 }}>
              {fx(series[order][n - 1], 1)}
            </text>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "whole rows first" : 'filas enteras primero'), color: COL.rows, kind: 'line' },
          { label: (en ? "whole columns first" : 'columnas enteras primero'), color: COL.cols, kind: 'line' },
          { label: (en ? "$N \\times N$ blocks" : 'bloques $N \\times N$'), color: COL.block, kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
