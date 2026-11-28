import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, rng, f2, pctf, bigNum, logMultisets, type Tick } from './lib';

/*
  Interactivo 2 de m05-l16: qué es una remuestra.
  Una remuestra de n datos con reemplazo equivale al vector de recuentos (N_1, …, N_n) ~ Multinomial(n; 1/n, …, 1/n).
  Panel superior: los recuentos de la última remuestra sobre las n observaciones ordenadas (barras); las ausentes se marcan.
  Panel izquierdo: reparto de los recuentos de todas las remuestras acumuladas frente a la binomial B(n, 1/n) y a Poisson(1).
  Panel derecho: qué observación es el máximo de la remuestra. El máximo observado aparece con probabilidad 1 − (1 − 1/n)^n ≈ 0.632:
  el bootstrap de un máximo tiene un átomo enorme en el máximo observado.
*/

const NS = [5, 10, 20, 50, 100];
const KMAX = 7; // categorías 0..6 y «7 o más»
const JMAX = 6; // categorías de rango desde arriba 1ª..5ª y «6ª o menos»
const C_BAR = 'var(--viz-1)';
const C_ABS = 'var(--viz-8)';
const C_TH = 'var(--viz-5)';
const C_MAX = 'var(--viz-7)';

function binomPmf(n: number, k: number): number {
  const p = 1 / n;
  let lc = 0;
  for (let i = 1; i <= k; i++) lc += Math.log((n - k + i) / i);
  return Math.exp(lc + k * Math.log(p) + (n - k) * Math.log(1 - p));
}
const poisPmf = (k: number) => {
  let f = 1;
  for (let i = 2; i <= k; i++) f *= i;
  return Math.exp(-1) / f;
};

export default function ResampleCounts({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [nIdx, setNIdx] = useState(2);
  const [nRes, setNRes] = useState(300);
  const [refA, wA] = useWidth<HTMLDivElement>(640, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);
  const [refC, wC] = useWidth<HTMLDivElement>(320, 240);
  const n = NS[nIdx];

  const sim = useMemo(() => {
    const g = rng(n * 977 + 11);
    const cnt = new Float64Array(KMAX + 1);
    const top = new Float64Array(JMAX);
    let last = new Int32Array(n);
    let sumPresent = 0;
    for (let r = 0; r < nRes; r++) {
      const c = new Int32Array(n);
      for (let i = 0; i < n; i++) c[Math.floor(g.uniform() * n)]++;
      let present = 0;
      let mx = -1;
      for (let i = 0; i < n; i++) {
        if (c[i] > 0) {
          present++;
          mx = i;
        }
        cnt[Math.min(KMAX, c[i])]++;
      }
      sumPresent += present / n;
      top[Math.min(JMAX - 1, n - 1 - mx)]++;
      last = c;
    }
    return { cnt, top, last, meanPresent: sumPresent / nRes };
  }, [n, nRes]);

  const pAbsent = Math.pow(1 - 1 / n, n);
  const lastPresent = sim.last.reduce((a, c) => a + (c > 0 ? 1 : 0), 0);
  const maxC = Math.max(3, ...Array.from(sim.last));

  /* panel A: recuentos de la última remuestra */
  const hA = narrow ? 170 : 190;
  const mA = { l: 36, r: 10, t: 14, b: 38 };
  const sxA = scaleOf(0, n, mA.l, wA - mA.r);
  const syA = scaleOf(0, maxC + 1, hA - mA.b, mA.t);
  const barW = Math.max(1, (sxA(1) - sxA(0)) * 0.78);
  const barsA: ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const c = sim.last[i];
    const x = sxA(i + 0.5) - barW / 2;
    if (c > 0) barsA.push(<rect key={`a${i}`} x={x} y={syA(c)} width={barW} height={Math.max(0, syA(0) - syA(c))} fill={i === n - 1 ? C_MAX : C_BAR} fillOpacity={0.88} />);
    else barsA.push(<rect key={`a${i}`} x={x} y={syA(0) - 4} width={barW} height={4} fill={C_ABS} fillOpacity={0.9} />);
  }
  // la observación i (de 1 a n) se dibuja centrada en i − 0.5
  const ticksA: Tick[] = linearTicks(1, n, narrow ? 4 : 8).filter((t) => t.v >= 1 && Number.isInteger(t.v)).map((t) => ({ v: t.v - 0.5, label: t.label }));
  const yTicksA = Array.from({ length: Math.min(maxC, 8) + 1 }, (_, i) => ({ v: i, label: String(i) })).filter((_, i) => i % Math.max(1, Math.ceil(maxC / 5)) === 0);

  /* panel B: reparto de recuentos */
  const hB = narrow ? 210 : 230;
  const mB = { l: 40, r: 10, t: 14, b: 38 };
  const total = n * nRes;
  const emp = Array.from(sim.cnt, (v) => v / total);
  const binom = Array.from({ length: KMAX + 1 }, (_, k) => (k < KMAX ? binomPmf(n, k) : 1 - Array.from({ length: KMAX }, (_, j) => binomPmf(n, j)).reduce((a, b) => a + b, 0)));
  const pois = Array.from({ length: KMAX + 1 }, (_, k) => (k < KMAX ? poisPmf(k) : 1 - Array.from({ length: KMAX }, (_, j) => poisPmf(j)).reduce((a, b) => a + b, 0)));
  const yB = Math.max(0.5, Math.ceil(Math.max(...emp, ...binom) * 10) / 10 + 0.05);
  const sxB = scaleOf(0, KMAX + 1, mB.l, wB - mB.r);
  const syB = scaleOf(0, yB, hB - mB.b, mB.t);
  const ticksB: Tick[] = Array.from({ length: KMAX + 1 }, (_, k) => ({ v: k + 0.5, label: k < KMAX ? String(k) : `${KMAX}+` }));
  const gridB: Tick[] = Array.from({ length: Math.floor(yB * 10) + 1 }, (_, i) => ({ v: i / 10, label: `${i * 10} %` })).filter((_, i) => i % 2 === 0);

  /* panel C: rango del máximo remuestreado */
  const empTop = Array.from(sim.top, (v) => v / nRes);
  const thTop = Array.from({ length: JMAX }, (_, j) => {
    if (j < JMAX - 1) return j < n ? Math.pow((n - j) / n, n) - Math.pow(Math.max(0, n - j - 1) / n, n) : 0;
    return Math.pow(Math.max(0, n - (JMAX - 1)) / n, n);
  });
  const sxC = scaleOf(0, JMAX, mB.l, wC - mB.r);
  const syC = scaleOf(0, 1, hB - mB.b, mB.t);
  const ticksC: Tick[] = Array.from({ length: JMAX }, (_, j) => ({ v: j + 0.5, label: j === 0 ? (en ? "max" : 'máx') : j < JMAX - 1 ? `${j + 1}º` : `${JMAX}º…` }));
  const gridC: Tick[] = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: `${Math.round(v * 100)} %` }));

  const bw = (sx: (v: number) => number) => Math.max(2, (sx(1) - sx(0)) * 0.62);

  const barsB: ReactNode[] = [];
  const dotsB: ReactNode[] = [];
  for (let k = 0; k <= KMAX; k++) {
    const x = sxB(k + 0.5);
    barsB.push(<rect key={`b${k}`} x={x - bw(sxB) / 2} y={syB(emp[k])} width={bw(sxB)} height={Math.max(0, syB(0) - syB(emp[k]))} fill={C_BAR} fillOpacity={0.85} />);
    dotsB.push(<circle key={`p${k}`} cx={x + bw(sxB) * 0.0} cy={syB(pois[k])} r={5.5} fill="none" stroke="var(--ink)" strokeWidth={1.6} />);
    dotsB.push(<circle key={`q${k}`} cx={x} cy={syB(binom[k])} r={3.4} fill={C_TH} stroke="var(--viz-surface)" strokeWidth={1} />);
  }
  const barsC: ReactNode[] = [];
  const dotsC: ReactNode[] = [];
  for (let j = 0; j < JMAX; j++) {
    const x = sxC(j + 0.5);
    barsC.push(<rect key={`c${j}`} x={x - bw(sxC) / 2} y={syC(empTop[j])} width={bw(sxC)} height={Math.max(0, syC(0) - syC(empTop[j]))} fill={j === 0 ? C_MAX : C_BAR} fillOpacity={0.85} />);
    dotsC.push(<circle key={`t${j}`} cx={x} cy={syC(thTop[j])} r={3.8} fill={C_TH} stroke="var(--viz-surface)" strokeWidth={1} />);
  }

  const pMaxSim = empTop[0];
  const pMaxTh = 1 - pAbsent;
  const nMulti = Math.exp(logMultisets(n));

  const message =
    n >= 20
      ? `Con $n = ${n}$ cada remuestra contiene en media el ${pctf(1 - pAbsent, 1)} de los datos distintos y le falta el ${pctf(pAbsent, 1)}, ya muy cerca de los límites $1 - e^{-1} \\approx 63.2\\ \\%$ y $e^{-1} \\approx 36.8\\ \\%$. Por la misma cuenta, el máximo de una remuestra coincide con el máximo observado ${pctf(pMaxTh, 0)} de las veces, y el bootstrap de un máximo es una distribución con un átomo gigante.`
      : `Con $n = ${n}$ todavía se nota que la binomial (puntos magenta) no es la Poisson(1) (anillos): la aproximación $e^{-1}$ mejora al crecer $n$.`;

  const messageEn = n >= 20
    ? `With $n = ${n}$ each resample contains on average ${pctf(1 - pAbsent, 1)} distinct observations and misses ${pctf(pAbsent, 1)}, already close to limits $1 - e^{-1} \\approx 63.2\\ \\%$ and $e^{-1} \\approx 36.8\\ \\%$. By the same calculation, a resample maximum equals the observed maximum ${pctf(pMaxTh, 0)} of the time, so the bootstrap maximum distribution has a giant atom.`
    : `With $n = ${n}$ the binomial (magenta points) still differs visibly from Poisson(1) (rings): the $e^{-1}$ approximation improves as $n$ grows.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setNIdx(2);
        setNRes(300);
      }}
      hint={en ? "Inspect the last resample: some observations appear repeatedly (tall bars), others not at all (red mark). Accumulate thousands of resamples and compare with theory. Raise $n$ to 100: the missing fraction approaches $e^{-1}$." : "Mira la última remuestra: unas observaciones aparecen varias veces (barras altas) y otras no aparecen (marca roja). Acumula miles de remuestras y compara con la teoría. Sube $n$ hasta 100: la fracción de ausentes se pega a $e^{-1}$."}
      controls={
        <>
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setNRes((r) => r + 1)}>{en ? "+1 resample" : "+1 remuestra"}</Button>
            <Button onClick={() => setNRes((r) => r + 100)}>+100</Button>
            <Button onClick={() => setNRes((r) => r + 2000)}>+2000</Button>
            <Button onClick={() => setNRes(1)}>{en ? "Start over" : "Empezar de nuevo"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Accumulated resamples" : "Remuestras acumuladas"} value={String(nRes)} />
          <Readout label={en ? "Distinct observations in the last resample" : "Datos distintos en la última remuestra"} value={`${lastPresent} ${en ? "of" : "de"} ${n}`} />
          <Readout label={en ? "Fraction present: simulated | $1-(1-1/n)^n$" : "Fracción de datos presentes: simulada | $1-(1-1/n)^n$"} value={`${pctf(sim.meanPresent, 1)} | ${pctf(1 - pAbsent, 1)}`} emphasis color={C_BAR} />
          <Readout label={en ? "Observed maximum is resample maximum: simulated | theory" : "El máximo observado es el máximo de la remuestra: simulado | teoría"} value={`${pctf(pMaxSim, 1)} | ${pctf(pMaxTh, 1)}`} emphasis color={C_MAX} />
          <Readout label={en ? "Distinct resamples (multisets) $\\binom{2n-1}{n}$" : "Remuestras distintas (multiconjuntos) $\\binom{2n-1}{n}$"} value={bigNum(nMulti)} />
          <Callout tone="info">
            <RichText text={en ? messageEn : message} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Last resample: times each observation was selected (sorted smallest to largest; violet is the maximum)" : "Última remuestra: veces que se eligió cada observación (ordenadas de menor a mayor; violeta, el máximo)"} />
      </div>
      <div ref={refA} style={{ minWidth: 0 }}>
        <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={ticksA} yTicks={yTicksA} xLabel={en ? "observation (position in sorted sample)" : "observación (posición en la muestra ordenada)"} yLabel={en ? "count" : "veces"} ariaLabel={en ? "Number of times each observation appears in the last resample" : "Recuento de veces que cada observación aparece en la última remuestra"}>
          {barsA}
        </Frame>
      </div>
      <div style={{ ...twoCols(narrow, 1), marginTop: '0.6rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "How often an observation appears across all resamples" : "Cuántas veces aparece una observación, en todas las remuestras"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={ticksB} yTicks={gridB} xLabel={en ? "times selected in a resample" : "veces elegida en una remuestra"} ariaLabel={en ? "Empirical count distribution versus binomial and Poisson 1" : "Reparto empírico de los recuentos frente a la binomial y a Poisson 1"}>
              {barsB}
              {dotsB}
              <SvgText x={sxB(0) + 2} y={syB(Math.max(emp[0], binom[0], pois[0], emp[1], binom[1], pois[1])) - 14} anchor="start" color="var(--ink-2)" size={10}>
                {`ausente: ${f2(100 * emp[0], 1)} %`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "simulated" : 'simulado'), color: C_BAR, kind: 'area' },
                { label: 'binomial B(n, 1/n)', color: C_TH, kind: 'dot' },
                { label: (en ? "Poisson(1) (rings)" : 'Poisson(1) (anillos)'), color: 'var(--ink)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Which observation is the resample maximum" : "Qué observación es el máximo de la remuestra"} />
          </div>
          <div ref={refC} style={{ minWidth: 0 }}>
            <Frame width={wC} height={hB} m={mB} sx={sxC} sy={syC} xTicks={ticksC} yTicks={gridC} xLabel={en ? "position of resampled maximum (from top)" : "posición del máximo remuestreado (desde arriba)"} ariaLabel={en ? "Probability that the resample maximum is each of the largest observations" : "Probabilidad de que el máximo de la remuestra sea cada una de las observaciones más altas"}>
              {barsC}
              {dotsC}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "simulated" : 'simulado'), color: C_BAR, kind: 'area' },
                { label: (en ? "observed maximum" : 'máximo observado'), color: C_MAX, kind: 'area' },
                { label: (en ? "theory" : 'teoría'), color: C_TH, kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
