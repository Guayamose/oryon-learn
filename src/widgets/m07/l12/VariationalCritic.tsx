import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Plot, FunctionGraph, Segment, PointMark, Slider, Segmented, Button, Readout, Legend, Callout, RichText, LineChart, useAnimationFrame, useNarrow, rng, type Series } from '@/widgets/kit';
import { boundValue, dot, exactBound, features, fmt, gradHess, klGauss, makeBatch, newtonFit, nlogpdf, npdf, panelTitle, PlotText, type Bound, type CriticKind } from './lib';

/*
  Interactivo 3 de m07-l12: una divergencia es el mejor discriminador.
  Pregunta: ¿cómo se estima una KL a partir de muestras sin conocer las densidades?
  P = N(μ, σ²) y Q = N(0, 1), de las que solo vemos n muestras. Dos críticos T(x) de la misma familia (lineal,
  cuadrática o 10 funciones de base radiales) suben por gradiente (Adam) la cota de Fenchel (NWJ) y la de
  Donsker-Varadhan. A la derecha, las dos estimaciones frente a la iteración y la KL verdadera. Debajo de las
  densidades, los críticos aprendidos frente al óptimo log(p/q). «Repetir 20 veces» ajusta hasta el máximo
  (Newton) con 20 conjuntos de muestras nuevos: muestra el sesgo y la varianza, y que el máximo de las dos cotas
  coincide cuando la familia admite constantes. Los puntos huecos son el valor exacto de la cota para el
  crítico aprendido, que nunca supera la KL: lo que la supera es sobreajuste a las muestras.
*/

type NKey = '50' | '200' | '1000' | '5000';
const MAX_IT = 1200;
const IT_PER_FRAME = 4;
const LR = 0.05;
const REPS = 20;
const C_N = 'var(--viz-2)';
const C_D = 'var(--viz-7)';
const C_P = 'var(--viz-1)';
const C_Q = 'var(--ink-3)';
const DIM: Record<CriticKind, number> = { lin: 2, quad: 3, rbf: 11 };

interface Adam {
  th: number[];
  m: number[];
  v: number[];
}
const newAdam = (d: number): Adam => ({ th: new Array(d).fill(0), m: new Array(d).fill(0), v: new Array(d).fill(0) });

function samples(seed: number, n: number, mu: number, sigma: number) {
  const r = rng(seed);
  const xp: number[] = [];
  const xq: number[] = [];
  for (let i = 0; i < n; i++) xp.push(mu + sigma * r.normal());
  for (let i = 0; i < n; i++) xq.push(r.normal());
  return { xp, xq };
}

export default function VariationalCritic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mu, setMu] = useState(1.5);
  const [sigma, setSigma] = useState(1);
  const [nKey, setNKey] = useState<NKey>('1000');
  const [kind, setKind] = useState<CriticKind>('lin');
  const [seed, setSeed] = useState(5);
  const [running, setRunning] = useState(false);
  const [state, setState] = useState<{ it: number; N: Adam; D: Adam; hist: { it: number; n: number; d: number }[] }>(() => ({ it: 0, N: newAdam(2), D: newAdam(2), hist: [] }));
  const [rep, setRep] = useState<{ nwj: number[]; dv: number[]; nwjEx: number[]; dvEx: number[] } | null>(null);
  const [repBusy, setRepBusy] = useState(false);
  const repToken = useRef(0);
  const narrow = useNarrow();

  const n = Number(nKey);
  const data = useMemo(() => samples(seed, n, mu, sigma), [seed, n, mu, sigma]);
  const batch = useMemo(() => makeBatch(kind, data.xp, data.xq), [kind, data]);
  const KL = klGauss(mu, sigma);

  const restart = () => {
    setRunning(false);
    setState({ it: 0, N: newAdam(DIM[kind]), D: newAdam(DIM[kind]), hist: [] });
  };
  // cualquier cambio de datos o de familia reinicia el entrenamiento y la repetición;
  // al montar (solo en el cliente) se muestra ya un entrenamiento completo para que la figura enseñe algo
  const firstMount = useRef(true);
  useEffect(() => {
    repToken.current += 1;
    setRep(null);
    setRepBusy(false);
    if (firstMount.current) {
      firstMount.current = false;
      let N = newAdam(DIM[kind]);
      let D = newAdam(DIM[kind]);
      const hist: { it: number; n: number; d: number }[] = [];
      for (let it = 1; it <= MAX_IT; it++) {
        N = adamStep(N, 'nwj', it);
        D = adamStep(D, 'dv', it);
        if (it % IT_PER_FRAME === 0 || it < IT_PER_FRAME) hist.push({ it, n: boundValue('nwj', N.th, batch), d: boundValue('dv', D.th, batch) });
      }
      setRunning(false);
      setState({ it: MAX_IT, N, D, hist });
      return;
    }
    restart();
  }, [kind, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const adamStep = (A: Adam, bound: Bound, t: number): Adam => {
    const { g } = gradHess(bound, A.th, batch, false);
    const m = A.m.map((mi, j) => 0.9 * mi + 0.1 * g[j]);
    const v = A.v.map((vi, j) => 0.999 * vi + 0.001 * g[j] * g[j]);
    const th = A.th.map((x, j) => x + (LR * (m[j] / (1 - 0.9 ** t))) / (Math.sqrt(v[j] / (1 - 0.999 ** t)) + 1e-8));
    return { th, m, v };
  };

  useAnimationFrame(() => {
    setState((s) => {
      if (s.it >= MAX_IT) return s;
      let { N, D, it } = s;
      for (let k = 0; k < IT_PER_FRAME; k++) {
        it += 1;
        N = adamStep(N, 'nwj', it);
        D = adamStep(D, 'dv', it);
      }
      const hist = [...s.hist, { it, n: boundValue('nwj', N.th, batch), d: boundValue('dv', D.th, batch) }];
      if (it >= MAX_IT) setRunning(false);
      return { it, N, D, hist };
    });
  }, running);

  const runRepeat = () => {
    const token = ++repToken.current;
    setRepBusy(true);
    const acc = { nwj: [] as number[], dv: [] as number[], nwjEx: [] as number[], dvEx: [] as number[] };
    let r = 0;
    const one = () => {
      if (token !== repToken.current) return;
      const d = samples(seed * 1000 + 101 + r, n, mu, sigma);
      const b = makeBatch(kind, d.xp, d.xq);
      const tN = newtonFit('nwj', b, DIM[kind]);
      const tD = newtonFit('dv', b, DIM[kind]);
      acc.nwj.push(boundValue('nwj', tN, b));
      acc.dv.push(boundValue('dv', tD, b));
      acc.nwjEx.push(exactBound('nwj', kind, tN, mu, sigma));
      acc.dvEx.push(exactBound('dv', kind, tD, mu, sigma));
      r += 1;
      setRep({ nwj: [...acc.nwj], dv: [...acc.dv], nwjEx: [...acc.nwjEx], dvEx: [...acc.dvEx] });
      if (r < REPS) window.setTimeout(one, 0);
      else setRepBusy(false);
    };
    window.setTimeout(one, 0);
  };

  const reset = () => {
    setMu(1.5);
    setSigma(1);
    setNKey('1000');
    setKind('lin');
    setSeed(5);
    setRep(null);
    restart();
  };

  const thN = state.N.th;
  const thD = state.D.th;
  const nwjTrain = boundValue('nwj', thN, batch);
  const dvTrain = boundValue('dv', thD, batch);
  const nwjEx = exactBound('nwj', kind, thN, mu, sigma);
  const dvEx = exactBound('dv', kind, thD, mu, sigma);
  // constante que lleva el crítico de DV a la normalización E_Q[e^T] = 1 (empírica)
  const cD = useMemo(() => {
    const tq = batch.Fq.map((f) => dot(thD, f));
    const m = Math.max(...tq);
    return m + Math.log(tq.reduce((s, t) => s + Math.exp(t - m), 0) / tq.length);
  }, [thD, batch]);

  const Tstar = (x: number) => nlogpdf(x, mu, sigma) - nlogpdf(x, 0, 1);
  const TN = (x: number) => dot(thN, features(kind, x)) - 1;
  const TD = (x: number) => dot(thD, features(kind, x)) - cD;

  const yTop = Math.max(2.5, KL * 1.6);
  const clipV = (v: number) => Math.max(-1, Math.min(yTop, v));
  const series: Series[] = [
    // eje de iteraciones logarítmico: el punto de partida (T = 0) se dibuja en x = 1
    { name: en ? 'True KL' : 'KL verdadera', points: [[1, KL], [MAX_IT, KL]], color: 'var(--ink-2)', dashed: true },
    { name: en ? 'NWJ (samples)' : 'NWJ (muestras)', points: [[1, clipV(boundValue('nwj', new Array(DIM[kind]).fill(0), batch))], ...state.hist.filter((h) => h.it > 1).map((h) => [h.it, clipV(h.n)] as [number, number])], color: C_N },
    { name: en ? 'DV (samples)' : 'DV (muestras)', points: [[1, 0], ...state.hist.filter((h) => h.it > 1).map((h) => [h.it, clipV(h.d)] as [number, number])], color: C_D },
  ];

  const stats = (v: number[]) => {
    const f = v.filter(Number.isFinite);
    if (!f.length) return { m: -Infinity, s: NaN };
    const m = f.reduce((a, b) => a + b, 0) / f.length;
    return { m, s: Math.sqrt(f.reduce((a, b) => a + (b - m) ** 2, 0) / f.length) };
  };

  const overfit = state.it > 200 && Math.max(nwjTrain, dvTrain) > KL + 0.1 && Math.max(nwjEx, dvEx) < Math.max(nwjTrain, dvTrain) - 0.1;
  const status = (() => {
    if (overfit)
      return { tone: 'warn' as const, text: en ? 'Overfitting: the sample estimate exceeds KL, but the exact bound value for that critic does not. The critic fitted random sample variation; with a flexible family and few samples it memorizes them.' : 'Sobreajuste: la estimación con las muestras supera la KL, pero el valor exacto de la cota para ese crítico no. El crítico se ha ajustado al azar de estas muestras; con la familia flexible y pocas muestras, las memoriza.' };
    if (state.it === 0) return { tone: 'info' as const, text: en ? 'Select “Train”. Both critics start at $T = 0$: the DV bound is 0 and NWJ is $-1/e$.' : 'Pulsa «Entrenar». Los dos críticos empiezan en $T = 0$: la cota de DV vale 0 y la de NWJ, $-1/e$.' };
    if (state.it >= MAX_IT)
      return { tone: 'good' as const, text: en ? `Training finished. Error versus KL: NWJ ${fmt(nwjTrain - KL)}, DV ${fmt(dvTrain - KL)}. Repeat with other samples to see how much is noise.` : `Entrenamiento terminado. Error frente a la KL: NWJ ${fmt(nwjTrain - KL)}, DV ${fmt(dvTrain - KL)}. Repite con otras muestras para ver cuánto de eso es ruido.` };
    return { tone: 'info' as const, text: en ? 'Bounds rise toward KL. DV adjusts the critic constant automatically; NWJ must learn it.' : 'Las cotas suben hacia la KL. La de DV ajusta sola la constante del crítico; la de NWJ tiene que aprenderla.' };
  })();

  // diagrama de tiras de la repetición
  const repAll = rep ? [...rep.nwj, ...rep.dv, ...rep.nwjEx, ...rep.dvEx].filter(Number.isFinite) : [];
  // escala acotada alrededor de la KL: los valores fuera de rango se dibujan pegados al borde
  const sLo = Math.max(KL - 3, Math.min(KL - 0.5, ...repAll));
  const sHi = Math.min(KL + 4, Math.max(KL + 0.5, ...repAll));
  const span = sHi - sLo;
  const cl = (v: number) => (Number.isNaN(v) ? sLo : Math.max(sLo, Math.min(sHi, v)));

  return (
    <Widget
      onReset={reset}
      hint={en ? "Select “Train” and compare the two bounds' speed. Then lower n or use the flexible critic and select “Repeat 20 times”." : "Pulsa «Entrenar» y compara la velocidad de las dos cotas. Después baja n o usa el crítico flexible y pulsa «Repetir 20 veces»."}
      controls={
        <>
          <Slider label={en ? "Mean $\\mu$ of $P$" : "Media $\\mu$ de $P$"} value={mu} min={0} max={3} step={0.1} onChange={setMu} color={C_P} />
          <Slider label={en ? "Deviation $\\sigma$ of $P$" : "Desviación $\\sigma$ de $P$"} value={sigma} min={0.6} max={1.6} step={0.05} onChange={setSigma} color={C_P} />
          <Segmented
            label={en ? "Samples per distribution" : "Muestras por distribución"}
            value={nKey}
            onChange={setNKey}
            options={(['50', '200', '1000', '5000'] as NKey[]).map((k) => ({ value: k, label: k }))}
          />
          <Segmented
            label={en ? "Critic family" : "Familia del crítico"}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'lin', label: en ? 'Linear' : 'Lineal' },
              { value: 'quad', label: en ? 'Quadratic' : 'Cuadrática' },
              { value: 'rbf', label: '10 RBF' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => (state.it >= MAX_IT ? (restart(), setRunning(true)) : setRunning(!running))}>
              {running ? (en ? 'Pause' : 'Pausa') : state.it >= MAX_IT ? (en ? 'Again' : 'Otra vez') : (en ? 'Train' : 'Entrenar')}
            </Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New samples' : 'Nuevas muestras'}</Button>
            <Button onClick={runRepeat} disabled={repBusy}>
              {repBusy ? `${en ? 'Repeating' : 'Repitiendo'}… ${rep?.nwj.length ?? 0}/${REPS}` : (en ? 'Repeat 20 times' : 'Repetir 20 veces')}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "True KL (nats)" : "KL verdadera (nats)"} value={fmt(KL)} emphasis />
          <Readout label={en ? "Iteration" : "Iteración"} value={String(state.it)} />
          <Readout label={en ? "NWJ on samples" : "NWJ con las muestras"} value={fmt(nwjTrain)} color={C_N} />
          <Readout label={en ? "DV on samples" : "DV con las muestras"} value={fmt(dvTrain)} color={C_D} />
          <Readout label={en ? "Exact critic NWJ" : "NWJ exacta del crítico"} value={fmt(nwjEx)} color={C_N} />
          <Readout label={en ? "Exact critic DV" : "DV exacta del crítico"} value={fmt(dvEx)} color={C_D} />
          {rep && rep.nwj.length > 0 && (
            <>
              <Readout label={`NWJ: ${en ? 'mean ± sd' : 'media ± desv.'} (${rep.nwj.length})`} value={`${fmt(stats(rep.nwj).m)} ± ${fmt(stats(rep.nwj).s)}`} color={C_N} />
              <Readout label={`DV: ${en ? 'mean ± sd' : 'media ± desv.'} (${rep.dv.length})`} value={`${fmt(stats(rep.dv).m)} ± ${fmt(stats(rep.dv).s)}`} color={C_D} />
            </>
          )}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Densities and samples of $P$ (blue, above) and $Q$ (gray, below)" : "Densidades y muestras de $P$ (azul, arriba) y $Q$ (gris, abajo)"} />
          </div>
          <Plot x={[-4, 6]} y={[-0.16, 0.72]} equal={false} height={narrow ? 120 : 130} grid={false} ticks={false} axes={false} ariaLabel={en ? "Densities and samples" : "Densidades y muestras"}>
            <Segment from={[-4, 0]} to={[6, 0]} color="var(--viz-axis)" width={1} />
            <FunctionGraph f={(x) => npdf(x, mu, sigma)} color={C_P} width={2.25} />
            <FunctionGraph f={(x) => npdf(x, 0, 1)} color={C_Q} width={2.25} />
            {data.xp.slice(0, 160).map((x, i) => (
              <Segment key={`p${i}`} from={[x, 0.005]} to={[x, 0.055]} color={C_P} width={1} opacity={0.45} />
            ))}
            {data.xq.slice(0, 160).map((x, i) => (
              <Segment key={`q${i}`} from={[x, -0.055]} to={[x, -0.005]} color={C_Q} width={1} opacity={0.55} />
            ))}
          </Plot>
          <div style={panelTitle}>
            <RichText text={en ? "Learned critics versus optimal $\\log(p/q)$" : "Críticos aprendidos frente al óptimo $\\log(p/q)$"} />
          </div>
          {[{name:'NWJ',label:'$T_{\\text{NWJ}} - 1$',f:TN,color:C_N},{name:'DV',label:'$T_{\\text{DV}} - \\log\\hat{\\E}_Q e^{T}$',f:TD,color:C_D}].map(item=><div key={item.name}>
            <div style={panelTitle}><RichText text={item.label}/></div>
            <Plot x={[-4, 6]} y={[-6, 5]} equal={false} height={narrow ? 175 : 190} xStep={1} yStep={2} grid="major" ariaLabel={`${item.name}: ${en ? 'learned and optimal critics' : 'crítico aprendido y óptimo'}`}>
              <FunctionGraph f={Tstar} color="var(--ink-2)" width={2} dashed />
              <FunctionGraph f={item.f} color={item.color} width={2.5} samples={200} />
            </Plot>
          </div>)}
          <Legend items={[{label:'$\\log(p/q)$',color:'var(--ink-2)',kind:'dash'},{label:en?'learned critic in each named panel':'crítico aprendido en cada panel nombrado',color:C_N,kind:'line'}]} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'KL estimate during training' : 'Estimación de la KL durante el entrenamiento'}</div>
          {[1,2].map(i=><div key={i}><div style={panelTitle}>{i===1?'NWJ':'DV'}</div><LineChart series={[series[0],series[i]]} x={{ label: en ? 'iteration (log scale)' : 'iteración (escala logarítmica)', domain: [1, MAX_IT], log: true }} y={{ label: 'nats', domain: [-1, yTop] }} height={narrow ? 180 : 200} endDots /></div>)}
          <div style={panelTitle}>
            {rep ? `${rep.nwj.length} ${en ? 'repetitions trained to maximum' : 'repeticiones ajustadas hasta el máximo'}` : (en ? 'Repetitions (select “Repeat 20 times”)' : 'Repeticiones (pulsa «Repetir 20 veces»)')}
          </div>
          <Plot x={[sLo - 0.05 * span, sHi + 0.05 * span]} y={[-0.9, 1.9]} equal={false} height={124} grid={false} ticks={false} axes={false} ariaLabel={en ? "Estimates across repetitions" : "Estimaciones en las repeticiones"}>
            <Segment from={[sLo - span, -0.35]} to={[sHi + span, -0.35]} color="var(--viz-axis)" width={1} />
            {[sLo, (sLo + sHi) / 2, sHi].map((v) => (
              <PlotText key={v} at={[v, -0.35]} anchor={v === sLo ? 'start' : v === sHi ? 'end' : 'middle'} offset={[0, 11]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
                {fmt(v, 2)}
              </PlotText>
            ))}
            <Segment from={[KL, -0.35]} to={[KL, 1.75]} color="var(--ink-2)" width={1.5} dashed />
            <PlotText at={[KL, 1.75]} offset={[0, -2]} style={{ fontSize: 10.5 }}>
              KL
            </PlotText>
            {rep &&
              rep.nwj.map((v, i) => (
                <g key={`n${i}`}>
                  {Number.isFinite(v) && <PointMark at={[cl(v), 1.15 + ((i % 5) - 2) * 0.06]} color={C_N} r={3.5} />}
                  <PointMark at={[cl(rep.nwjEx[i]), 1.15 + ((i % 5) - 2) * 0.06]} color={C_N} r={3.5} hollow />
                </g>
              ))}
            {rep &&
              rep.dv.map((v, i) => (
                <g key={`d${i}`}>
                  {Number.isFinite(v) && <PointMark at={[cl(v), 0.35 + ((i % 5) - 2) * 0.06]} color={C_D} r={3.5} />}
                  <PointMark at={[cl(rep.dvEx[i]), 0.35 + ((i % 5) - 2) * 0.06]} color={C_D} r={3.5} hollow />
                </g>
              ))}
            <PlotText at={[sLo - 0.05 * span, 1.15]} anchor="start" offset={[2, -14]} style={{ fontSize: 10.5, fill: C_N }}>
              NWJ
            </PlotText>
            <PlotText at={[sLo - 0.05 * span, 0.35]} anchor="start" offset={[2, -14]} style={{ fontSize: 10.5, fill: C_D }}>
              DV
            </PlotText>
          </Plot>
          <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.1rem 0.25rem 0' }}>{en ? 'Filled: sample value. Hollow: exact bound value for the learned critic. Values outside the scale (including −∞) are drawn at the edge.' : 'Rellenos: valor con las muestras. Huecos: valor exacto de la cota para el crítico aprendido. Los que se salen de la escala (incluido −∞) se dibujan en el borde.'}</div>
        </div>
      </div>
    </Widget>
  );
}
