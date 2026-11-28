import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, r2, Frame, SvgText, logScaleOf, scaleOf, linearTicks, pathOf, panelTitle } from './lib';
import RHO from './rho.json';

/*
  Interactivo 2 de m11-l15: la correlación pone un suelo.
  Pregunta: ¿por qué promediar más árboles deja de ayudar, y cómo baja ese suelo Random Forest?
  Panel superior: Var(media de B) = ρσ² + (1 − ρ)σ²/B frente a B (eje logarítmico), con la asíntota ρσ² y la
  curva σ²/B de predictores independientes. En modo «modelo» ρ y σ² salen de los deslizadores.
  En modo «diabetes» salen de datos reales: RandomForestRegressor (scikit-learn 1.9) sobre load_diabetes
  (442 pacientes, p = 10), 20 particiones 70/30 (random_state = 0..19), 200 árboles por bosque y max_features
  m = 1..10. Para cada m: σ² = ECM de test medio de un árbol, ρ = correlación media (no centrada) entre los
  residuos de test de dos árboles distintos, y el ECM de test del bosque con los B primeros árboles. Con esas
  definiciones el ECM del bosque cumple la fórmula exactamente (lo deduce el texto). El código que genera
  rho.json está en la lección (bloque «Los datos del panel de max_features») y una celda recalcula una partición.
*/

interface Row {
  m: number;
  sigma2: number;
  rho: number;
  forest: number[];
}
const DATA = RHO as unknown as { Bs: number[]; rows: Row[]; splits: number; B: number };
const BS = DATA.Bs;
const ROWS = DATA.rows;
const BMAX = 1000;
const bestRow = ROWS.reduce((a, b) => (b.forest[b.forest.length - 1] < a.forest[a.forest.length - 1] ? b : a));

type Src = 'model' | 'data';

export default function CorrelationFloor({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [src, setSrc] = useState<Src>('model');
  const [rho, setRho] = useState(0.3);
  const [sigma2, setSigma2] = useState(1);
  const [m, setM] = useState(10);
  const row = ROWS[m - 1];

  const r = src === 'model' ? rho : row.rho;
  const s2 = src === 'model' ? sigma2 : row.sigma2;
  const varB = (B: number) => r * s2 + ((1 - r) * s2) / B;
  const floor = r * s2;
  const B5 = r > 0 ? Math.ceil((1 - r) / (0.05 * r) - 1e-9) : Infinity;

  const W = Math.max(260, w);
  const H1 = narrow ? 230 : 250;
  const mg = { l: 52, r: 12, t: 10, b: 34 };
  const sx = logScaleOf(1, BMAX, mg.l, W - mg.r);
  const yMax = s2 * 1.08;
  const sy = scaleOf(0, yMax, H1 - mg.b, mg.t);
  const fmtY = (v: number) => (s2 >= 100 ? String(Math.round(v)) : String(Number(v.toPrecision(3))));
  const yTicks = linearTicks(0, yMax, 5, fmtY);
  const xTicks = [1, 10, 100, 1000].map((v) => ({ v, label: String(v) }));
  const grid = Array.from({ length: 121 }, (_, i) => 10 ** ((3 * i) / 120));
  const pFormula = pathOf(grid.map((B) => [sx(B), sy(varB(B))]));
  const pIndep = pathOf(grid.map((B) => [sx(B), sy(Math.min(yMax, s2 / B))]));

  // paneles inferiores: ρ, ECM de un árbol y ECM del bosque frente a m, cada uno con su escala
  const three = !narrow;
  const W2 = three ? r2((W - 32) / 3) : W;
  const H2 = narrow ? 160 : 180;
  const mg2 = { l: 46, r: 8, t: 12, b: 34 };
  const sxm = scaleOf(0.5, 10.5, mg2.l, W2 - mg2.r);
  const sparse = W2 < 300;
  const mTicks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => ({ v, label: sparse && v % 2 === 0 && v !== 10 ? '' : String(v) }));
  const last = (q: Row) => q.forest[q.forest.length - 1];
  const range = (vals: number[], step: number) => {
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo) * 0.12;
    return [Math.floor((lo - pad) / step) * step, Math.ceil((hi + pad) / step) * step] as const;
  };
  const [rLo, rHi] = range(ROWS.map((q) => q.rho), 0.02);
  const [tLo, tHi] = range(ROWS.map((q) => q.sigma2), 100);
  const [fLo, fHi] = range(ROWS.map(last), 20);
  const syR = scaleOf(rLo, rHi, H2 - mg2.b, mg2.t);
  const syT = scaleOf(tLo, tHi, H2 - mg2.b, mg2.t);
  const syF = scaleOf(fLo, fHi, H2 - mg2.b, mg2.t);

  const reset = () => {
    setSrc('model');
    setRho(0.3);
    setSigma2(1);
    setM(10);
  };

  const pick = (k: number) => {
    setM(k);
    setSrc('data');
  };

  const msg =
    src === 'model'
      ? r === 0
        ? (en ? 'With $\\rho = 0$ variance falls as $\\sigma^2/B$ to zero: averaging independent predictors removes all variance.' : 'Con $\\rho = 0$ la varianza cae como $\\sigma^2/B$ hasta cero: promediar predictores independientes elimina toda la varianza.')
        : r >= 0.999
          ? (en ? 'With $\\rho = 1$ all predictors are identical and averaging has no effect.' : 'Con $\\rho = 1$ todos los predictores son el mismo y promediar no sirve de nada.')
          : (en ? `With $\\rho = ${num(r, 2)}$ variance never falls below $\\rho\\sigma^2 = ${num(floor, 3)}$: adding trees removes only $(1 - \\rho)\\sigma^2$. From $B = ${B5}$ you are at most 5% above the floor.` : `Con $\\rho = ${num(r, 2)}$ la varianza nunca baja de $\\rho\\sigma^2 = ${num(floor, 3)}$: por muchos árboles que añadas, solo eliminas la parte $(1 - \\rho)\\sigma^2$. Desde $B = ${B5}$ estás como mucho un 5 % por encima del suelo.`)
      : (en ? `Diabetes with $m = ${m}$: one tree has MSE ${num(row.sigma2, 0)} and residual correlation is ${num(row.rho, 3)}. The forest converges to $\\rho\\sigma^2 = ${num(floor, 0)}$. ${m === 10 ? 'This is pure bagging: lower $m$ to see both quantities change.' : m === bestRow.m ? 'This is the best $m$: a trade-off between weaker and less correlated trees.' : ''}` : `Diabetes con $m = ${m}$: un árbol tiene ECM ${num(row.sigma2, 0)} y la correlación entre residuos es ${num(row.rho, 3)}. El bosque converge a $\\rho\\sigma^2 = ${num(floor, 0)}$. ${m === 10 ? 'Es bagging puro: baja $m$ y mira cómo cambian las dos cosas a la vez.' : m === bestRow.m ? 'Es el mejor $m$: el compromiso entre árboles peores y menos correlacionados.' : ''}`);

  return (
    <Widget
      onReset={reset}
      hint={en ? "Move $\\rho$ and watch the asymptote. Then switch to diabetes data and click the points below to change max_features." : "Mueve $\\rho$ y mira la asíntota. Después pasa a los datos de diabetes y pulsa los puntos de abajo para cambiar max_features."}
      controls={
        <>
          <Segmented
            label={en ? "Source of $\\rho$ and $\\sigma^2$" : "Origen de $\\rho$ y $\\sigma^2$"}
            value={src}
            onChange={setSrc}
            options={[
              { value: 'model', label: en ? 'Sliders' : 'Deslizadores' },
              { value: 'data', label: en ? 'Diabetes (real RF)' : 'Diabetes (RF real)' },
            ]}
          />
          {src === 'model' ? (
            <>
              <Slider label={en ? "Correlation $\\rho$" : "Correlación $\\rho$"} value={rho} min={0} max={1} step={0.01} onChange={setRho} format={(v) => num(v, 2)} />
              <Slider label={en ? "Variance of one predictor $\\sigma^2$" : "Varianza de un predictor $\\sigma^2$"} value={sigma2} min={0.25} max={4} step={0.05} onChange={setSigma2} format={(v) => num(v, 2)} />
            </>
          ) : (
            <Slider label="max_features $m$" value={m} min={1} max={10} step={1} onChange={setM} format={(v) => (v === 10 ? '10 (bagging)' : String(v))} />
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Floor $\\rho\\sigma^2$" : "Suelo $\\rho\\sigma^2$"} value={num(floor, src === 'model' ? 3 : 0)} color="var(--ink-2)" emphasis />
          <Readout label={en ? "Variance with $B = 10$" : "Varianza con $B = 10$"} value={num(varB(10), src === 'model' ? 3 : 0)} />
          <Readout label={en ? "Variance with $B = 100$" : "Varianza con $B = 100$"} value={num(varB(100), src === 'model' ? 3 : 0)} />
          <Readout label={en ? "$B$ to remain at most 5% above the floor" : "$B$ para quedar como mucho un 5 % sobre el suelo"} value={Number.isFinite(B5) ? String(B5) : (en ? '∞ (no floor)' : '∞ (no hay suelo)')} />
          {src === 'data' && <Readout label={en ? `MSE of ${DATA.B}-tree forest (measured)` : `ECM del bosque de ${DATA.B} árboles (medido)`} value={num(last(row), 0)} color="var(--viz-5)" />}
          <Callout tone={src === 'data' && m === bestRow.m ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={src === 'model' ? (en ? 'Variance of the average of $B$ predictors with correlation $\\rho$' : 'Varianza de la media de $B$ predictores con correlación $\\rho$') : (en ? `Forest test MSE versus $B$ (points: measured, mean of ${DATA.splits} splits; curve: formula with measured $\\rho$ and $\\sigma^2$)` : `ECM de test del bosque frente a $B$ (puntos: medido, media de ${DATA.splits} particiones; curva: la fórmula con $\\rho$ y $\\sigma^2$ medidos)`)} />
        </div>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "B (averaged predictors, log axis)" : "B (predictores promediados, eje logarítmico)"} ariaLabel={en ? "Variance of the average versus number of predictors" : "Varianza del promedio frente al número de predictores"}>
          <path d={pIndep} fill="none" stroke="var(--ink-3)" strokeWidth={1.3} strokeDasharray="2 3" />
          <line x1={mg.l} x2={W - mg.r} y1={sy(floor)} y2={sy(floor)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="6 4" />
          <path d={pFormula} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
          {src === 'data' &&
            BS.map((B, k) => <circle key={B} cx={sx(B)} cy={sy(row.forest[k])} r={4.2} fill="var(--viz-surface)" stroke="var(--viz-5)" strokeWidth={2} />)}
          <SvgText x={W - mg.r - 4} y={sy(floor) - 5} anchor="end" size={10.5}>
            {`suelo ρσ² = ${num(floor, src === 'model' ? 3 : 0)}`}
          </SvgText>
        </Frame>
        <Legend
          items={[
            { label: '$\\rho\\sigma^2 + (1 - \\rho)\\sigma^2/B$', color: 'var(--viz-1)', kind: 'line' },
            { label: (en ? 'independent: $\\sigma^2/B$' : 'independientes: $\\sigma^2/B$'), color: 'var(--ink-3)', kind: 'dash' },
            ...(src === 'data' ? [{ label: en ? 'real forest' : 'bosque real', color: 'var(--viz-5)', kind: 'dot' as const }] : []),
          ]}
        />
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
          <RichText text={en ? `Real data (diabetes, ${DATA.splits} splits): reducing max_features lowers $\\rho$ and weakens each tree. Click an $m$.` : `Datos reales (diabetes, ${DATA.splits} particiones): al bajar max_features baja $\\rho$ y empeora cada árbol. Pulsa un $m$.`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: three ? 'repeat(3, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 16 }}>
          {(
            [
              { key: 'rho', title: en ? "Correlation ρ between trees" : "Correlación ρ entre árboles", sy: syR, lo: rLo, hi: rHi, val: (q: Row) => q.rho, color: 'var(--viz-1)', dash: undefined, fmt: (v: number) => v.toFixed(2) },
              { key: 'tree', title: en ? "MSE of one tree (σ²)" : "ECM de un árbol (σ²)", sy: syT, lo: tLo, hi: tHi, val: (q: Row) => q.sigma2, color: 'var(--ink-2)', dash: '5 4', fmt: (v: number) => String(Math.round(v)) },
              { key: 'forest', title: en ? `Forest MSE (${DATA.B} trees)` : `ECM del bosque (${DATA.B} árboles)`, sy: syF, lo: fLo, hi: fHi, val: last, color: 'var(--viz-5)', dash: undefined, fmt: (v: number) => String(Math.round(v)) },
            ] as const
          ).map((pn) => (
            <div key={pn.key} style={{ minWidth: 0 }}>
              <div style={{ ...panelTitle, fontWeight: 500 }}>{pn.title}</div>
              <Frame width={W2} height={H2} m={mg2} sx={sxm} sy={pn.sy} xTicks={mTicks} yTicks={linearTicks(pn.lo, pn.hi, 4, pn.fmt)} xLabel="max_features m" ariaLabel={`${pn.title} ${en ? 'versus' : 'frente a'} max_features`} clip={false}>
                <path d={pathOf(ROWS.map((q) => [sxm(q.m), pn.sy(pn.val(q))]))} fill="none" stroke={pn.color} strokeWidth={2} strokeDasharray={pn.dash} />
                {ROWS.map((q) => {
                  const sel = q.m === m && src === 'data';
                  const best = pn.key === 'forest' && q.m === bestRow.m;
                  return (
                    <circle key={q.m} cx={sxm(q.m)} cy={pn.sy(pn.val(q))} r={sel ? 6 : 4} fill={sel ? pn.color : 'var(--viz-surface)'} stroke={pn.color} strokeWidth={best ? 3 : 2} style={{ cursor: 'pointer' }} onClick={() => pick(q.m)} />
                  );
                })}
                {pn.key === 'forest' && (
                  <SvgText x={sxm(bestRow.m)} y={pn.sy(last(bestRow)) + 18} anchor="middle" size={10} weight={500}>
                    {en ? 'minimum' : 'mínimo'}
                  </SvgText>
                )}
              </Frame>
            </div>
          ))}
        </div>
      </div>
    </Widget>
  );
}
