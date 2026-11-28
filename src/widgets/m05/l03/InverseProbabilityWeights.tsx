import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  sig,
  intFmt,
  rng,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  normalsOf,
  densityOf,
  densityPaths,
  quantileSorted,
  kishN,
} from './lib';

/*
  Interactivo 4 de m05-l03: pesos inversos a la probabilidad de inclusión y tamaño efectivo de Kish.
  Pregunta: si las unidades entran con probabilidades desiguales (π_i crece con una covariable x que también mueve y),
  ¿cuánto sesga la media simple, qué arregla ponderar por 1/π_i y cuánto cuesta en varianza cuando los pesos se disparan?
  Población de N = 2000 con x ~ N(0, 1) e y = 50 + 10 x + ruido. Muestreo de Poisson con π_i ∝ exp(γ x_i). Se comparan cuatro
  estimadores de la media en 1000 repeticiones: la media simple, Horvitz-Thompson, Hájek y Hájek con pesos recortados.
*/

const N = 2000;
const REPS = 1000;
const XS = normalsOf(rng(11), N);
const EPS = normalsOf(rng(12), N);
const Y = XS.map((x, i) => 50 + 10 * x + 6 * EPS[i]);
const MU = Y.reduce((a, b) => a + b, 0) / N;

const COL = { naive: 'var(--viz-8)', ht: 'var(--viz-4)', hajek: 'var(--viz-1)', trim: 'var(--viz-3)' };
type EKey = 'naive' | 'ht' | 'hajek' | 'trim';
const LABEL: Record<EKey, string> = { naive: 'media simple', ht: 'Horvitz-Thompson', hajek: 'Hájek', trim: 'Hájek con pesos recortados' };

function inclusion(gamma: number, nbar: number): Float64Array {
  const e = XS.map((x) => Math.exp(gamma * x));
  const tot = e.reduce((a, b) => a + b, 0);
  const pi = new Float64Array(N);
  for (let i = 0; i < N; i++) pi[i] = Math.min(1, Math.max(1e-6, (nbar * e[i]) / tot));
  return pi;
}

interface Sim {
  est: Record<EKey, Float64Array>;
  bias: Record<EKey, number>;
  sd: Record<EKey, number>;
  rmse: Record<EKey, number>;
  kish: number;
  nAvg: number;
}

function simulate(pi: Float64Array, wcap: number, seed: number): Sim {
  const g = rng(seed * 7727 + Math.round(wcap * 10));
  const est = { naive: new Float64Array(REPS), ht: new Float64Array(REPS), hajek: new Float64Array(REPS), trim: new Float64Array(REPS) };
  const w = new Float64Array(N);
  const wt = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    w[i] = 1 / pi[i];
    wt[i] = Math.min(w[i], wcap);
  }
  let kishSum = 0;
  let nSum = 0;
  for (let r = 0; r < REPS; r++) {
    let cnt = 0;
    let sy = 0;
    let sw = 0;
    let sw2 = 0;
    let swy = 0;
    let stw = 0;
    let stwy = 0;
    for (let i = 0; i < N; i++) {
      if (g.uniform() < pi[i]) {
        cnt++;
        sy += Y[i];
        sw += w[i];
        sw2 += w[i] * w[i];
        swy += w[i] * Y[i];
        stw += wt[i];
        stwy += wt[i] * Y[i];
      }
    }
    est.naive[r] = cnt ? sy / cnt : MU;
    est.ht[r] = swy / N;
    est.hajek[r] = sw ? swy / sw : MU;
    est.trim[r] = stw ? stwy / stw : MU;
    kishSum += sw2 ? (sw * sw) / sw2 : 0;
    nSum += cnt;
  }
  const bias = {} as Record<EKey, number>;
  const sd = {} as Record<EKey, number>;
  const rmse = {} as Record<EKey, number>;
  (Object.keys(est) as EKey[]).forEach((k) => {
    let m = 0;
    for (let r = 0; r < REPS; r++) m += est[k][r];
    m /= REPS;
    let v = 0;
    for (let r = 0; r < REPS; r++) v += (est[k][r] - m) ** 2;
    v /= REPS - 1;
    bias[k] = m - MU;
    sd[k] = Math.sqrt(v);
    rmse[k] = Math.sqrt(v + (m - MU) ** 2);
  });
  return { est, bias, sd, rmse, kish: kishSum / REPS, nAvg: nSum / REPS };
}

export default function InverseProbabilityWeights({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const labelsEn: Record<EKey, string> = { naive: 'sample mean', ht: 'Horvitz-Thompson', hajek: 'Hájek', trim: 'Hájek with clipped weights' };
  const narrow = useNarrow();
  const [gamma, setGamma] = useState(1.2);
  const [nbar, setNbar] = useState(200);
  const [cap, setCap] = useState(8);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 240);

  const pi = useMemo(() => inclusion(gamma, nbar), [gamma, nbar]);
  const eN = useMemo(() => pi.reduce((a, b) => a + b, 0), [pi]);
  const wTyp = N / eN; // peso de una unidad «típica»: el de un MAS con el mismo tamaño esperado
  const wcap = cap * wTyp;
  const capOff = cap >= 40;
  const sim = useMemo(() => simulate(pi, capOff ? Infinity : wcap, seed), [pi, wcap, capOff, seed]);

  /* una muestra concreta para el panel A */
  const smp = useMemo(() => {
    const g = rng(seed * 313 + 5);
    const idx: number[] = [];
    for (let i = 0; i < N; i++) if (g.uniform() < pi[i]) idx.push(i);
    const w = idx.map((i) => 1 / pi[i]);
    let swy = 0;
    let sw = 0;
    let sy = 0;
    idx.forEach((i, j) => {
      swy += w[j] * Y[i];
      sw += w[j];
      sy += Y[i];
    });
    const sorted = [...w].sort((a, b) => b - a);
    return { idx, w, naive: sy / idx.length, hajek: swy / sw, sorted, kish: kishN(w) };
  }, [pi, seed]);

  /* ---------- panel A: dispersión x frente a y ---------- */
  const hA = narrow ? 250 : 270;
  const mA = { l: 36, r: 10, t: 10, b: 34 };
  const sxA = scaleOf(-3.2, 3.2, mA.l, wA - mA.r);
  const ys = Y.slice().sort((a, b) => a - b);
  const ylo = quantileSorted(ys, 0.002) - 2;
  const yhi = quantileSorted(ys, 0.998) + 2;
  const syA = scaleOf(ylo, yhi, hA - mA.b, mA.t);
  const shown = useMemo(() => Array.from({ length: 700 }, (_, i) => i), []);
  const wScale = (w: number) => Math.min(9, 1.8 + 2.2 * Math.sqrt(w / wTyp));

  /* ---------- panel B: distribuciones ---------- */
  const hB = narrow ? 230 : 250;
  const mB = { l: 12, r: 12, t: 10, b: 36 };
  const keys: EKey[] = ['naive', 'hajek', 'trim'];
  const all: number[] = [];
  (Object.keys(sim.est) as EKey[]).forEach((k) => {
    if (k === 'ht') return;
    const a = Array.from(sim.est[k]).sort((p, q) => p - q);
    all.push(quantileSorted(a, 0.01), quantileSorted(a, 0.99));
  });
  all.push(MU);
  const lo = Math.min(...all) - 1;
  const hi = Math.max(...all) + 1;
  const dens = keys.map((k) => densityOf(sim.est[k], lo, hi, 60));
  const ymaxB = 1.12 * Math.max(...dens.map((d) => Math.max(...d.ys)));
  const sxB = scaleOf(lo, hi, mB.l, wB - mB.r);
  const syB = scaleOf(0, ymaxB, hB - mB.b, mB.t);
  const paths = dens.map((d) => densityPaths(d.xs, d.ys, sxB, syB));

  /* ---------- panel C: los pesos mayores ---------- */
  const hC = 150;
  const mC = { l: 36, r: 10, t: 10, b: 24 };
  const top = Math.min(48, smp.sorted.length);
  const wmax = Math.max(smp.sorted[0] / wTyp, cap, 3);
  const sxC = scaleOf(0, top, mC.l, wB - mC.r);
  const syC = scaleOf(0, wmax * 1.05, hC - mC.b, mC.t);

  const reset = () => {
    setGamma(1.2);
    setNbar(200);
    setCap(8);
    setSeed(1);
  };

  const neffRatio = sim.kish / sim.nAvg;
  const calloutTxt =
    gamma < 0.05
      ? (en ? 'With $\\gamma = 0$, all units have equal inclusion probability: the sample mean, Hájek and clipped estimator agree. Horvitz-Thompson does not, because it divides by expected size and inherits variation in actual sample size. Increase $\\gamma$.' : 'Con $\\gamma = 0$ todas las unidades entran con la misma probabilidad: la media simple, Hájek y el recortado coinciden. Horvitz-Thompson no, porque divide por el tamaño esperado y hereda la fluctuación del tamaño real de la muestra (mira su desviación). Sube $\\gamma$.')
      : Math.abs(sim.bias.hajek) < 0.35 * Math.abs(sim.bias.naive) && sim.sd.hajek > 1.6 * sim.sd.naive
        ? (en ? `Weighting removes bias (${num(sim.bias.naive, 1)} becomes ${num(sim.bias.hajek, 2)}) but multiplies variance: Kish effective size is ${num(100 * neffRatio, 0)} % of actual size. Try clipping weights.` : `Ponderar elimina el sesgo (${num(sim.bias.naive, 1)} pasa a ${num(sim.bias.hajek, 2)}) pero la varianza se multiplica: el tamaño efectivo de Kish es el ${num(100 * neffRatio, 0)} % del real. Prueba a recortar los pesos.`)
        : (en ? 'With moderate selection, weights are similar and weighting costs little variance. Increase $\\gamma$ to see the tradeoff.' : 'Con una selección moderada los pesos son parecidos y ponderar casi no cuesta varianza. Aumenta $\\gamma$ para ver el compromiso.');

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Increase selection strength $\\gamma$: the sample mean becomes biased and weights shoot up. Then lower clipping to 2–3 to see the bias–variance tradeoff.' : 'Sube la fuerza de selección $\\gamma$: la media simple se sesga y los pesos se disparan. Después baja el recorte hasta el 2-3: comprobarás el compromiso entre sesgo y varianza.'}
      controls={
        <>
          <Slider label={en ? 'Selection strength $\\gamma$' : 'Fuerza de la selección $\\gamma$'} value={gamma} min={0} max={2.5} step={0.05} onChange={setGamma} format={(v) => num(v, 2)} />
          <Slider label={en ? 'Expected sample size' : 'Tamaño esperado de la muestra'} value={nbar} min={50} max={600} step={10} onChange={setNbar} format={(v) => String(v)} />
          <Slider label={en ? 'Weight clipping (multiples of typical weight)' : 'Recorte de pesos (en múltiplos del peso típico)'} value={cap} min={1} max={40} step={0.5} onChange={setCap} format={(v) => (v >= 40 ? (en ? 'no clipping' : 'sin recorte') : `${num(v, 1)}×`)} color="var(--viz-3)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample and 1000 new repetitions' : 'Otra muestra y otras 1000 repeticiones'}</Button>
        </>
      }
      readouts={
        <>
          {(['naive', 'ht', 'hajek', 'trim'] as EKey[]).map((k) => (
            <Readout key={k} label={en ? `${labelsEn[k]}: bias, deviation and root MSE` : `${LABEL[k]}: sesgo, desviación y raíz del ECM`} value={`${num(sim.bias[k], 2)}, ${num(sim.sd[k], 2)}, ${num(sim.rmse[k], 2)}`} color={COL[k]} emphasis={k === 'hajek'} />
          ))}
          <Readout label={en ? 'Average Kish effective size versus average $n$' : 'Tamaño efectivo de Kish (medio) frente a $n$ medio'} value={`${intFmt(sim.kish)} ${en ? 'versus' : 'frente a'} ${intFmt(sim.nAvg)}`} />
          <Readout label={en ? 'Maximum weight in this sample (in typical weights)' : 'Peso máximo de esta muestra (en pesos típicos)'} value={`${num(smp.sorted[0] / wTyp, 1)}×`} />
          <Callout tone="info">
            <RichText text={calloutTxt} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `A sample of ${smp.idx.length} units: larger points have greater weight $1/\\pi_i$` : `Una muestra de ${smp.idx.length} unidades: cuanto mayor es el punto, mayor es su peso $1/\\pi_i$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-3, 3, 6)} yTicks={linearTicks(ylo, yhi, 5)} xLabel={en ? 'covariate x' : 'covariable x'} yLabel="y" ariaLabel={en ? 'Population, selected sample with weights and means' : 'Población, muestra seleccionada con pesos y medias'}>
              {shown.map((i) => (
                <circle key={i} cx={sxA(XS[i])} cy={syA(Y[i])} r={1.4} fill="var(--ink-3)" opacity={0.3} />
              ))}
              {smp.idx.map((i, j) => (
                <circle key={i} cx={sxA(XS[i])} cy={syA(Y[i])} r={Math.round(wScale(smp.w[j]) * 100) / 100} fill="var(--viz-1)" opacity={0.5} stroke="var(--viz-1)" strokeWidth={0.8} />
              ))}
              <line x1={mA.l} x2={wA - mA.r} y1={syA(MU)} y2={syA(MU)} stroke="var(--ink)" strokeWidth={1.6} />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(smp.naive)} y2={syA(smp.naive)} stroke={COL.naive} strokeWidth={1.8} strokeDasharray="5 3" />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(smp.hajek)} y2={syA(smp.hajek)} stroke={COL.hajek} strokeWidth={1.8} />
              <SvgText x={wA - mA.r - 3} y={syA(MU) - 4} anchor="end" size={10.5} color="var(--ink)">
                {en ? 'population mean' : 'media poblacional'}
              </SvgText>
            </Frame>
          </div>
          <Legend
            items={[
              { label: en ? 'population (700 units)' : 'población (700 unidades)', color: 'var(--ink-3)', kind: 'dot' },
              { label: en ? 'sample' : 'muestra', color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? 'sample mean' : 'media simple', color: COL.naive, kind: 'dash' },
              { label: 'Hájek', color: COL.hajek, kind: 'line' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Distribution of each estimator across 1000 samples' : 'Distribución de cada estimador en 1000 muestras'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(lo, hi, narrow ? 4 : 5)} yTicks={[]} xLabel={en ? 'estimated mean' : 'estimación de la media'} ariaLabel={en ? 'Distribution of estimators' : 'Distribución de los estimadores'}>
              {keys.map((k, d) => (
                <g key={k}>
                  <path d={paths[d].area} fill={COL[k]} opacity={0.16} />
                  <path d={paths[d].line} fill="none" stroke={COL[k]} strokeWidth={k === 'hajek' ? 2.4 : 1.8} />
                </g>
              ))}
              <line x1={sxB(MU)} x2={sxB(MU)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.5} />
            </Frame>
          </div>
          <Legend
            items={[
              { label: en ? 'sample mean' : 'media simple', color: COL.naive, kind: 'line' },
              { label: 'Hájek', color: COL.hajek, kind: 'line' },
              { label: en ? 'clipped Hájek' : 'Hájek recortado', color: COL.trim, kind: 'line' },
              { label: en ? 'truth' : 'verdad', color: 'var(--ink)', kind: 'line' },
            ]}
          />
          <div style={panelTitle}>
            <RichText text={en ? `Top ${top} sample weights, in multiples of typical weight $N/\\mathbb{E}[n] = ${num(wTyp, 1)}$` : `Los ${top} pesos mayores de la muestra, en múltiplos del peso típico $N/\\mathbb{E}[n] = ${num(wTyp, 1)}$`} />
          </div>
          <Frame width={wB} height={hC} m={mC} sx={sxC} sy={syC} xTicks={[]} yTicks={linearTicks(0, wmax, 3)} ariaLabel={en ? 'Largest sample weights and clipping level' : 'Los mayores pesos de la muestra y el nivel de recorte'}>
            {smp.sorted.slice(0, top).map((w, i) => {
              const v = w / wTyp;
              const x0 = sxC(i) + 0.5;
              const bw = Math.max(1, (sxC(1) - sxC(0)) - 1.2);
              return <rect key={i} x={Math.round(x0 * 100) / 100} y={syC(v)} width={Math.round(bw * 100) / 100} height={Math.max(0, Math.round((syC(0) - syC(v)) * 100) / 100)} fill={!capOff && v > cap ? COL.trim : 'var(--viz-1)'} opacity={0.75} />;
            })}
            {!capOff && <line x1={mC.l} x2={wB - mC.r} y1={syC(cap)} y2={syC(cap)} stroke={COL.trim} strokeWidth={1.8} strokeDasharray="5 3" />}
            <line x1={mC.l} x2={wB - mC.r} y1={syC(1)} y2={syC(1)} stroke="var(--ink-3)" strokeWidth={1} />
          </Frame>
        </div>
      </div>
    </Widget>
  );
}
