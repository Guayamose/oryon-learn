import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Legend, RichText, Callout, Button } from '@/widgets/kit';
import { Frame, ReadRow, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, areaPath, rng, f2, pctf, ivl, tInv, zOf, POPS, type Pop } from './lib';

/*
  Interactivo 4 de m05-l09: confianza frente a predicción.
  Pregunta: ¿por qué el intervalo para la media se encoge con n y el de la siguiente observación no?
  Izquierda: una muestra, la densidad de la población y los tres intervalos al 95 %: de confianza para la media
  (x̄ ± t·s/√n), de predicción normal (x̄ ± t·s·√(1+1/n)) y de predicción por estadísticos de orden [X_(j), X_(n+1−j)],
  con j = ⌊(n+1)·α/2⌋ (si j = 0, o sea n < 39, solo cabe [mín, máx] y la cobertura es (n−1)/(n+1)).
  Derecha: la anchura esperada de cada uno (en desviaciones típicas) en función de n, con el n actual marcado.
  Lecturas: cobertura de la observación siguiente por simulación (con el reparto por encima/por debajo) y la cobertura
  EXACTA del intervalo por estadísticos de orden, (n + 1 − 2j)/(n + 1), que no depende de la población.
*/

const NS = [5, 10, 20, 39, 60, 100, 200, 500, 1000, 2000];
const ALPHA = 0.05;
const C_CI = 'var(--viz-1)';
const C_PN = 'var(--viz-2)';
const C_PO = 'var(--viz-5)';

const POP_OPTS = (Object.keys(POPS) as Pop[]).map((k) => ({ value: k, label: POPS[k].label }));

const jOf = (n: number) => Math.floor(((n + 1) * ALPHA) / 2);

interface Sim {
  covNormal: number;
  above: number;
  below: number;
  covOrder: number;
  covCI: number;
  R: number;
}

function simulate(pop: Pop, n: number, seed: number): Sim {
  const info = POPS[pop];
  const g = rng(seed);
  const R = Math.max(500, Math.min(4000, Math.floor(2e6 / n)));
  const tq = tInv(1 - ALPHA / 2, n - 1);
  const j = Math.max(1, jOf(n));
  let cN = 0;
  let ab = 0;
  let be = 0;
  let cO = 0;
  let cC = 0;
  const buf = new Float64Array(n);
  for (let r = 0; r < R; r++) {
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const d = info.draw(g) - info.mean;
      buf[i] = d;
      s1 += d;
      s2 += d * d;
    }
    const m = s1 / n;
    const s = Math.sqrt(Math.max(0, (s2 - n * m * m) / (n - 1)));
    const nw = info.draw(g) - info.mean;
    const hwP = tq * s * Math.sqrt(1 + 1 / n);
    if (nw > m + hwP) ab++;
    else if (nw < m - hwP) be++;
    else cN++;
    if (Math.abs(nw - m) <= (tq * s) / Math.sqrt(n)) cC++;
    buf.sort();
    if (buf[j - 1] <= nw && nw <= buf[n - j]) cO++;
  }
  return { covNormal: cN / R, above: ab / R, below: be / R, covOrder: cO / R, covCI: cC / R, R };
}

export default function PredictionVsConfidence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [pop, setPop] = useState<Pop>('normal');
  const [nIdx, setNIdx] = useState(2);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 240);

  const n = NS[nIdx];
  const info = POPS[pop];
  const tag = pop === 'normal' ? 1 : pop === 'expo' ? 2 : 3;
  const j = jOf(n);
  const jj = Math.max(1, j);
  const orderCov = (n + 1 - 2 * jj) / (n + 1);
  const tq = tInv(1 - ALPHA / 2, n - 1);

  // una muestra
  const sample = useMemo(() => {
    const g = rng(seed * 313 + tag * 11 + n);
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = info.draw(g);
    let m = 0;
    for (let i = 0; i < n; i++) m += x[i];
    m /= n;
    let v = 0;
    for (let i = 0; i < n; i++) v += (x[i] - m) ** 2;
    const s = Math.sqrt(v / (n - 1));
    const srt = Float64Array.from(x).sort();
    return {
      x,
      m,
      s,
      ci: [m - (tq * s) / Math.sqrt(n), m + (tq * s) / Math.sqrt(n)] as [number, number],
      pn: [m - tq * s * Math.sqrt(1 + 1 / n), m + tq * s * Math.sqrt(1 + 1 / n)] as [number, number],
      po: [srt[jj - 1], srt[n - jj]] as [number, number],
    };
  }, [seed, tag, n, info, tq, jj]);

  const sim = useMemo(() => simulate(pop, n, 4242 + tag * 97 + n), [pop, n, tag]);

  // anchuras esperadas frente a n
  const curves = useMemo(() => {
    const grid = Array.from({ length: 161 }, (_, i) => Math.round(5 * (2000 / 5) ** (i / 160)));
    const ci: number[] = [];
    const pn: number[] = [];
    const po: number[] = [];
    for (const k of grid) {
      const t = tInv(1 - ALPHA / 2, k - 1);
      ci.push((2 * t) / Math.sqrt(k));
      pn.push(2 * t * Math.sqrt(1 + 1 / k));
      const q = Math.max(1, jOf(k));
      po.push((info.q(1 - q / (k + 1)) - info.q(q / (k + 1))) / info.sd);
    }
    return { grid, ci, pn, po };
  }, [info]);
  const wCI = (2 * tq) / Math.sqrt(n);
  const wPN = 2 * tq * Math.sqrt(1 + 1 / n);
  const wPO = (info.q(1 - jj / (n + 1)) - info.q(jj / (n + 1))) / info.sd;
  const wLimit = (info.q(1 - ALPHA / 2) - info.q(ALPHA / 2)) / info.sd;

  // panel A: densidad y muestra
  const hA = narrow ? 230 : 250;
  const mA = { l: 14, r: 14, t: 12, b: 34 };
  const x0 = pop === 'normal' ? -3.6 : 0;
  const a1 = pop === 'normal' ? 3.6 : Math.min(info.q(0.995), 12);
  const sxA = scaleOf(x0, a1, mA.l, wA - mA.r);
  const grid = Array.from({ length: 241 }, (_, i) => x0 + ((a1 - x0) * i) / 240);
  const dens = grid.map((u) => info.pdf(u));
  const dmax = Math.max(...dens.filter((d) => Number.isFinite(d) && d < 1e3), 0.1);
  const barTop = mA.t + 4;
  const syA = scaleOf(0, dmax * 1.05, hA - mA.b - 6, mA.t + 74);
  const ticksA = linearTicks(x0, a1, narrow ? 4 : 6);
  const rows = [
    { key: 'ci', y: barTop + 8, lo: sample.ci[0], hi: sample.ci[1], c: C_CI },
    { key: 'pn', y: barTop + 26, lo: sample.pn[0], hi: sample.pn[1], c: C_PN },
    { key: 'po', y: barTop + 44, lo: sample.po[0], hi: sample.po[1], c: C_PO },
  ];

  // panel B: anchuras
  const hB = hA;
  const mB = { l: 40, r: 14, t: 12, b: 34 };
  const yMaxB = Math.max(...curves.pn, ...curves.po, wLimit) * 1.08;
  const lx = (k: number) => Math.log(k);
  const sxB = scaleOf(lx(5), lx(2000), mB.l, wB - mB.r);
  const syB = scaleOf(0, yMaxB, hB - mB.b, mB.t);
  const lxs = curves.grid.map(lx);
  const ticksBx = [5, 10, 20, 50, 100, 200, 500, 1000, 2000].map((k) => ({ v: lx(k), label: String(k) }));
  const ticksBy = linearTicks(0, yMaxB, 4).map((t) => ({ ...t, label: f2(t.v, 0) }));

  const reset = () => {
    setPop('normal');
    setNIdx(2);
    setSeed(1);
  };

  const status =
    j === 0
      ? { tone: 'warn' as const, text: en ? `With $n = ${n}$, there is no 95% prediction interval based on order statistics: even $[X_{(1)}, X_{(n)}]$ falls short (its coverage is $(n - 1)/(n + 1)$, or ${pctf(orderCov)}). You need $n \\ge 39$.` : `Con $n = ${n}$ no existe un intervalo de predicción por estadísticos de orden al 95 %: ni siquiera $[X_{(1)}, X_{(n)}]$ llega (su cobertura es $(n - 1)/(n + 1)$, es decir, ${pctf(orderCov)}). Hacen falta $n \\ge 39$.` }
      : Math.abs(sim.above - sim.below) > 0.02
        ? { tone: 'warn' as const, text: en ? `The normal prediction interval misses mostly on the same side (${pctf(sim.above)} above, ${pctf(sim.below)} below), although its total coverage is ${pctf(sim.covNormal)}. The order interval splits misses equally by construction.` : `El intervalo de predicción normal falla casi siempre del mismo lado (${pctf(sim.above)} por encima, ${pctf(sim.below)} por debajo) aunque cubra el ${pctf(sim.covNormal)} en total. El de orden reparte los fallos a partes iguales por construcción.` }
        : { tone: 'good' as const, text: en ? `For data like these, the normal prediction interval covers ${pctf(sim.covNormal)} and distributes misses evenly; the order interval guarantees ${pctf(orderCov)} without assumptions about the population.` : `Con datos así el intervalo de predicción normal cubre el ${pctf(sim.covNormal)} y reparte bien los fallos; el de orden garantiza el ${pctf(orderCov)} sin suponer nada de la población.` };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase $n$: the blue interval (for the mean) shrinks almost to a point, but the prediction intervals do not fall below $\\approx 2 \\times 1.96\\,\\sigma$. Switch to exponential or lognormal and compare coverage above and below." : "Sube $n$: el intervalo azul (la media) se estrecha hasta ser casi un punto, pero los de predicción no bajan de $\\approx 2 \\times 1.96\\,\\sigma$. Cambia a exponencial o lognormal y mira la cobertura por encima y por debajo."}
      controls={
        <>
          <Segmented label={en ? "Population" : "Población"} value={pop} options={POP_OPTS.map(o => ({ ...o, label: en && o.value === 'expo' ? 'Exponential' : o.label }))} onChange={setPop} />
          <Slider label={en ? "Sample size $n$" : "Tamaño muestral $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <ReadRow label={en ? "Width in standard deviations: mean CI | normal prediction | order prediction" : "Anchura en desviaciones típicas: IC media | predicción normal | predicción orden"} value={`${f2(wCI, 2)} | ${f2(wPN, 2)} | ${f2(wPO, 2)}`} />
          <ReadRow label={en ? "Normal prediction: covers next observation" : "Predicción normal: cubre la siguiente observación"} value={en ? `${pctf(sim.covNormal)} (above ${pctf(sim.above)} | below ${pctf(sim.below)})` : `${pctf(sim.covNormal)} (por encima ${pctf(sim.above)} | por debajo ${pctf(sim.below)})`} color={C_PN} emphasis />
          <ReadRow label={en ? "Order prediction: exact | simulated coverage" : "Predicción por orden: cobertura exacta | simulada"} value={`${pctf(orderCov, 2)} | ${pctf(sim.covOrder)}`} color={C_PO} emphasis />
          <ReadRow label={en ? "Using the mean CI for prediction" : "Si usaras el IC de la media para predecir"} value={en ? `covers only ${pctf(sim.covCI)}` : `cubre solo el ${pctf(sim.covCI)}`} color={C_CI} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.4rem 1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `A sample of $n = ${n}$ and its three 95% intervals` : `Una muestra de $n = ${n}$ y sus tres intervalos al 95 %`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={ticksA} yTicks={[]} xLabel={en ? "variable value" : "valor de la variable"} ariaLabel={en ? "Population density, sample, and confidence and prediction intervals" : "Densidad de la población, la muestra y los intervalos de confianza y de predicción"}>
              <path d={areaPath(grid, dens.map((d) => Math.min(d, dmax * 1.05)), 0, sxA, syA)} fill="var(--ink-3)" fillOpacity={0.16} />
              <path d={linePath(grid, dens.map((d) => Math.min(d, dmax * 1.05)), sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} />
              {Array.from(sample.x).slice(0, 400).map((v, i) => (
                <line key={i} x1={sxA(v)} x2={sxA(v)} y1={hA - mA.b - 6} y2={hA - mA.b + 1} stroke="var(--ink-2)" strokeWidth={1} opacity={0.4} />
              ))}
              <line x1={sxA(info.mean)} x2={sxA(info.mean)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="2 3" />
              {rows.map((r) => (
                <line key={r.key} x1={sxA(r.lo)} x2={sxA(r.hi)} y1={r.y} y2={r.y} stroke={r.c} strokeWidth={7} strokeLinecap="round" />
              ))}
              <rect x={sxA(sample.m) - 3} y={rows[0].y - 3} width={6} height={6} fill="var(--viz-surface)" stroke={C_CI} strokeWidth={1.6} transform={`rotate(45 ${sxA(sample.m)} ${rows[0].y})`} />
            </Frame>
          </div>
          <div style={{ ...panelTitle, fontWeight: 400 }}>
            <RichText text={en ? `CI ${ivl(sample.ci[0], sample.ci[1], 2)} · normal prediction ${ivl(sample.pn[0], sample.pn[1], 2)} · order ${ivl(sample.po[0], sample.po[1], 2)}` : `IC ${ivl(sample.ci[0], sample.ci[1], 2)} · predicción normal ${ivl(sample.pn[0], sample.pn[1], 2)} · orden ${ivl(sample.po[0], sample.po[1], 2)}`} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Typical width (in standard deviations $\\sigma$) versus $n$" : "Anchura típica (en desviaciones típicas $\\sigma$) frente a $n$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame
              width={wB}
              height={hB}
              m={mB}
              sx={sxB}
              sy={syB}
              xTicks={ticksBx}
              yTicks={ticksBy}
              xLabel={en ? "n (log scale)" : "n (escala logarítmica)"}
              ariaLabel={en ? "Width of confidence and prediction intervals versus sample size" : "Anchura de los intervalos de confianza y de predicción en función del tamaño muestral"}
              overlay={<SvgText x={wB - mB.r - 4} y={syB(wLimit) - 6} anchor="end" color="var(--ink-2)" size={10.5}>{en ? (narrow ? `central 95%: ${f2(wLimit, 2)}` : `central 95% of population: ${f2(wLimit, 2)}`) : (narrow ? `95 % central: ${f2(wLimit, 2)}` : `95 % central de la población: ${f2(wLimit, 2)}`)}</SvgText>}
            >
              <line x1={mB.l} x2={wB - mB.r} y1={syB(wLimit)} y2={syB(wLimit)} stroke="var(--ink-3)" strokeDasharray="5 4" />
              <path d={linePath(lxs, curves.pn, sxB, syB)} fill="none" stroke={C_PN} strokeWidth={2.2} />
              <path d={linePath(lxs, curves.po, sxB, syB)} fill="none" stroke={C_PO} strokeWidth={2.2} strokeDasharray="6 3" />
              <path d={linePath(lxs, curves.ci, sxB, syB)} fill="none" stroke={C_CI} strokeWidth={2.4} />
              <line x1={sxB(lx(n))} x2={sxB(lx(n))} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="2 3" />
              <circle cx={sxB(lx(n))} cy={syB(wCI)} r={4} fill={C_CI} stroke="var(--viz-surface)" strokeWidth={1.2} />
              <circle cx={sxB(lx(n))} cy={syB(wPN)} r={4} fill={C_PN} stroke="var(--viz-surface)" strokeWidth={1.2} />
              <circle cx={sxB(lx(n))} cy={syB(wPO)} r={4} fill={C_PO} stroke="var(--viz-surface)" strokeWidth={1.2} />
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'CI for the mean' : 'IC para la media', color: C_CI, kind: 'line' },
            { label: en ? 'normal prediction' : 'predicción normal', color: C_PN, kind: 'line' },
            { label: en ? 'order prediction' : 'predicción por orden', color: C_PO, kind: 'line' },
            { label: en ? 'true mean' : 'media verdadera', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
