import { useMemo, useState, type KeyboardEvent } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, SvgText, logScaleOf, logTicks125, panelTitle, pathOf } from './lib';
import GRID from './grid.json';

/*
  Interactivo 3 de m11-l17: tasa de aprendizaje, número de árboles y profundidad.
  Pregunta: ¿cómo se reparten el trabajo ν y M, qué aporta la profundidad y qué hace el submuestreo?
  Datos: salida real de GradientBoostingRegressor (scikit-learn 1.8.0 en Pyodide, como las celdas) sobre make_friedman1(noise=1, random_state=0):
  500 puntos de entrenamiento, 2000 de validación y 2000 de test, pérdida cuadrática, M ≤ 3000, rejilla
  ν ∈ {1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01} × profundidad ∈ {1, 2, 3, 5} × subsample ∈ {1, 0.5}, random_state=0.
  El código que lo genera está en la lección (bloque «Los datos de la rejilla») y una celda recalcula una fila.
  Se guardan los errores en 70 valores de M espaciados en escala logarítmica, y para cada ejecución el mínimo
  exacto de validación (M*), el test en M*, el mínimo de test y el primer M a menos del 2 % del mínimo.
*/

interface Run {
  sub: number;
  depth: number;
  nu: number;
  train: number[];
  val: number[];
  test: number[];
  bestM: number;
  bestVal: number;
  testAtBest: number;
  bestTestM: number;
  M2: number;
  bestTest: number;
}
const DATA = GRID as unknown as { nus: number[]; depths: number[]; subsamples: number[]; M: number[]; runs: Run[] };
const NUS = DATA.nus;
const MS = DATA.M;
const MMAX = MS[MS.length - 1];
const ISO = [10, 30, 100, 300];

const findRun = (depth: number, sub: number, nu: number) => DATA.runs.find((r) => r.depth === depth && r.sub === sub && r.nu === nu)!;
const nearestIdx = (M: number) => {
  let b = 0;
  for (let k = 1; k < MS.length; k++) if (Math.abs(Math.log(MS[k] / M)) < Math.abs(Math.log(MS[b] / M))) b = k;
  return b;
};

export default function ShrinkageGrid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [depthK, setDepthK] = useState('3');
  const [subK, setSubK] = useState('1');
  const [nuIdx, setNuIdx] = useState(3);
  const [mIdx, setMIdx] = useState(() => nearestIdx(460));
  const depth = Number(depthK);
  const sub = Number(subK);
  const nu = NUS[nuIdx];

  const rows = useMemo(() => NUS.map((v) => findRun(depth, sub, v)), [depth, sub]);
  const run = rows[nuIdx];
  const Msel = MS[mIdx];

  const W = Math.max(260, w);
  const mg = { l: 44, r: 10, t: 8, b: 36 };
  const H1 = narrow ? 240 : 260;
  const H2 = narrow ? 190 : 210;
  const x0 = mg.l;
  const x1 = W - mg.r;
  const sxM = logScaleOf(1, MMAX, x0, x1);
  const rowH = (H1 - mg.t - mg.b) / NUS.length;
  const rowY = (i: number) => mg.t + i * rowH;
  const colEdges = MS.map((Mv, k) => {
    const left = k === 0 ? 1 : Math.sqrt(MS[k - 1] * Mv);
    const right = k === MS.length - 1 ? MMAX : Math.sqrt(Mv * MS[k + 1]);
    return [sxM(left), sxM(right)] as [number, number];
  });
  // color relativo al mínimo del panel: oscuro = cerca del mejor modelo de esta profundidad y submuestreo
  const pmin = Math.min(...rows.map((r) => r.bestVal));
  const shade = (v: number) => {
    const t = Math.min(1, Math.max(0, Math.log(v / pmin) / Math.log(2)));
    return Math.round((0.04 + 0.92 * (1 - t) ** 1.6) * 1000) / 1000;
  };
  const mTicks = [1, 10, 100, 1000].map((v) => ({ v, label: String(v) }));

  const select = (i: number, k: number) => {
    setNuIdx(i);
    setMIdx(k);
  };
  const onKey = (e: KeyboardEvent<SVGElement>) => {
    if (e.key === 'ArrowLeft') setMIdx((k) => Math.max(0, k - 1));
    else if (e.key === 'ArrowRight') setMIdx((k) => Math.min(MS.length - 1, k + 1));
    else if (e.key === 'ArrowUp') setNuIdx((i) => Math.max(0, i - 1));
    else if (e.key === 'ArrowDown') setNuIdx((i) => Math.min(NUS.length - 1, i + 1));
    else return;
    e.preventDefault();
  };

  // panel inferior: curvas de la fila elegida
  // escala logarítmica: deja ver a la vez el error de entrenamiento, que baja hacia 0, y el valle de validación
  const eMax = 30;
  const eMin = 0.1; // el error de entrenamiento sigue bajando por debajo: se recorta
  const sy2 = logScaleOf(eMin, eMax, H2 - mg.b, mg.t);
  const sx2 = sxM;
  const curve = (arr: number[]) => pathOf(arr.map((v, k) => [sx2(MS[k]), sy2(Math.min(eMax, Math.max(eMin / 2, v)))]));

  const reset = () => {
    setDepthK('3');
    setSubK('1');
    setNuIdx(3);
    setMIdx(nearestIdx(460));
  };

  const vSel = run.val[mIdx];
  const tone = vSel <= run.bestVal * 1.02 ? 'good' : 'warn';
  const msg =
    vSel <= run.bestVal * 1.02
      ? (en ? `You are within 2% of this row’s validation minimum. Note $\\nu M = ${num(nu * Msel, 0)}$ and compare it with other good rows.` : `Estás a menos de un 2 % del mínimo de validación de esta fila. Fíjate en $\\nu M = ${num(nu * Msel, 0)}$ y compáralo con el de otras filas buenas.`)
      : Msel < run.bestM
        ? (en ? `More trees are needed: with $\\nu = ${nu}$ validation reaches its minimum at $M^\\star = ${run.bestM}$.` : `Faltan árboles: con $\\nu = ${nu}$ el mínimo de validación llega en $M^\\star = ${run.bestM}$.`)
        : (en ? `Too many trees: with $\\nu = ${nu}$ validation reached its minimum at $M^\\star = ${run.bestM}$ and error rises afterward (overfitting).` : `Sobran árboles: con $\\nu = ${nu}$ el mínimo de validación fue en $M^\\star = ${run.bestM}$ y desde ahí el error sube (sobreajuste).`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Click a heatmap cell (or use arrow keys) to choose $\\nu$ and $M$. Find the diagonal edge of the intense region and change depth and subsampling." : "Pulsa una casilla del mapa (o usa las flechas sobre él) para elegir $\\nu$ y $M$. Busca la frontera diagonal de la zona intensa y cambia la profundidad y el submuestreo."}
      controls={
        <>
          <Segmented label={en ? "Tree depth" : "Profundidad de los árboles"} value={depthK} onChange={setDepthK} options={DATA.depths.map((d) => ({ value: String(d), label: String(d) }))} />
          <Segmented label={en ? "Row subsampling" : "Submuestreo de filas"} value={subK} onChange={setSubK} options={[{ value: '1', label: en ? '1 (all)' : '1 (todas)' }, { value: '0.5', label: '0.5' }]} />
          <Slider label={en ? "Rate $\\nu$" : "Tasa $\\nu$"} value={nuIdx} min={0} max={NUS.length - 1} step={1} onChange={setNuIdx} format={(i) => String(NUS[i])} />
          <Slider label={en ? "Trees $M$" : "Árboles $M$"} value={mIdx} min={0} max={MS.length - 1} step={1} onChange={setMIdx} format={(k) => String(MS[k])} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Validation MSE at $(\\nu, M)$" : "ECM de validación en $(\\nu, M)$"} value={num(vSel, 3)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "$M^\\star$ (validation minimum) and $\\nu M^\\star$" : "$M^\\star$ (mínimo de validación) y $\\nu M^\\star$"} value={`${run.bestM} ${en ? 'and' : 'y'} ${num(nu * run.bestM, 0)}`} />
          <Readout label={en ? "First $M$ within 2% of minimum, and $\\nu M$" : "Primer $M$ a menos del 2 % del mínimo, y $\\nu M$"} value={`${run.M2} ${en ? 'and' : 'y'} ${num(nu * run.M2, 0)}`} />
          <Readout label={en ? "Validation MSE at $M^\\star$" : "ECM de validación en $M^\\star$"} value={num(run.bestVal, 3)} />
          <Readout label={en ? "Test MSE at $M^\\star$ (honest)" : "ECM de test en $M^\\star$ (honesto)"} value={num(run.testAtBest, 3)} color="var(--ink-2)" />
          <Readout label={en ? "Test minimum (chosen by inspecting test)" : "Mínimo de test (elegido mirando el test)"} value={`${num(run.bestTest, 3)} ${en ? 'at' : 'en'} M = ${run.bestTestM}`} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Validation MSE over grid $(\\nu, M)$; depth ${depth}, subsampling ${sub}. Circles: $M^\\star$ for each row; lines: $\\nu M$ constant` : `ECM de validación sobre la rejilla $(\\nu, M)$; profundidad ${depth}, submuestreo ${sub}. Círculos: $M^\\star$ de cada fila; líneas: $\\nu M$ constante`} />
        </div>
        <svg
          viewBox={`0 0 ${W} ${H1}`}
          width={W}
          height={H1}
          style={{ display: 'block', maxWidth: '100%', outline: 'none' }}
          role="img"
          aria-label={en ? "Validation error heatmap; use arrow keys to move" : "Mapa de calor del error de validación; flechas para moverse"}
          tabIndex={0}
          onKeyDown={onKey}
        >
          {rows.map((r, i) =>
            r.val.map((v, k) => (
              <rect
                key={`${i}-${k}`}
                x={colEdges[k][0]}
                y={Math.round(rowY(i) * 100) / 100}
                width={Math.max(0.5, Math.round((colEdges[k][1] - colEdges[k][0] + 0.4) * 100) / 100)}
                height={Math.round(rowH * 100) / 100}
                fill="var(--viz-1)"
                fillOpacity={shade(v)}
                onClick={() => select(i, k)}
                style={{ cursor: 'pointer' }}
              />
            )),
          )}
          {ISO.filter((c) => !narrow || c === 10 || c === 100).map((c) => {
            const pts = NUS.map((v, i) => [c / v, rowY(i) + rowH / 2] as [number, number]).filter((p) => p[0] >= 1 && p[0] <= MMAX);
            if (pts.length < 2) return null;
            const lab = pts[Math.min(1, pts.length - 1)];
            return (
              <g key={c} pointerEvents="none">
                <path d={pathOf(pts.map((p) => [sxM(p[0]), p[1]]))} fill="none" stroke="var(--ink-2)" strokeWidth={1.1} strokeDasharray="4 4" opacity={0.75} />
                <SvgText x={sxM(lab[0]) + 4} y={lab[1] - 5} size={10} weight={500}>
                  {`νM=${c}`}
                </SvgText>
              </g>
            );
          })}
          {rows.map((r, i) => (
            <circle key={`b${i}`} cx={sxM(r.bestM)} cy={rowY(i) + rowH / 2} r={4} fill="var(--viz-surface)" stroke="var(--viz-5)" strokeWidth={2} pointerEvents="none" />
          ))}
          <rect
            x={colEdges[mIdx][0] - 1}
            y={rowY(nuIdx)}
            width={Math.max(3, colEdges[mIdx][1] - colEdges[mIdx][0] + 2)}
            height={rowH}
            fill="none"
            stroke="var(--viz-2)"
            strokeWidth={2.5}
            pointerEvents="none"
          />
          {NUS.map((v, i) => (
            <text key={`y${i}`} x={x0 - 6} y={rowY(i) + rowH / 2 + 4} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
              {v}
            </text>
          ))}
          <text x={4} y={mg.t + 10} style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fill: 'var(--ink-2)' }}>
            ν
          </text>
          {mTicks.map((t) => (
            <text key={`x${t.v}`} x={sxM(t.v)} y={H1 - mg.b + 15} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
              {t.label}
            </text>
          ))}
          <text x={(x0 + x1) / 2} y={H1 - 3} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fill: 'var(--ink-2)' }}>
            M (árboles)
          </text>
        </svg>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.2rem 0 0.4rem 0.25rem', fontFamily: 'var(--font-sans)', fontSize: '0.75rem', color: 'var(--ink-2)', flexWrap: 'wrap' }}>
          <span>ECM de validación respecto al mínimo del panel ({num(pmin, 3)}):</span>
          {[1, 1.05, 1.1, 1.25, 1.5, 2].map((k) => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <span style={{ width: 14, height: 12, background: 'var(--viz-1)', opacity: shade(pmin * k), display: 'inline-block', border: '1px solid var(--viz-grid)' }} />
              {k === 1 ? 'mínimo' : k === 2 ? '≥ ×2' : `+${Math.round((k - 1) * 100)} %`}
            </span>
          ))}
        </div>
        <div style={panelTitle}>
          <RichText text={en ? `Curves for row $\\nu = ${nu}$: error versus $M$` : `Curvas de la fila $\\nu = ${nu}$: error frente a $M$`} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx2} sy={sy2} xTicks={mTicks} yTicks={logTicks125(eMin, eMax)} xLabel={en ? "M (trees)" : "M (árboles)"} ariaLabel={en ? "Training, validation and test errors versus number of trees" : "Errores de entrenamiento, validación y test frente al número de árboles"}>
          <path d={curve(run.train)} fill="none" stroke="var(--viz-7)" strokeWidth={2} />
          <path d={curve(run.test)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
          <path d={curve(run.val)} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} />
          <line x1={sx2(Msel)} x2={sx2(Msel)} y1={mg.t} y2={H2 - mg.b} stroke="var(--viz-2)" strokeWidth={1.6} />
          <circle cx={sx2(run.bestM)} cy={sy2(run.bestVal)} r={4.5} fill="var(--viz-surface)" stroke="var(--viz-5)" strokeWidth={2} />
          <line x1={x0} x2={x1} y1={sy2(1)} y2={sy2(1)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
          <SvgText x={x1 - 4} y={sy2(1) - 4} anchor="end" size={10} weight={500}>
            ruido σ² = 1
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: en ? 'training (500)' : 'entrenamiento (500)', color: 'var(--viz-7)', kind: 'line' },
          { label: en ? 'validation (2000); circle: $M^\\star$' : 'validación (2000); círculo: $M^\\star$', color: 'var(--viz-5)', kind: 'line' },
          { label: 'test (2000)', color: 'var(--ink-2)', kind: 'dash' },
          { label: en ? 'chosen $M$' : '$M$ elegido', color: 'var(--viz-2)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
