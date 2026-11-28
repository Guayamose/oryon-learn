import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Player, Callout, Button, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, histPath, rng, f2, pctf, Qn, PhiInv, binomSf, binomPmf, twoCols } from './lib';

/*
  Interactivo 1 de m05-l10: bajo H0 el valor p es uniforme.
  Pregunta: ¿cómo se distribuye el valor p cuando se repite el experimento muchas veces?
  Dos escenarios con el mismo contraste unilateral de nivel 0.05:
    - «z (continuo)»: estadístico normal con desplazamiento δ = d√n bajo la alternativa. Con d = 0 (H0 cierta) el histograma es plano.
    - «Binomial exacto (discreto)»: X ~ Bin(n, π), H0: π = 0.5 frente a π > 0.5. El valor p solo toma n + 1 valores, el histograma
      es escalonado y la ECDF queda por debajo de la diagonal: el test es conservador.
  Se acumulan 4000 réplicas en tandas de 100. Lecturas: tasa de rechazo simulada y exacta al 0.05 y al 0.01. Con efecto > 0 aparece un
  pico cerca de 0 cuyo peso es la potencia.
*/

type Model = 'z' | 'binom';
const R = 4000;
const BATCH = 100;
const STEPS = R / BATCH;
const NB = 20; // clases del histograma, de anchura 0.05
const NZ = [5, 10, 20, 50, 100];
const ALPHA = 0.05;

const MODEL_OPTS = [
  { value: 'z' as Model, label: 'z (continuo)' },
  { value: 'binom' as Model, label: 'Binomial exacto (discreto)' },
];

interface Sim {
  p: Float64Array;
  /** P(p ≤ u) exacta */
  cdf: (u: number) => number;
  /** probabilidad exacta de cada clase (u_{b-1}, u_b] */
  binProb: Float64Array;
  /** valores de p posibles (solo binomial) */
  support: { p: number; mass: number }[] | null;
  nullTrue: boolean;
}

function simulate(model: Model, nIdx: number, d: number, nb: number, pi: number, seed: number): Sim {
  const g = rng(seed * 104729 + (model === 'z' ? 17 + nIdx * 13 + Math.round(d * 100) : 91 + nb * 7 + Math.round(pi * 1000)));
  const p = new Float64Array(R);
  if (model === 'z') {
    const delta = d * Math.sqrt(NZ[nIdx]);
    for (let r = 0; r < R; r++) p[r] = Qn(delta + g.normal());
    const cdf = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : Qn(PhiInv(1 - u) - delta));
    const binProb = new Float64Array(NB);
    for (let b = 0; b < NB; b++) binProb[b] = cdf((b + 1) / NB) - cdf(b / NB);
    return { p, cdf, binProb, support: null, nullTrue: delta === 0 };
  }
  const pk = Array.from({ length: nb + 1 }, (_, k) => binomSf(k, nb, 0.5));
  for (let r = 0; r < R; r++) {
    let x = 0;
    for (let i = 0; i < nb; i++) if (g.uniform() < pi) x++;
    p[r] = pk[x];
  }
  const support = pk.map((pv, k) => ({ p: pv, mass: binomPmf(k, nb, pi) })).sort((a, b) => a.p - b.p);
  const cdf = (u: number) => support.reduce((s, e) => (e.p <= u + 1e-12 ? s + e.mass : s), 0);
  const binProb = new Float64Array(NB);
  for (const e of support) binProb[Math.min(NB - 1, Math.max(0, Math.ceil(e.p * NB - 1e-9) - 1))] += e.mass;
  return { p, cdf, binProb, support, nullTrue: Math.abs(pi - 0.5) < 1e-9 };
}

export default function PValueUniform({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [model, setModel] = useState<Model>('z');
  const [nIdx, setNIdx] = useState(2);
  const [d, setD] = useState(0);
  const [nb, setNb] = useState(10);
  const [pi, setPi] = useState(0.5);
  const [seed, setSeed] = useState(1);
  const st = useStepper(STEPS, { interval: 160, startAtEnd: true });
  const [refL, wL] = useWidth<HTMLDivElement>(420, 240);
  const [refR, wR] = useWidth<HTMLDivElement>(300, 220);

  const sim = useMemo(() => simulate(model, nIdx, d, nb, pi, seed), [model, nIdx, d, nb, pi, seed]);
  const shown = (st.step + 1) * BATCH;

  const stats = useMemo(() => {
    const cnt = new Float64Array(NB);
    let le05 = 0;
    let le01 = 0;
    for (let r = 0; r < shown; r++) {
      const v = sim.p[r];
      cnt[Math.min(NB - 1, Math.max(0, Math.ceil(v * NB - 1e-9) - 1))]++;
      if (v <= ALPHA + 1e-12) le05++;
      if (v <= 0.01 + 1e-12) le01++;
    }
    const dens = new Float64Array(NB);
    for (let b = 0; b < NB; b++) dens[b] = cnt[b] / shown / (1 / NB);
    // ECDF en una rejilla fina
    const G = 200;
    const sorted = Array.from(sim.p.subarray(0, shown)).sort((a, b) => a - b);
    const ecdf = new Float64Array(G + 1);
    let j = 0;
    for (let i = 0; i <= G; i++) {
      const u = i / G;
      while (j < shown && sorted[j] <= u + 1e-12) j++;
      ecdf[i] = j / shown;
    }
    return { dens, le05: le05 / shown, le01: le01 / shown, ecdf };
  }, [sim, shown]);

  const reset = () => {
    setModel('z');
    setNIdx(2);
    setD(0);
    setNb(10);
    setPi(0.5);
    setSeed(1);
    st.setPlaying(false);
    st.setStep(STEPS - 1);
  };
  const restartWith = (fn: () => void) => {
    fn();
    st.setPlaying(false);
    st.setStep(STEPS - 1);
  };

  // ---- panel izquierdo: histograma
  const theoDens = Array.from(sim.binProb, (v) => v * NB);
  let peak = 1.3;
  for (let b = 0; b < NB; b++) peak = Math.max(peak, stats.dens[b] * 1.08, theoDens[b] * 1.08);
  const hH = narrow ? 240 : 290;
  const mH = { l: 40, r: 10, t: 14, b: 38 };
  const sxH = scaleOf(0, 1, mH.l, wL - mH.r);
  const syH = scaleOf(0, peak, hH - mH.b, mH.t);
  const bw = 1 / NB;
  const xTicksH = [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: String(v) }));
  const yTicksH = linearTicks(0, peak, 4);
  const theoStepX: number[] = [];
  const theoStepY: number[] = [];
  for (let b = 0; b < NB; b++) {
    theoStepX.push(b * bw, (b + 1) * bw);
    theoStepY.push(theoDens[b], theoDens[b]);
  }

  // ---- panel derecho: ECDF
  const hE = narrow ? 240 : 290;
  const mE = { l: 40, r: 10, t: 14, b: 38 };
  const sxE = scaleOf(0, 1, mE.l, wR - mE.r);
  const syE = scaleOf(0, 1, hE - mE.b, mE.t);
  const gridU = Array.from({ length: 201 }, (_, i) => i / 200);
  const ecdfPts = Array.from(stats.ecdf);
  const theoCdf = gridU.map((u) => sim.cdf(u));
  const tickE = [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: String(v) }));

  const mc = Math.sqrt((ALPHA * (1 - ALPHA)) / shown);
  const exact05 = sim.cdf(ALPHA);
  const exact01 = sim.cdf(0.01);
  const label05 = sim.nullTrue ? (en ? 'Type I error rate: P(p ≤ 0.05)' : 'Tasa de error de tipo I: P(p ≤ 0.05)') : (en ? 'Power: P(p ≤ 0.05)' : 'Potencia: P(p ≤ 0.05)');
  const attainable = sim.support ? sim.support.filter((e) => e.p <= ALPHA + 1e-12) : [];
  const biggest = attainable.length ? attainable[attainable.length - 1].p : 0;

  let note: { tone: 'info' | 'good' | 'warn'; text: string } | null = null;
  if (model === 'z' && sim.nullTrue) note = { tone: 'good', text: en ? 'When $H_0$ is true and the statistic is continuous, each bin of width 0.05 receives 5% of the p values: the histogram is flat and the empirical distribution follows the diagonal. Therefore rejecting at $p \\le 0.05$ is wrong 5% of the time.' : 'Con $H_0$ cierta y un estadístico continuo, cada clase de anchura 0.05 recibe el 5 % de los valores p: el histograma es plano y la función de distribución empírica sigue la diagonal. Por eso rechazar con $p \\le 0.05$ equivocará el 5 % de las veces.' };
  else if (model === 'z') note = { tone: 'info', text: en ? `With a real effect a peak appears close to 0 and the distribution rises above the diagonal. The area of the first bin, ${pctf(exact05)}, is the power of the test.` : `Con un efecto real aparece un pico pegado a 0 y la función de distribución se despega por encima de la diagonal. El área de la primera clase, el ${pctf(exact05)}, es la potencia del test.` };
  else if (sim.nullTrue)
    note = {
      tone: 'warn',
      text: en ? `The p value can take only ${nb + 1} values. The largest not exceeding 0.05 is ${f2(biggest, 4)}: rejecting at $p \\le 0.05$ is equivalent to rejecting at that actual level, not 0.05. The test is conservative and the distribution stays below the diagonal.` : `El valor p solo toma ${nb + 1} valores. El mayor que no supera 0.05 es ${f2(biggest, 4)}: rechazar con $p \\le 0.05$ equivale a rechazar con ese nivel real, no con 0.05. El test es conservador y la función de distribución queda por debajo de la diagonal.`,
    };
  else note = { tone: 'info', text: en ? 'With $\\theta > 0.5$, small p values gain mass but remain discrete: the histogram retains its jumps.' : 'Con $\\theta > 0.5$ los valores p pequeños ganan masa, pero siguen siendo discretos: el histograma conserva los saltos.' };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Start with $H_0$ true ($d = 0$) and press play. Then increase $d$. Finally switch to the binomial with $n = 10$ and $\\theta = 0.5$." : "Empieza con $H_0$ cierta ($d = 0$) y pulsa reproducir. Después sube $d$. Por último cambia a la binomial con $n = 10$ y $\\theta = 0.5$."}
      controls={
        <>
          <Segmented label={en ? "Statistic" : "Estadístico"} value={model} options={MODEL_OPTS.map(o => ({ ...o, label: en ? (o.value === 'z' ? 'z (continuous)' : 'Exact binomial (discrete)') : o.label }))} onChange={(v) => restartWith(() => setModel(v))} />
          {model === 'z' ? (
            <>
              <Slider label={en ? "Sample size $n$" : "Tamaño muestral $n$"} value={nIdx} min={0} max={NZ.length - 1} step={1} onChange={(v) => restartWith(() => setNIdx(Math.round(v)))} format={(v) => String(NZ[Math.round(v)])} />
              <Slider label={en ? "Effect $d$ (0 = $H_0$ true)" : "Efecto $d$ (0 = $H_0$ cierta)"} value={d} min={0} max={1} step={0.05} onChange={(v) => restartWith(() => setD(v))} format={(v) => f2(v, 2)} />
            </>
          ) : (
            <>
              <Slider label={en ? "Sample size $n$" : "Tamaño muestral $n$"} value={nb} min={5} max={50} step={1} onChange={(v) => restartWith(() => setNb(Math.round(v)))} format={(v) => String(v)} />
              <Slider label={en ? "True probability $\\theta$" : "Probabilidad verdadera $\\theta$"} value={pi} min={0.5} max={0.9} step={0.01} onChange={(v) => restartWith(() => setPi(v))} format={(v) => f2(v, 2)} />
            </>
          )}
          <Player stepper={st} label={(s) => en ? `${(s + 1) * BATCH} replicates` : `${(s + 1) * BATCH} réplicas`} />
          <div>
            <Button onClick={() => restartWith(() => setSeed((s) => s + 1))}>{en ? 'Another simulation' : 'Otra simulación'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Replicates" : "Réplicas"} value={String(shown)} />
          <Readout label={`${label05}: ${en ? 'simulated | exact' : 'simulada | exacta'}`} value={`${pctf(stats.le05)} ± ${f2(196 * mc, 1)} | ${pctf(exact05, 2)}`} emphasis color={sim.nullTrue && stats.le05 > ALPHA + 3 * mc ? 'var(--viz-8)' : undefined} />
          <Readout label={en ? "$P(p \\le 0.01)$: simulated | exact" : "$P(p \\le 0.01)$: simulada | exacta"} value={`${pctf(stats.le01)} | ${pctf(exact01, 2)}`} />
          {model === 'binom' && <Readout label={en ? "Distinct values $p$ can take" : "Valores distintos que puede tomar $p$"} value={String(nb + 1)} />}
          {note && (
            <Callout tone={note.tone}>
              <RichText text={note.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1.35)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Histogram of $p$ values (bins of 0.05; rejection region $p \\le 0.05$ in red)" : "Histograma de los valores $p$ (clases de 0.05; en rojo la región de rechazo $p \\le 0.05$)"} />
          </div>
          <div ref={refL} style={{ minWidth: 0 }}>
            <Frame width={wL} height={hH} m={mH} sx={sxH} sy={syH} xTicks={xTicksH} yTicks={yTicksH} xLabel={en ? "p value" : "valor p"} yLabel={en ? "density" : "densidad"} ariaLabel={en ? "Histogram of simulated p values with expected density" : "Histograma de los valores p simulados con la densidad esperada"}>
              <path d={histPath(stats.dens, 0, bw, sxH, syH)} fill="var(--viz-1)" fillOpacity={0.38} stroke="var(--viz-1)" strokeWidth={1} />
              <path d={histPath(stats.dens.map((v, b) => (b === 0 ? v : 0)), 0, bw, sxH, syH)} fill="var(--viz-8)" fillOpacity={0.45} stroke="none" />
              <path d={linePath(theoStepX, theoStepY, sxH, syH)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              <line x1={sxH(0)} x2={sxH(1)} y1={syH(1)} y2={syH(1)} stroke="var(--ink-3)" strokeDasharray="4 4" />
              <SvgText x={wL - mH.r - 4} y={syH(1) - 5} anchor="end" color="var(--ink-3)">
                {en ? 'uniform: 1' : 'uniforme: 1'}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Distribution function of $p$ versus the diagonal" : "Función de distribución de $p$ frente a la diagonal"} />
          </div>
          <div ref={refR} style={{ minWidth: 0 }}>
            <Frame width={wR} height={hE} m={mE} sx={sxE} sy={syE} xTicks={tickE} yTicks={tickE} xLabel="u" yLabel="P(p ≤ u)" ariaLabel={en ? "Empirical distribution function of p values versus the diagonal" : "Función de distribución empírica de los valores p frente a la diagonal"}>
              <line x1={sxE(0)} y1={syE(0)} x2={sxE(1)} y2={syE(1)} stroke="var(--ink-3)" strokeDasharray="4 4" />
              <path d={linePath(gridU, theoCdf, sxE, syE)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
              <path d={linePath(gridU, ecdfPts, sxE, syE)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
              <line x1={sxE(ALPHA)} x2={sxE(ALPHA)} y1={syE(0)} y2={syE(1)} stroke="var(--viz-8)" strokeDasharray="3 3" />
              <SvgText x={sxE(ALPHA) + 5} y={mE.t + 12} color="var(--viz-8)">
                0.05
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'replicates' : 'réplicas', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'rejections at p ≤ 0.05' : 'rechazos con p ≤ 0.05', color: 'var(--viz-8)', kind: 'area' },
            { label: en ? 'exact distribution' : 'distribución exacta', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? 'uniform / diagonal' : 'uniforme / diagonal', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
