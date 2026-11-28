import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, logTicks, linePath, rng, f2, pctf, POPS, bootReps, drawSample, sdOf, meanOf, sortedCopy, quantSorted, type Tick } from './lib';

/*
  Interactivo 3 de m05-l16: ¿cuántas réplicas?
  Un conjunto de datos fijo (n = 30, lognormal); 24 ejecuciones independientes del bootstrap, cada una con hasta 4000 réplicas.
  Panel izquierdo: el error estándar bootstrap con las primeras B réplicas, dividido por su valor «ideal» (B → ∞, aproximado con
  las 96 000 réplicas juntas), para las 24 ejecuciones; la banda es el rango entre los percentiles 10 y 90 de las ejecuciones y
  la línea discontinua la banda teórica del 80 %, 1 ± 1.28·sqrt((κ − 1)/(4B)), con κ la curtosis de la distribución bootstrap.
  Panel derecho: el intervalo percentil del 95 % que daría cada ejecución con la B elegida; la banda es el intervalo ideal.
  Lección: el error estándar se estabiliza con unos cientos de réplicas; los extremos del intervalo piden miles.
*/

const N = 30;
const R = 24;
const BMAX = 4000;
const GRID = [10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 4000];
const C_RUN = 'var(--viz-1)';
const C_TH = 'var(--viz-2)';
const C_SEL = 'var(--viz-5)';

export default function ReplicateConvergence({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [stat, setStat] = useState<'mean' | 'median'>('mean');
  const [gi, setGi] = useState(6);
  const [dataSeed, setDataSeed] = useState(1);
  const [runSeed, setRunSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(360, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 240);

  const sim = useMemo(() => {
    const x = drawSample(POPS.lognormal, N, rng(dataSeed * 101 + 7));
    const reps: Float64Array[] = [];
    for (let r = 0; r < R; r++) reps.push(bootReps(x, stat, BMAX, rng(dataSeed * 100003 + runSeed * 977 + r * 31 + 1)));
    const pooled = new Float64Array(R * BMAX);
    reps.forEach((a, r) => pooled.set(a, r * BMAX));
    const sp = sortedCopy(pooled);
    const total = pooled.length;
    const seRef = sdOf(pooled);
    const m = meanOf(pooled);
    let m4 = 0;
    for (let i = 0; i < total; i++) m4 += Math.pow(pooled[i] - m, 4);
    const kappa = m4 / total / Math.pow(seRef * Math.sqrt((total - 1) / total), 4);
    const qLoRef = quantSorted(sp, total, 0.025);
    const qHiRef = quantSorted(sp, total, 0.975);
    const dens = (p: number) => 0.02 / Math.max(1e-9, quantSorted(sp, total, Math.min(0.999, p + 0.01)) - quantSorted(sp, total, Math.max(0.001, p - 0.01)));
    const se: number[][] = [];
    const ql: number[][] = [];
    const qh: number[][] = [];
    for (let r = 0; r < R; r++) {
      const a: number[] = [];
      const b: number[] = [];
      const c: number[] = [];
      for (const bb of GRID) {
        a.push(sdOf(reps[r], bb));
        const s = sortedCopy(reps[r], bb);
        b.push(quantSorted(s, bb, 0.025));
        c.push(quantSorted(s, bb, 0.975));
      }
      se.push(a);
      ql.push(b);
      qh.push(c);
    }
    const ratio = se.map((row) => row.map((v) => v / seRef));
    const band = GRID.map((_, j) => {
      const col = ratio.map((row) => row[j]).sort((p, q) => p - q);
      return { lo: col[Math.round(0.1 * (R - 1))], hi: col[Math.round(0.9 * (R - 1))] };
    });
    return { seRef, kappa, qLoRef, qHiRef, fLo: dens(0.025), fHi: dens(0.975), ratio, band, ql, qh, sp, total };
  }, [stat, dataSeed, runSeed]);

  const B = GRID[gi];
  const cvEmp = sdOf(sim.ratio.map((row) => row[gi]));
  const cvTh = Math.sqrt((sim.kappa - 1) / (4 * B));
  const sdLo = sdOf(sim.ql.map((row) => row[gi])) / sim.seRef;
  const sdHi = sdOf(sim.qh.map((row) => row[gi])) / sim.seRef;
  const sdLoTh = Math.sqrt((0.025 * 0.975) / B) / sim.fLo / sim.seRef;
  const sdHiTh = Math.sqrt((0.025 * 0.975) / B) / sim.fHi / sim.seRef;

  const hP = narrow ? 240 : 270;
  const mA = { l: 40, r: 12, t: 14, b: 38 };
  const lgx = (v: number) => Math.log10(v);
  const sxA = scaleOf(lgx(10), lgx(BMAX), mA.l, wA - mA.r);
  const YLO = 0.5;
  const YHI = 1.6;
  const syA = scaleOf(YLO, YHI, hP - mA.b, mA.t);
  const xTicksA = logTicks(10, BMAX, (v) => String(v)).map((t) => ({ ...t, v: lgx(t.v) }));
  const yTicksA: Tick[] = [0.6, 0.8, 1, 1.2, 1.4, 1.6].map((v) => ({ v, label: f2(v, 1) }));
  const xs = GRID.map(lgx);

  const pathsA: ReactNode[] = sim.ratio.map((row, r) => <path key={r} d={linePath(xs, row, sxA, syA)} fill="none" stroke={C_RUN} strokeOpacity={0.35} strokeWidth={1.2} />);
  const bandPath =
    xs.map((x, j) => `${j ? 'L' : 'M'}${sxA(x)},${syA(Math.min(YHI, sim.band[j].hi))}`).join('') +
    xs
      .map((_, j) => xs.length - 1 - j)
      .map((j) => `L${sxA(xs[j])},${syA(Math.max(YLO, sim.band[j].lo))}`)
      .join('') +
    'Z';
  const Z80 = 1.2816; // la banda simulada va del percentil 10 al 90: ±1.28 desviaciones típicas
  const thUp = GRID.map((b) => 1 + Z80 * Math.sqrt((sim.kappa - 1) / (4 * b)));
  const thLo = GRID.map((b) => 1 - Z80 * Math.sqrt((sim.kappa - 1) / (4 * b)));

  /* panel derecho: intervalos de las 24 ejecuciones con B réplicas */
  const hQ = narrow ? 240 : 270;
  const lows = sim.ql.map((row) => row[gi]);
  const highs = sim.qh.map((row) => row[gi]);
  const lo = Math.min(sim.qLoRef - 0.9 * sim.seRef, ...lows) - 0.1 * sim.seRef;
  const hi = Math.max(sim.qHiRef + 0.9 * sim.seRef, ...highs) + 0.1 * sim.seRef;
  const sxQ = scaleOf(lo, hi, mA.l, wB - mA.r);
  const syQ = scaleOf(-0.5, R + 0.8, hQ - mA.b, mA.t); // margen arriba para el rótulo «ideal»

  const msg =
    B < 200
      ? `Con $B = ${B}$ el error estándar varía un ${pctf(cvEmp, 0)} entre ejecuciones (su coeficiente de variación), y los extremos del intervalo bailan más: su desviación entre ejecuciones es de ${f2(sdLo, 2)} y ${f2(sdHi, 2)} errores estándar. Dos analistas con los mismos datos darían intervalos distintos.`
      : B < 1000
        ? `Con $B = ${B}$ el error estándar es estable (CV ${pctf(cvEmp, 1)}), pero los extremos todavía se mueven ${f2(sdLo, 2)} y ${f2(sdHi, 2)} errores estándar entre ejecuciones.`
        : `Con $B = ${B}$ hasta los extremos del intervalo se mueven poco (${f2(sdLo, 2)} y ${f2(sdHi, 2)} errores estándar). Más réplicas ya no cambian el intervalo: lo que queda es el error estadístico de la muestra, que ningún $B$ elimina.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setStat('mean');
        setGi(6);
        setDataSeed(1);
        setRunSeed(1);
      }}
      hint={en ? "Move $B$ from 10 to 4000 and watch both figures. The standard error (left) settles quickly; the interval endpoints (right) take much longer. Switch to the median: it is a more irregular statistic and its endpoints are noisier." : "Mueve $B$ de 10 a 4000 y mira las dos figuras. El error estándar (izquierda) se agrupa pronto; los extremos del intervalo (derecha) tardan mucho más. Cambia a la mediana: es un estadístico más irregular y sus extremos son más ruidosos."}
      controls={
        <>
          <Segmented label={en ? "Statistic" : "Estadístico"} value={stat} options={[{ value: 'mean', label: (en ? "mean" : 'media') }, { value: 'median', label: (en ? "median" : 'mediana') }]} onChange={(v) => setStat(v as 'mean' | 'median')} />
          <Slider label={en ? "Replicates $B$" : "Réplicas $B$"} value={gi} min={0} max={GRID.length - 1} step={1} onChange={(v) => setGi(Math.round(v))} format={(v) => String(GRID[Math.round(v)])} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setRunSeed((s) => s + 1)}>{en ? "Another 24 runs" : "Otras 24 ejecuciones"}</Button>
            <Button onClick={() => setDataSeed((s) => s + 1)}>{en ? "Different data" : "Otros datos"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Ideal standard error ($B \\to \\infty$)" : "Error estándar ideal ($B \\to \\infty$)"} value={f2(sim.seRef, 4)} />
          <Readout label={en ? "Ideal 95% percentile interval" : "Intervalo percentil ideal del 95 %"} value={`[${f2(sim.qLoRef, 3)}, ${f2(sim.qHiRef, 3)}]`} />
          <Readout label={en ? `Standard error CV with $B = ${B}$: simulated | theory` : `CV del error estándar con $B = ${B}$: simulado | teoría`} value={`${pctf(cvEmp, 1)} | ${pctf(cvTh, 1)}`} emphasis color={C_RUN} />
          <Readout label={en ? "Lower endpoint SD, in standard errors: simulated | theory" : "Sd del extremo inferior, en errores estándar: simulada | teoría"} value={`${f2(sdLo, 3)} | ${f2(sdLoTh, 3)}`} emphasis color={C_SEL} />
          <Readout label={en ? "Upper endpoint SD, in standard errors: simulated | theory" : "Sd del extremo superior, en errores estándar: simulada | teoría"} value={`${f2(sdHi, 3)} | ${f2(sdHiTh, 3)}`} />
          <Callout tone={B < 1000 ? 'warn' : 'good'}>
            <RichText text={en ? (B < 200 ? `With $B = ${B}$ the standard error varies ${pctf(cvEmp, 0)} across runs (its coefficient of variation), and interval endpoints vary more: their standard deviations across runs are ${f2(sdLo, 2)} and ${f2(sdHi, 2)} standard errors. Two analysts with the same data would obtain different intervals.` : B < 1000 ? `With $B = ${B}$ the standard error is stable (CV ${pctf(cvEmp, 1)}), but the endpoints still move ${f2(sdLo, 2)} and ${f2(sdHi, 2)} standard errors between runs.` : `With $B = ${B}$ even the interval endpoints move little (${f2(sdLo, 2)} and ${f2(sdHi, 2)} standard errors). More replicates no longer change the interval: what remains is the sampling error, which no $B$ removes.`) : msg} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Bootstrap standard error with $B$ replicates, divided by its ideal value (24 runs)" : "Error estándar bootstrap con $B$ réplicas, dividido por su valor ideal (24 ejecuciones)"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mA} sx={sxA} sy={syA} xTicks={xTicksA} yTicks={yTicksA} xLabel={en ? "replicates B (logarithmic scale)" : "réplicas B (escala logarítmica)"} ariaLabel={en ? "Convergence of the bootstrap standard error as the number of replicates increases" : "Convergencia del error estándar bootstrap al aumentar el número de réplicas"}>
              <path d={bandPath} fill={C_RUN} fillOpacity={0.14} />
              {pathsA}
              <line x1={sxA(lgx(10))} x2={sxA(lgx(BMAX))} y1={syA(1)} y2={syA(1)} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="4 3" />
              <path d={linePath(xs, thUp, sxA, syA)} fill="none" stroke={C_TH} strokeWidth={2} strokeDasharray="6 3" />
              <path d={linePath(xs, thLo, sxA, syA)} fill="none" stroke={C_TH} strokeWidth={2} strokeDasharray="6 3" />
              <line x1={sxA(lgx(B))} x2={sxA(lgx(B))} y1={mA.t} y2={hP - mA.b} stroke={C_SEL} strokeWidth={2.2} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "one run" : 'una ejecución'), color: C_RUN, kind: 'line' },
                { label: (en ? "10th to 90th percentiles" : 'percentiles 10 a 90'), color: C_RUN, kind: 'area' },
                { label: (en ? "theory: 1 ± 1.28·√((κ−1)/4B)" : 'teoría: 1 ± 1.28·√((κ−1)/4B)'), color: C_TH, kind: 'dash' },
                { label: (en ? "selected B" : 'B elegido'), color: C_SEL, kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `95% percentile interval from each run with $B = ${B}$` : `Intervalo percentil del 95 % de cada ejecución con $B = ${B}$`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hQ} m={mA} sx={sxQ} sy={syQ} xTicks={linearTicks(lo, hi, narrow ? 4 : 5)} yTicks={[]} xLabel={`${stat === 'mean' ? (en ? "mean" : 'media') : (en ? "median" : 'mediana')} ${en ? '(data units)' : '(unidades de los datos)'}`} ariaLabel={en ? "Percentile intervals obtained from twenty-four runs with the same number of replicates" : "Intervalos percentil obtenidos por veinticuatro ejecuciones con el mismo número de réplicas"}>
              <rect x={sxQ(sim.qLoRef)} y={mA.t} width={Math.max(0, sxQ(sim.qHiRef) - sxQ(sim.qLoRef))} height={hQ - mA.b - mA.t} fill="var(--ink-3)" fillOpacity={0.12} />
              <line x1={sxQ(sim.qLoRef)} x2={sxQ(sim.qLoRef)} y1={mA.t} y2={hQ - mA.b} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
              <line x1={sxQ(sim.qHiRef)} x2={sxQ(sim.qHiRef)} y1={mA.t} y2={hQ - mA.b} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
              {lows.map((l, r) => (
                <g key={r}>
                  <line x1={sxQ(l)} x2={sxQ(highs[r])} y1={syQ(r)} y2={syQ(r)} stroke={C_SEL} strokeWidth={2.4} strokeOpacity={0.75} strokeLinecap="round" />
                  <circle cx={sxQ(l)} cy={syQ(r)} r={2.8} fill={C_SEL} />
                  <circle cx={sxQ(highs[r])} cy={syQ(r)} r={2.8} fill={C_SEL} />
                </g>
              ))}
              <SvgText x={sxQ(sim.qLoRef) + 4} y={mA.t + 11} color="var(--ink)" size={10}>
                ideal
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "interval from one run" : 'intervalo de una ejecución'), color: C_SEL, kind: 'line' },
                { label: (en ? "ideal interval (B → ∞)" : 'intervalo ideal (B → ∞)'), color: 'var(--ink)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

