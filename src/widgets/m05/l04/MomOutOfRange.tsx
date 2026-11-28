import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  stepPath,
  linearTicks,
  rng,
  f2,
  densityBins,
  type Tick,
} from './lib';

/*
  Interactivo 4 de m05-l04: el método de los momentos fuera de rango.
  Pregunta: ¿puede un estimador por momentos dar un valor que los propios datos descartan?
  Datos iid Unif(0, θ) con θ = 1. Estimador por momentos: 2X̄. Alternativas: el máximo y el máximo corregido (n + 1)/n · X₍ₙ₎.
  Arriba: una muestra concreta y las tres estimaciones (cualquier θ menor que el máximo es imposible).
  Abajo a la izquierda: la distribución muestral (R = 3000) de los tres estimadores.
  Abajo a la derecha: P(2X̄ < máximo) frente a n, que NO tiende a 0: tiende a 1/2.
*/

const R = 3000;
const R_CURVE = 2500;
const NS = [2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 80, 120, 200];
const LNS = NS.map((v) => Math.log10(v));

/** Dispersión vertical pseudoaleatoria y determinista (hash entero: idéntica en el servidor y en el navegador). */
const jit = (i: number) => Math.round(((Math.imul(i + 1, 2654435761) >>> 0) / 4294967296) * 100) / 100;

/** Una muestra concreta de n puntos de Unif(0, 1) con las tres estimaciones. */
function mkSample(n: number, id: number) {
  const g = rng(id * 977 + n * 13 + 3);
  const x = Array.from({ length: n }, () => g.uniform());
  const mx = Math.max(...x);
  const xb = x.reduce((s, v) => s + v, 0) / n;
  return { x, mx, mom: 2 * xb, cor: ((n + 1) / n) * mx };
}

/** Primera muestra (por identificador) en la que 2X̄ queda por debajo del máximo: el estado inicial ya enseña la paradoja. */
function firstBad(n: number) {
  for (let id = 1; id < 500; id++) {
    const s = mkSample(n, id);
    if (s.mom < s.mx) return id;
  }
  return 1;
}

export default function MomOutOfRange({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [n, setN] = useState(8);
  const [seed, setSeed] = useState(1);
  const [sampleId, setSampleId] = useState(() => firstBad(8));
  const [scale, setScale] = useState<'wide' | 'narrow'>('wide');
  const [refS, wS] = useWidth<HTMLDivElement>(640, 280);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);
  const [refC, wC] = useWidth<HTMLDivElement>(340, 240);

  /* ---------- una muestra ---------- */
  const one = useMemo(() => mkSample(n, sampleId), [n, sampleId]);

  /* ---------- R muestras ---------- */
  const sim = useMemo(() => {
    const g = rng(seed * 31337 + n * 101 + 9);
    const mom = new Float64Array(R);
    const mx = new Float64Array(R);
    const cor = new Float64Array(R);
    let bad = 0;
    for (let r = 0; r < R; r++) {
      let s = 0;
      let m = 0;
      for (let i = 0; i < n; i++) {
        const u = g.uniform();
        s += u;
        if (u > m) m = u;
      }
      mom[r] = (2 * s) / n;
      mx[r] = m;
      cor[r] = ((n + 1) / n) * m;
      if (mom[r] < m) bad++;
    }
    const ecm = (a: Float64Array) => a.reduce((s, v) => s + (v - 1) ** 2, 0) / R;
    const pBad = bad / R;
    return { mom, mx, cor, pBad, mcse: Math.sqrt((pBad * (1 - pBad)) / R), eMom: ecm(mom), eCor: ecm(cor), eMax: ecm(mx) };
  }, [n, seed]);

  /* ---------- P(inválido) frente a n ---------- */
  const curve = useMemo(() => {
    const g = rng(seed * 2711 + 5);
    return NS.map((nn) => {
      let bad = 0;
      for (let r = 0; r < R_CURVE; r++) {
        let s = 0;
        let m = 0;
        for (let i = 0; i < nn; i++) {
          const u = g.uniform();
          s += u;
          if (u > m) m = u;
        }
        if ((2 * s) / nn < m) bad++;
      }
      return bad / R_CURVE;
    });
  }, [seed]);

  /* ---------- panel de la muestra ---------- */
  const hS = narrow ? 170 : 160;
  const mS = { l: 16, r: 16, t: 14, b: 34 };
  const sxS = scaleOf(0, 1.4, mS.l, wS - mS.r);
  const yDots = hS - mS.b - 16;
  const impossible = one.mom < one.mx;
  const markerLabel = (x: number, label: string, row: number, color: string) => (
    <SvgText x={Math.min(Math.max(sxS(x), mS.l + 30), wS - mS.r - 30)} y={mS.t + 10 + row * 13} anchor="middle" color={color} size={10.5}>
      {label}
    </SvgText>
  );

  /* ---------- distribución muestral ---------- */
  const sdMom = 1 / Math.sqrt(3 * n);
  const sdCor = Math.sqrt(1 / (n * (n + 2)));
  const W = scale === 'wide' ? Math.max(3.4 * sdMom, 0.05) : Math.max(3.4 * sdCor, 0.01);
  const hB = narrow ? 250 : 290;
  const mB = { l: 12, r: 12, t: 20, b: 36 };
  const NB = 60;
  const lo = 1 - W;
  const hi = 1 + W;
  const dMom = densityBins(sim.mom, lo, hi, NB);
  const dMax = densityBins(sim.mx, lo, hi, NB);
  const dCor = densityBins(sim.cor, lo, hi, NB);
  let yMax = 0;
  for (const dd of [dMom.dens, dMax.dens, dCor.dens]) for (const q of dd) yMax = Math.max(yMax, q);
  yMax = Math.max(yMax * 1.08, 1);
  const sxB = scaleOf(lo, hi, mB.l, wB - mB.r);
  const syB = scaleOf(0, yMax, hB - mB.b, mB.t);

  /* ---------- curva de P(inválido) ---------- */
  const hC = narrow ? 250 : 290;
  const mC = { l: 40, r: 12, t: 20, b: 36 };
  const sxC = scaleOf(0, Math.log10(200), mC.l, wC - mC.r);
  const syC = scaleOf(0, 0.6, hC - mC.b, mC.t);
  const cTicks: Tick[] = [2, 5, 10, 30, 100, 200].map((v) => ({ v: Math.log10(v), label: String(v) }));

  const reset = () => {
    setN(8);
    setSeed(1);
    setSampleId(firstBad(8));
    setScale('wide');
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Any $\\theta$ below the observed maximum is impossible. Yet $2\\bar X$ often falls to its left; increase $n$ and watch the limiting frequency.' : 'Todo $\\theta$ menor que el máximo observado es imposible. Aun así, $2\\bar X$ cae a su izquierda con frecuencia; sube $n$ y mira hacia dónde tiende esa frecuencia.'}
      controls={
        <>
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={2} max={200} step={1} onChange={setN} format={(x) => String(x)} />
          <Segmented label={en ? 'Histogram scale' : 'Escala del histograma'} value={scale} options={[{ value: 'wide', label: en ? 'Wide (moments)' : 'Ancha (momentos)' }, { value: 'narrow', label: en ? 'Narrow (maximum)' : 'Estrecha (máximo)' }]} onChange={setScale} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={() => setSampleId((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch of' : 'Otra tanda de'} {R}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'This sample: max | $2\\bar X$ | corrected' : 'Esta muestra: máx | $2\\bar X$ | corregido'} value={`${f2(one.mx, 3)} | ${f2(one.mom, 3)} | ${f2(one.cor, 3)}`} />
          <Readout label={en ? 'Is $2\\bar X$ compatible with the data?' : '¿$2\\bar X$ es compatible con los datos?'} value={impossible ? (en ? 'no, it is < max' : 'no, es < máx') : (en ? 'yes, this time' : 'sí, esta vez')} color={impossible ? 'var(--viz-8)' : 'var(--viz-6)'} emphasis />
          <Readout label={en ? `Simulated $\\Pr(2\\bar X < X_{(n)})$, ${R} samples` : `$\\Pr(2\\bar X < X_{(n)})$ simulada, ${R} muestras`} value={`${f2(100 * sim.pBad, 1)} % ± ${f2(100 * sim.mcse, 1)}`} emphasis color="var(--viz-2)" />
          <Readout label={en ? 'MSE of $2\\bar X$ (simulated | exact $\\theta^2/(3n)$)' : 'ECM de $2\\bar X$ (simulado | exacto $\\theta^2/(3n)$)'} value={`${f2(sim.eMom, 5)} | ${f2(1 / (3 * n), 5)}`} />
          <Readout label={en ? 'Corrected MSE (simulated | exact $\\theta^2/(n(n+2))$)' : 'ECM del corregido (simulado | exacto $\\theta^2/(n(n+2))$)'} value={`${f2(sim.eCor, 5)} | ${f2(1 / (n * (n + 2)), 5)}`} color="var(--viz-1)" />
          <Readout label={en ? 'MSE ratio (theory: $(n+2)/3$)' : 'Cociente de ECM (teoría: $(n+2)/3$)'} value={`${f2(sim.eMom / sim.eCor, 2)} (${f2((n + 2) / 3, 2)})`} />
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.8rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `A sample of $n = ${n}$ points from $\\Unif(0, 1)$ and three estimates of $\\theta$` : `Una muestra de $n = ${n}$ puntos de $\\Unif(0, 1)$ y tres estimaciones de $\\theta$`} />
          </div>
          <div ref={refS} style={{ minWidth: 0 }}>
            <Frame width={wS} height={hS} m={mS} sx={sxS} sy={scaleOf(0, 1, hS - mS.b, mS.t)} xTicks={linearTicks(0, 1.4, 7)} yTicks={[]} xLabel={en ? 'value' : 'valor'} ariaLabel={en ? 'Uniform sample and estimates of theta' : 'Muestra de una uniforme y estimaciones de theta'}>
              <rect x={sxS(0)} y={mS.t} width={Math.max(0, sxS(one.mx) - sxS(0))} height={hS - mS.t - mS.b} fill="var(--viz-8)" fillOpacity={0.1} />
              {one.x.map((v, i) => (
                <circle key={i} cx={sxS(v)} cy={Math.round((yDots - jit(i) * 26) * 100) / 100} r={n > 80 ? 2.2 : 3.2} fill="var(--viz-1)" fillOpacity={0.7} />
              ))}
              <line x1={sxS(1)} x2={sxS(1)} y1={mS.t} y2={hS - mS.b} stroke="var(--ink)" strokeWidth={1.6} />
              <line x1={sxS(one.mx)} x2={sxS(one.mx)} y1={mS.t} y2={hS - mS.b} stroke="var(--viz-3)" strokeWidth={2.4} />
              <line x1={sxS(one.cor)} x2={sxS(one.cor)} y1={mS.t} y2={hS - mS.b} stroke="var(--viz-1)" strokeWidth={2.4} />
              <line x1={sxS(one.mom)} x2={sxS(one.mom)} y1={mS.t} y2={hS - mS.b} stroke={impossible ? 'var(--viz-8)' : 'var(--viz-2)'} strokeWidth={3} />
              {markerLabel(1, 'θ', 0, 'var(--ink)')}
              {markerLabel(one.mx, en ? 'max' : 'máx', 1, 'var(--viz-3)')}
              {markerLabel(one.cor, en ? 'corrected' : 'corregido', 2, 'var(--viz-1)')}
              {markerLabel(one.mom, impossible ? (en ? '2X̄: impossible' : '2X̄: imposible') : '2X̄', 3, impossible ? 'var(--viz-8)' : 'var(--viz-2)')}
              <SvgText x={mS.l + 6} y={hS - mS.b - 5} color="var(--viz-8)" size={10}>
                {en ? 'impossible θ' : 'θ imposible'}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={twoCols(narrow, 1.1)}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? `Sampling distribution of estimators with $n = ${n}$ (${R} samples)` : `Distribución muestral de los estimadores con $n = ${n}$ (${R} muestras)`} />
            </div>
            <div ref={refB} style={{ minWidth: 0 }}>
              <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(lo, hi, 5)} yTicks={[]} xLabel={en ? 'estimate of θ' : 'estimación de θ'} ariaLabel={en ? 'Sampling distributions of moments estimator, maximum and corrected maximum' : 'Distribución muestral del estimador por momentos, del máximo y del máximo corregido'}>
                <path d={stepPath(dMom.dens, lo, dMom.bw, sxB, syB)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} strokeLinejoin="round" />
                <path d={stepPath(dMax.dens, lo, dMax.bw, sxB, syB)} fill="none" stroke="var(--viz-3)" strokeWidth={2} strokeLinejoin="round" />
                <path d={stepPath(dCor.dens, lo, dCor.bw, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
                <line x1={sxB(1)} x2={sxB(1)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.6} />
              </Frame>
            </div>
            <div style={{ marginTop: '0.3rem' }}>
              <Legend
                items={[
                  { label: en ? '$2\\bar X$ (moments)' : '$2\\bar X$ (momentos)', color: 'var(--viz-2)', kind: 'line' },
                  { label: en ? 'maximum' : 'máximo', color: 'var(--viz-3)', kind: 'line' },
                  { label: en ? 'corrected maximum' : 'máximo corregido', color: 'var(--viz-1)', kind: 'line' },
                  { label: en ? 'truth $\\theta$' : 'verdad $\\theta$', color: 'var(--ink)', kind: 'line' },
                ]}
              />
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={en ? 'Probability of an impossible estimate, $\\Pr(2\\bar X < X_{(n)})$' : 'Probabilidad de una estimación imposible, $\\Pr(2\\bar X < X_{(n)})$'} />
            </div>
            <div ref={refC} style={{ minWidth: 0 }}>
              <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={cTicks} yTicks={linearTicks(0, 0.6, 6)} xLabel={en ? 'n (log scale)' : 'n (escala logarítmica)'} ariaLabel={en ? 'Probability that the moments estimator is below the maximum versus n' : 'Probabilidad de que el estimador por momentos quede por debajo del máximo según n'}>
                <line x1={mC.l} x2={wC - mC.r} y1={syC(0.5)} y2={syC(0.5)} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.4} />
                <SvgText x={wC - mC.r - 4} y={syC(0.5) - 6} anchor="end" color="var(--ink-2)" size={10.5}>
                  {en ? 'limit 1/2' : 'límite 1/2'}
                </SvgText>
                <path d={linePath(LNS, curve, sxC, syC)} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} strokeLinejoin="round" />
                {LNS.map((l, i) => (
                  <circle key={i} cx={sxC(l)} cy={syC(curve[i])} r={2.8} fill="var(--viz-2)" />
                ))}
                <line x1={sxC(Math.log10(n))} x2={sxC(Math.log10(n))} y1={mC.t} y2={hC - mC.b} stroke="var(--ink)" strokeWidth={1.2} strokeOpacity={0.7} />
                <circle cx={sxC(Math.log10(n))} cy={syC(sim.pBad)} r={5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={2} />
                <SvgText x={mC.l + 6} y={mC.t + 12} color="var(--ink-2)" size={10}>
                  {en ? 'n = 2: never (X₁ + X₂ ≥ max)' : 'n = 2: nunca (X₁ + X₂ ≥ máx)'}
                </SvgText>
              </Frame>
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
