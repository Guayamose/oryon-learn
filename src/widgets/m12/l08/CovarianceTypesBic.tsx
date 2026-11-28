import { useMemo, useState } from 'react';
import { Widget, Plot, PointMark, Polygon, Slider, Segmented, Readout, Callout, RichText, Legend, usePlot } from '@/widgets/kit';
import { useWidth, useNarrow, num, r2, rng, Chart, SvgText, panelTitle, COMP, extent, minus } from './lib';
import { aicOf, bestOfRuns, bicOf, COV_TYPES, ellipse, logLik, nParams, type CovType, type Gmm } from './core';
import { selData, type SelKey } from './data';

/*
  Interactivo 4 de m12-l08: tipos de covarianza y selección de modelo.
  Pregunta: ¿qué elige BIC, qué elige la verosimilitud de validación y qué pasa si solo miras la de entrenamiento?
  Modelo explícito: tres conjuntos 2D de 150 puntos de entrenamiento y 150 de validación (data.ts): mezcla de tres elipses giradas, mezcla de
  cuatro esferas y dos lunas. Para cada tipo de covarianza (completa, ligada, diagonal, esférica) y cada K de 1 a 8 se ajusta EM con la
  mejor de 4 siembras k-means++ (core.ts, reg 1e-6, tol 1e-6) SOLO con los datos de entrenamiento. BIC y AIC usan ell de entrenamiento y
  el número de parámetros de la lección (K - 1 + 2K + parámetros de covarianza); la validación es la log-verosimilitud media de los 150 puntos reservados.
*/

type Crit = 'bic' | 'aic' | 'train' | 'valid';
const CRITS: { value: Crit; label: string }[] = [
  { value: 'bic', label: 'BIC' },
  { value: 'aic', label: 'AIC' },
  { value: 'train', label: 'ℓ entrenamiento' },
  { value: 'valid', label: 'ℓ validación' },
];
const KS = [1, 2, 3, 4, 5, 6, 7, 8];
const TCOL: Record<CovType, string> = { full: COMP[0], tied: COMP[1], diag: COMP[2], spherical: COMP[3] };

interface Fit {
  g: Gmm;
  llTrain: number;
  llValid: number;
  p: number;
  bic: number;
  aic: number;
}
const FITS = new Map<SelKey, Record<CovType, Fit[]>>();

function fitsFor(key: SelKey): Record<CovType, Fit[]> {
  const hit = FITS.get(key);
  if (hit) return hit;
  const s = selData(key);
  const out = {} as Record<CovType, Fit[]>;
  for (const { value: t } of COV_TYPES) {
    out[t] = KS.map((K) => {
      const { best } = bestOfRuns(s.train, s.nTrain, K, t, rng(5 + K), 4, { maxIter: 100, tol: 1e-6 });
      const g = best.frames[best.frames.length - 1].g;
      const llTrain = logLik(s.train, s.nTrain, g);
      const llValid = logLik(s.valid, s.nValid, g) / s.nValid;
      const p = nParams(K, t);
      return { g, llTrain, llValid, p, bic: bicOf(llTrain, p, s.nTrain), aic: aicOf(llTrain, p) };
    });
  }
  FITS.set(key, out);
  return out;
}

const scoreOf = (f: Fit, c: Crit) => (c === 'bic' ? f.bic : c === 'aic' ? f.aic : c === 'train' ? f.llTrain / 150 : f.llValid);
const lowerBetter = (c: Crit) => c === 'bic' || c === 'aic';

function Dots({ X, n, color, hollow }: { X: Float64Array; n: number; color: string; hollow?: boolean }) {
  const { sx, sy } = usePlot();
  const out = [];
  for (let i = 0; i < n; i++)
    out.push(<circle key={i} cx={r2(sx(X[2 * i]))} cy={r2(sy(X[2 * i + 1]))} r={hollow ? 3 : 3.2} fill={hollow ? 'none' : color} stroke={hollow ? color : 'var(--viz-surface)'} strokeWidth={hollow ? 1.2 : 0.8} opacity={hollow ? 0.8 : 0.9} />);
  return <g>{out}</g>;
}

export default function CovarianceTypesBic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const covName = (t: CovType) => en ? ({ full: 'full', tied: 'tied', diag: 'diagonal', spherical: 'spherical' })[t] : COV_TYPES.find((c) => c.value === t)!.short;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [key, setKey] = useState<SelKey>('tilted');
  const [type, setType] = useState<CovType>('full');
  const [K, setK] = useState(3);
  const [crit, setCrit] = useState<Crit>('bic');
  const [showValid, setShowValid] = useState(false);

  const data = selData(key);
  const fits = useMemo(() => fitsFor(key), [key]);
  const cur = fits[type][K - 1];

  const best = useMemo(() => {
    const per = {} as Record<CovType, { K: number; v: number }>;
    let all: { t: CovType; K: number; v: number } | null = null;
    for (const { value: t } of COV_TYPES) {
      let b = { K: 1, v: lowerBetter(crit) ? Infinity : -Infinity };
      fits[t].forEach((f, i) => {
        const v = scoreOf(f, crit);
        if (lowerBetter(crit) ? v < b.v : v > b.v) b = { K: i + 1, v };
      });
      per[t] = b;
      if (!all || (lowerBetter(crit) ? b.v < all.v : b.v > all.v)) all = { t, K: b.K, v: b.v };
    }
    return { per, all: all as { t: CovType; K: number; v: number } };
  }, [fits, crit]);

  const allVals = COV_TYPES.flatMap(({ value: t }) => fits[t].map((f) => scoreOf(f, crit)));
  const [lo, hi] = extent(allVals);
  const pad = (hi - lo) * 0.08 || 1;
  const yDom: [number, number] = [lo - pad, hi + pad];
  const yFmt = (v: number) => minus(crit === 'bic' || crit === 'aic' ? String(Math.round(v)) : num(v, 1));
  const yTicks = (() => {
    const out: { v: number; label: string }[] = [];
    const span = yDom[1] - yDom[0];
    const raw = span / 4;
    const pow = 10 ** Math.floor(Math.log10(raw));
    const st = (raw / pow < 1.5 ? 1 : raw / pow < 3.5 ? 2 : raw / pow < 7.5 ? 5 : 10) * pow;
    for (let v = Math.ceil(yDom[0] / st) * st; v <= yDom[1]; v += st) out.push({ v, label: yFmt(v) });
    return out;
  })();

  const xs = [...data.train, ...data.valid];
  const px = extent(xs.filter((_, i) => i % 2 === 0));
  const py = extent(xs.filter((_, i) => i % 2 === 1));
  const bx: [number, number] = [Math.floor(px[0] - 0.8), Math.ceil(px[1] + 0.8)];
  const by: [number, number] = [Math.floor(py[0] - 0.8), Math.ceil(py[1] + 0.8)];

  const reset = () => {
    setKey('tilted');
    setType('full');
    setK(3);
    setCrit('bic');
    setShowValid(false);
  };

  const bt = best.all;
  const critName = en && crit === 'train' ? 'training ℓ' : en && crit === 'valid' ? 'validation ℓ' : CRITS.find((c) => c.value === crit)!.label;
  let msg: string;
  if (crit === 'train') {
    const full = fits[type].map((f) => f.llTrain);
    const mono = full.every((v, i) => i === 0 || v >= full[i - 1] - 1e-6);
    msg = `La verosimilitud de entrenamiento ${mono ? 'no baja nunca al subir K' : 'sube casi siempre con K'} para el tipo ${covName(type)}: premia la flexibilidad, no la calidad. Su máximo está en $K = ${best.per[type].K}$ y no sirve para elegir.`;
  } else {
    msg = `${critName} elige ${covName(bt.t)} con $K = ${bt.K}$.${data.trueK ? ` La verdad tiene $K = ${data.trueK}$.` : ' Los datos no son una mezcla gaussiana: ninguna K es «la correcta» y el criterio usa varias componentes para aproximar cada luna.'}`;
  }

  if (en) {
    if (crit === 'train') {
      const values = fits[type].map((f) => f.llTrain);
      const mono = values.every((v, i) => i === 0 || v >= values[i - 1] - 1e-6);
      msg = 'Training likelihood ' + (mono ? 'never decreases as K grows' : 'almost always rises with K') + ' for the ' + covName(type) + ' type: it rewards flexibility rather than quality. Its maximum is at K = ' + best.per[type].K + ' and cannot select the model.';
    } else msg = critName + ' selects ' + covName(bt.t) + ' with K = ' + bt.K + '. ' + (data.trueK ? 'Ground truth has K = ' + data.trueK + '.' : 'The data are not a Gaussian mixture: no K is the correct one, and the criterion uses multiple components to approximate each moon.');
  }

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change dataset and criterion. With “training ℓ”, curves rise with K (a decrease means EM found a local optimum); BIC, AIC and validation show a minimum or maximum at a particular K. Show validation to see the 150 held-out points." : "Cambia de conjunto de datos y de criterio. Con «ℓ entrenamiento» las curvas suben con K (si alguna baja, EM se quedó en un óptimo local); con BIC, AIC y la validación aparece un mínimo (o un máximo) en un K concreto. Marca la validación para ver los 150 puntos reservados."}
      controls={
        <>
          <Segmented<SelKey>
            label={en ? "Data" : "Datos"}
            value={key}
            onChange={(v) => {
              setKey(v);
              setK(v === 'spheres' ? 4 : v === 'moons' ? 6 : 3);
              setType(v === 'spheres' ? 'spherical' : 'full');
            }}
            options={[
              { value: 'tilted', label: (en ? 'Rotated ellipses' : 'Elipses giradas') },
              { value: 'spheres', label: (en ? 'Four spheres' : 'Cuatro esferas') },
              { value: 'moons', label: (en ? 'Two moons' : 'Dos lunas') },
            ]}
          />
          <Segmented<CovType> label={en ? "Covariance type" : "Tipo de covarianza"} value={type} onChange={setType} options={COV_TYPES.map((c) => ({ value: c.value, label: en ? covName(c.value) : c.label }))} />
          <Slider label={en ? "Components $K$" : "Componentes $K$"} value={K} min={1} max={8} step={1} onChange={setK} format={(v) => String(v)} color={TCOL[type]} />
          <Segmented<Crit> label={en ? "Criterion" : "Criterio"} value={crit} onChange={setCrit} options={en ? CRITS.map((c) => ({ ...c, label: c.value === 'train' ? 'training ℓ' : c.value === 'valid' ? 'validation ℓ' : c.label })) : CRITS} />
          <Segmented<string> label={en ? "Validation points" : "Puntos de validación"} value={showValid ? 'si' : 'no'} onChange={(v) => setShowValid(v === 'si')} options={[{ value: 'no', label: (en ? 'Hidden' : 'Ocultos') }, { value: 'si', label: (en ? 'Visible' : 'Visibles') }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Free parameters" : "Parámetros libres"} value={String(cur.p)} />
          <Readout label={en ? "BIC (lower is better)" : "BIC (menor es mejor)"} value={num(cur.bic, 1)} emphasis={crit === 'bic'} />
          <Readout label={en ? "AIC (lower is better)" : "AIC (menor es mejor)"} value={num(cur.aic, 1)} emphasis={crit === 'aic'} />
          <Readout label={en ? "Training ℓ per point" : "ℓ de entrenamiento por punto"} value={num(cur.llTrain / data.nTrain, 3)} emphasis={crit === 'train'} />
          <Readout label={en ? "Validation ℓ per point" : "ℓ de validación por punto"} value={num(cur.llValid, 3)} emphasis={crit === 'valid'} />
          <Readout label={`${en ? "Best by" : "Mejor por"} ${critName}`} value={`${covName(bt.t)}, K = ${bt.K}`} color={TCOL[bt.t]} />
          <Callout tone={crit === 'train' ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={`${en ? "Fit with" : "Ajuste con tipo"} ${covName(type)} ${en ? "and" : "y"} $K = ${K}$: ${en ? "radius-2 ellipses over" : "elipses de radio 2 sobre los"} ${data.nTrain} ${en ? "training points" : "puntos de entrenamiento"}`} />
        </div>
        <Plot x={bx} y={by} height={narrow ? 230 : 280} grid={false} ticks={false} axes={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} ariaLabel={en ? "Data and fitted-model ellipses" : "Datos y elipses del modelo ajustado"}>
          {cur.g.mu.map((m, k) => (
            <Polygon key={k} points={ellipse(m, cur.g.cov[k], 2)} fill={TCOL[type]} fillOpacity={0.12} stroke={TCOL[type]} width={1.8} />
          ))}
          <Dots X={data.train} n={data.nTrain} color="var(--ink-2)" />
          {showValid && <Dots X={data.valid} n={data.nValid} color="var(--viz-8)" hollow />}
          {cur.g.mu.map((m, k) => (
            <PointMark key={`m${k}`} at={m} color={TCOL[type]} r={5} />
          ))}
        </Plot>
        <div style={panelTitle}>
          <RichText text={`${critName} ${en ? "versus" : "frente a"} $K$ ${en ? "for all four types" : "para los cuatro tipos"} (${lowerBetter(crit) ? (en ? 'lower is better' : 'menor es mejor') : (en ? 'higher is better' : 'mayor es mejor')}; ${en ? "each ★ marks the best" : "cada ★ marca el mejor"} $K$ ${en ? "of its type" : "de su tipo"})`} />
        </div>
        <Chart width={w} height={narrow ? 200 : 220} x={{ domain: [0.6, 8.4], ticks: KS.map((v) => ({ v, label: String(v) })), label: (en ? 'number of components K' : 'número de componentes K') }} y={{ domain: yDom, ticks: yTicks }} margin={{ left: 50 }} ariaLabel={en ? "Selection criterion versus number of components" : "Criterio de selección frente al número de componentes"}>
          {(c) => (
            <g>
              {COV_TYPES.map(({ value: t }) => {
                const on = t === type;
                const d = fits[t].map((f, i) => `${i ? 'L' : 'M'}${c.sx(i + 1)},${c.sy(scoreOf(f, crit))}`).join('');
                return (
                  <g key={t}>
                    <path d={d} fill="none" stroke={TCOL[t]} strokeWidth={on ? 2.6 : 1.4} opacity={on ? 1 : 0.55} />
                    {fits[t].map((f, i) => (
                      <circle key={i} cx={c.sx(i + 1)} cy={c.sy(scoreOf(f, crit))} r={on ? 3.4 : 2.2} fill={TCOL[t]} opacity={on ? 1 : 0.6} />
                    ))}
                    <text x={c.sx(best.per[t].K) + (COV_TYPES.findIndex((q) => q.value === t) - 1.5) * 9} y={c.sy(best.per[t].v) + (lowerBetter(crit) ? 15 : -7)} textAnchor="middle" style={{ fontSize: 13, fill: TCOL[t], fontFamily: 'var(--font-sans)', fontWeight: 700, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                      ★
                    </text>
                  </g>
                );
              })}
              <line x1={c.sx(K)} x2={c.sx(K)} y1={c.y0} y2={c.y1} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={c.sx(K)} cy={c.sy(scoreOf(cur, crit))} r={6} fill={TCOL[type]} stroke="var(--viz-surface)" strokeWidth={2} />
              {data.trueK && (
                <SvgText x={c.sx(data.trueK)} y={c.y1 + 11} anchor="middle" size={10.5}>
                  {en ? "ground-truth K" : "K de la verdad"}
                </SvgText>
              )}
            </g>
          )}
        </Chart>
      </div>
      <Legend
        items={[
          ...COV_TYPES.map((c) => ({ label: en ? covName(c.value) : c.label, color: TCOL[c.value], kind: 'line' as const })),
          { label: (en ? 'training data' : 'datos de entrenamiento'), color: 'var(--ink-2)', kind: 'dot' },
          { label: (en ? 'validation data' : 'datos de validación'), color: 'var(--viz-8)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
