import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, Readout, Segment, Segmented, Slider, Widget, num, pct, r2, usePlot, type Vec2 } from '@/widgets/kit';

type Matrix = number[][];
type Variable = 'X' | 'Y' | 'Z';
const NAMES: Variable[] = ['X', 'Y', 'Z'];
const COLORS = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-8)'];
const A: Matrix = [[0.5, 0.2, 0], [0.1, 0.4, 0.1], [0, 0.1, 0.3]];
const MAX_H = 16;
const INITIAL_ORDER = [2, 1, 0];

function covariance(rho: number): Matrix {
  return Array.from({ length: 3 }, (_, i) => Array.from({ length: 3 }, (_, j) => i === j ? 1 : rho));
}

/** Cholesky en el orden elegido y vuelta a las etiquetas originales en filas y columnas. */
function impact(rho: number, order: number[]): Matrix {
  const sigma = covariance(rho);
  const L = Array.from({ length: 3 }, () => Array(3).fill(0));
  for (let i = 0; i < 3; i++) for (let j = 0; j <= i; j++) {
    let value = sigma[order[i]][order[j]];
    for (let k = 0; k < j; k++) value -= L[i][k] * L[j][k];
    L[i][j] = i === j ? Math.sqrt(value) : value / L[j][j];
  }
  const B = Array.from({ length: 3 }, () => Array(3).fill(0));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) B[order[i]][order[j]] = L[i][j];
  return B;
}

function multiply(left: Matrix, right: Matrix): Matrix {
  return Array.from({ length: 3 }, (_, i) => Array.from({ length: 3 }, (_, j) =>
    left[i].reduce((sum, value, k) => sum + value * right[k][j], 0)));
}

/** Ψ₀=B y Ψₕ=AΨₕ₋₁; FEVD(H) usa h=0,...,H−1. */
function responses(B: Matrix): Matrix[] {
  const result = [B];
  for (let h = 1; h <= MAX_H; h++) result.push(multiply(A, result[h - 1]));
  return result;
}

function fevd(psi: Matrix[], horizon: number): Matrix {
  const contributions = Array.from({ length: 3 }, () => Array(3).fill(0));
  for (let h = 0; h < horizon; h++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) contributions[i][j] += psi[h][i][j] ** 2;
  return contributions.map((row) => {
    const total = row.reduce((sum, value) => sum + value, 0);
    return row.map((value) => value / total);
  });
}

function ChartLabels({ low, high, labelY }: { low: number; high: number; labelY: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[0, 4, 8, 12, 16].map((h) => <text key={h} x={r2(sx(h))} y={r2(sy(labelY))} textAnchor="middle">{h}</text>)}
    {[low, (low + high) / 2, high].map((y, i) => <text key={i} x={r2(sx(0) - 5)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, 2)}</text>)}
  </g>;
}

/** Compara identificaciones recursivas y sus IRF y FEVD en un VAR poblacional. */
export default function IrfOrdering({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [order, setOrder] = useState<number[]>(INITIAL_ORDER);
  const [rhoTenths, setRhoTenths] = useState(6);
  const [response, setResponse] = useState<Variable>('X');
  const [shock, setShock] = useState<Variable>('Y');
  const [horizon, setHorizon] = useState(8);
  const rho = rhoTenths / 10;
  const reference = useMemo(() => responses(impact(rho, [0, 1, 2])), [rho]);
  const current = useMemo(() => responses(impact(rho, order)), [rho, order]);
  const currentFevd = useMemo(() => fevd(current, horizon), [current, horizon]);
  const referenceFevd = useMemo(() => fevd(reference, horizon), [reference, horizon]);
  const ri = NAMES.indexOf(response); const sj = NAMES.indexOf(shock);
  const series = (psi: Matrix[]): Vec2[] => psi.map((matrix, h) => [h, matrix[ri][sj]]);
  const chosen = series(current); const baseline = series(reference);
  const all = [...chosen, ...baseline].map((point) => point[1]);
  const low = Math.min(0, ...all); const high = Math.max(0, ...all);
  const pad = Math.max(0.08, (high - low) * 0.15);
  const maxIrfDiff = Math.max(...current.flatMap((matrix, h) => matrix.flatMap((row, i) => row.map((value, j) => Math.abs(value - reference[h][i][j])))));
  const maxFevdDiff = Math.max(...currentFevd.flatMap((row, i) => row.map((value, j) => Math.abs(value - referenceFevd[i][j]))));
  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= 3 || to >= 3) return;
    setOrder((previous) => { const next = [...previous]; const [item] = next.splice(from, 1); next.splice(to, 0, item); return next; });
  };
  const orderText = order.map((i) => NAMES[i]).join(' → ');
  return <Widget locale={locale} layout="bottom" hint={tr("Reordena las variables y compara la respuesta y la atribución de varianza; después pon ρ = 0.")} onReset={() => { setOrder([...INITIAL_ORDER]); setRhoTenths(6); setResponse('X'); setShock('Y'); setHorizon(8); }} controls={<>
    <Slider label={tr("Correlación entre innovaciones ρ")} value={rhoTenths} min={0} max={9} step={1} onChange={setRhoTenths} format={(value) => num(value / 10, 1)} />
    <Segmented label={tr("Variable respuesta")} value={response} onChange={setResponse} options={NAMES.map((value) => ({ value, label: value }))} />
    <Segmented label={tr("Choque identificado con")} value={shock} onChange={setShock} options={NAMES.map((value) => ({ value, label: value }))} />
    <Slider label={tr("Horizonte FEVD H")} value={horizon} min={1} max={12} step={1} onChange={setHorizon} />
  </>} readouts={<>
    <Readout label={tr("Orden actual")} value={orderText} />
    <Readout label={`FEVD ${response}${en ? " by shock " : " por choque "}${shock}`} value={pct(currentFevd[ri][sj], 1)} />
    <Readout label={tr("FEVD de referencia X → Y → Z")} value={pct(referenceFevd[ri][sj], 1)} />
    <Readout label={tr("Máximo cambio de IRF, h = 0 a 16")} value={num(maxIrfDiff, 3)} />
    <Readout label={tr("Máximo cambio de FEVD")} value={pct(maxFevdDiff, 1)} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.3rem 0.4rem' }}>
      {"\n      "}{tr("Respuesta de")}{" "}{response} {" "}{tr("a un choque de desviación estándar unitaria asociado a")}{" "}{shock}{""}{tr(". La línea discontinua usa siempre el orden de referencia X → Y → Z.")}{"\n    "}</p>
    <Plot x={[-2.5, MAX_H + 0.5]} y={[low - 2 * pad, high + pad]} equal={false} height={230} grid="major" axes={false} margin={{ left: 8, right: 12, top: 8, bottom: 8 }} ariaLabel={`${en ? "Response of " : "Respuesta de "}${response}${en ? " to shock in " : " al choque de "}${shock}`}>
      <ChartLabels low={low} high={high} labelY={low - 1.2 * pad} />
      <Segment from={[0, 0]} to={[MAX_H, 0]} color="var(--ink-2)" width={1} />
      <Curve points={baseline} color="var(--ink-2)" width={2.3} dashed />
      <Curve points={chosen} color="var(--viz-1)" width={2.1} />
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Horizonte h, con h = 0 en el impacto")}{""}</div>
    <Legend items={[{ label: `${en ? "Order " : "Orden "}${orderText}`, color: 'var(--viz-1)' }, { label: tr("Referencia X → Y → Z"), color: 'var(--ink-2)', kind: 'dash' }]} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1rem' }}>
      <section style={{ minWidth: 0 }} aria-label={tr("Orden de Cholesky")}>
        <p style={{ color: 'var(--ink)', fontWeight: 600, fontSize: 'var(--text-sm)', margin: '0.4rem 0' }}>{""}{tr("Orden de Cholesky: arrastra o usa las flechas")}{""}</p>
        {order.map((variable, position) => <div key={variable} draggable onDragStart={(event) => { event.dataTransfer.setData('text/plain', String(position)); event.dataTransfer.effectAllowed = 'move'; }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const raw = event.dataTransfer.getData('text/plain'); if (!/^[0-2]$/.test(raw)) return; move(Number(raw), position); }} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.3rem 0.45rem', border: '1px solid var(--line)', borderRadius: '0.35rem', marginBottom: '0.25rem', color: 'var(--ink)', background: 'var(--surface)' }}>
          <span aria-hidden="true" style={{ color: 'var(--ink-2)' }}>⋮⋮</span>
          <span style={{ flex: 1, fontSize: 'var(--text-sm)' }}>{position + 1}. {NAMES[variable]}</span>
          <button type="button" disabled={position === 0} onClick={() => move(position, position - 1)} aria-label={`${en ? "Move up " : "Subir "}${NAMES[variable]}`} style={{ cursor: position === 0 ? 'default' : 'pointer', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: '0.25rem', minWidth: '2rem', minHeight: '2rem' }}>↑</button>
          <button type="button" disabled={position === 2} onClick={() => move(position, position + 1)} aria-label={`${en ? "Move down " : "Bajar "}${NAMES[variable]}`} style={{ cursor: position === 2 ? 'default' : 'pointer', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: '0.25rem', minWidth: '2rem', minHeight: '2rem' }}>↓</button>
        </div>)}
      </section>
      <section style={{ minWidth: 0 }} aria-label={`${en ? "Variance decomposition at " : "Descomposición de varianza a "}${horizon}${en ? " steps" : " pasos"}`}>
        <p style={{ color: 'var(--ink)', fontWeight: 600, fontSize: 'var(--text-sm)', margin: '0.4rem 0' }}>{""}{tr("FEVD: proporción por choque a H =")}{" "}{horizon}</p>
        {currentFevd.map((row, i) => <div key={i} style={{ marginBottom: '0.45rem' }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{NAMES[i]}: {row.map((value, j) => `${NAMES[j]} ${pct(value, 1)}`).join(' · ')}</div>
          <div role="img" aria-label={`${NAMES[i]}: ${row.map((value, j) => `${NAMES[j]} ${pct(value, 1)}`).join(', ')}`} style={{ display: 'flex', height: '0.75rem', borderRadius: '0.2rem', overflow: 'hidden', marginTop: '0.15rem' }}>
            {row.map((value, j) => <div key={j} style={{ width: `${r2(100 * value)}%`, background: COLORS[j] }} />)}
          </div>
        </div>)}
        <Legend items={NAMES.map((name, i) => ({ label: `${en ? "Shock " : "Choque "}${name}`, color: COLORS[i], kind: 'area' as const }))} />
      </section>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("Modelo poblacional: (Xₜ,Yₜ,Zₜ)ᵀ = A(Xₜ₋₁,Yₜ₋₁,Zₜ₋₁)ᵀ + uₜ, con A de filas (0.5, 0.2, 0), (0.1, 0.4, 0.1) y (0, 0.1, 0.3). Las innovaciones tienen varianza 1 y correlación común ρ. El radio espectral de A es aproximadamente 0.6115; el VAR es estable. La matriz de covarianza es definida positiva en todo el rango disponible.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Para el orden elegido se factoriza la covarianza permutada como LLᵀ y se devuelven filas y columnas a las etiquetas originales. Si B es esa matriz de impacto, las respuestas son AʰB. La FEVD divide la suma de cuadrados de cada columna para h = 0,…,H−1 por la suma de todas las columnas: cada fila suma 100 % antes del redondeo. Si ρ = 0, ambos órdenes producen las mismas respuestas y atribuciones.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Al reordenar cambia la restricción contemporánea y, con ella, la definición del choque identificado con cada variable; no hay garantía de que represente la misma intervención. Son cálculos exactos del modelo especificado, sin bandas de estimación: una ordenación de Cholesky por sí sola no demuestra causalidad estructural.")}{"\n    "}</p>
  </Widget>;
}
