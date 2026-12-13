import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Widget, Select, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  areaPath,
  linearTicks,
  logTicks,
  POPS,
  STAT_LABEL,
  targetOf,
  seTheory,
  sampleAt,
  replicate,
  sdOf,
  phi,
  type PopKey,
  type StatKey,
} from './lib';

/*
  Interactivo 1 de m05-l02: repite el experimento.
  Pregunta: ¿cómo varía un estadístico al repetir el muestreo, y de qué depende esa variación?
  Se extraen muestras de tamaño n de una población, se calcula el estadístico de cada una y se apila en un histograma que
  crece (la distribución muestral). Izquierda: la última muestra y su estadístico. Derecha: el histograma con la normal
  N(θ, SE²) del error estándar teórico cuando existe. Abajo: la desviación típica simulada frente a n en doble escala
  logarítmica, con la pendiente −1/2 de referencia.
*/

const R = 2000;
const NB = 36;
const NS = [5, 10, 20, 50, 100, 200, 500];
const RS = 300;
const SEED = 11;
/* tamaños de muestra del deslizador (aproximadamente logarítmicos y con los valores que cita el texto: 5, 20, 25, 100, 500) */
const NLIST = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500];
const N_INIT = NLIST.indexOf(25);

const POP_OPTIONS = (Object.keys(POPS) as PopKey[]).map((k) => ({ value: k, label: POPS[k].label }));
const STAT_OPTIONS = (Object.keys(STAT_LABEL) as StatKey[]).map((k) => ({ value: k, label: STAT_LABEL[k] }));

const STAT_TEX: Record<StatKey, string> = {
  mean: '\\bar X',
  median: '\\tilde X',
  max: 'X_{(n)}',
  var: 'S^2',
  p95: '\\hat q_{0.95}',
};

/* Pareto(1.5): for a linearly interpolated quantile, the highest order
   statistic with positive weight determines whether the variance exists. */
function paretoHasFiniteVariance(stat: StatKey, n: number): boolean {
  if (stat === 'mean' || stat === 'max' || stat === 'var') return false;
  const p = stat === 'median' ? 0.5 : 0.95;
  const highestIndex = Math.ceil((n - 1) * p);
  return 1.5 * (n - highestIndex) > 2;
}

export default function RepeatTheExperiment({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const popEnglish: Record<PopKey, string> = { normal: 'Normal', exp: 'Exponential', pareto: 'Pareto (α = 1.5)', bimodal: 'Bimodal' };
  const statEnglish: Record<StatKey, string> = { mean: 'Mean', median: 'Median', max: 'Maximum', var: 'Sample variance', p95: '95th percentile' };
  const narrow = useNarrow();
  const [pk, setPk] = useState<PopKey>('normal');
  const [sk, setSk] = useState<StatKey>('mean');
  const [ni, setNi] = useState(N_INIT);
  const [B, setB] = useState(300);
  const [playing, setPlaying] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(380, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(380, 240);
  const [refC, wC] = useWidth<HTMLDivElement>(700, 260);

  const pop = POPS[pk];
  const n = NLIST[ni];
  const nD = useDeferredValue(n);

  const vals = useMemo(() => replicate(pop, sk, nD, SEED, R), [pop, sk, nD]);
  const target = targetOf(pop, sk);
  const varianceExists = pk !== 'pareto' || paretoHasFiniteVariance(sk, nD);
  const seT = varianceExists ? seTheory(pop, sk, nD) : null;

  /* dominio del histograma: percentiles 0.5 % a 99.5 % de las R réplicas, ampliado para incluir la teoría */
  const dom = useMemo(() => {
    const s = Float64Array.from(vals).sort();
    let lo = s[Math.floor(0.005 * R)];
    let hi = s[Math.floor(0.995 * R)];
    if (target !== null && seT !== null && 6.4 * seT <= 2.2 * (hi - lo)) {
      lo = Math.min(lo, target - 3.2 * seT);
      hi = Math.max(hi, target + 3.2 * seT);
    }
    const pad = 0.06 * (hi - lo || 1);
    return [lo - pad, hi + pad] as [number, number];
  }, [vals, target, seT]);

  const bw = (dom[1] - dom[0]) / NB;
  const binsOf = (upto: number) => {
    const c = new Float64Array(NB);
    for (let i = 0; i < upto; i++) {
      const v = vals[i];
      if (v >= dom[0] && v < dom[1]) c[Math.floor((v - dom[0]) / bw)]++;
    }
    return c;
  };
  const hist = binsOf(B);
  const full = useMemo(() => binsOf(R), [vals, dom]); // eslint-disable-line react-hooks/exhaustive-deps
  const outside = useMemo(() => {
    let k = 0;
    for (let i = 0; i < B; i++) if (!(vals[i] >= dom[0] && vals[i] < dom[1])) k++;
    return k;
  }, [vals, dom, B]);

  /* animación */
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setB((b) => {
        if (b >= R) {
          setPlaying(false);
          return R;
        }
        const k = b < 20 ? 1 : b < 100 ? 4 : b < 400 ? 12 : 40;
        return Math.min(R, b + k);
      });
    }, 45);
    return () => clearInterval(id);
  }, [playing]);
  const play = () => {
    if (B >= R) setB(0);
    setPlaying((p) => !p);
  };

  /* lecturas */
  const sdSim = sdOf(vals, B);
  const kurt = useMemo(() => {
    if (B < 4) return 3;
    let m = 0;
    for (let i = 0; i < B; i++) m += vals[i];
    m /= B;
    let m2 = 0;
    let m4 = 0;
    for (let i = 0; i < B; i++) {
      const d = vals[i] - m;
      m2 += d * d;
      m4 += d ** 4;
    }
    return m2 > 0 ? (m4 / B) / (m2 / B) ** 2 : 3;
  }, [vals, B]);
  const mcErr = sdSim * Math.sqrt(Math.max(0, kurt - 1) / (4 * B));
  let meanSim = 0;
  for (let i = 0; i < B; i++) meanSim += vals[i];
  meanSim = B ? meanSim / B : 0;

  /* panel C: SD simulada frente a n */
  const sdCurve = useMemo(() => NS.map((m) => sdOf(replicate(pop, sk, m, SEED + 1, RS))), [pop, sk]);
  const sdHere = sdOf(vals);

  /* ---------- panel A: población y última muestra ---------- */
  const hA = narrow ? 210 : 230;
  const mA = { l: 36, r: 10, t: 12, b: 32 };
  const [d0, d1] = pop.domain;
  const sxA = scaleOf(d0, d1, mA.l, wA - mA.r);
  const gxs = Array.from({ length: 200 }, (_, i) => d0 + ((d1 - d0) * i) / 199);
  const gys = gxs.map((x) => pop.pdf(x));
  const yA = Math.max(...gys) * 1.15;
  const syA = scaleOf(0, yA, hA - mA.b, mA.t);
  const idx = Math.max(0, B - 1);
  const sample = useMemo(() => sampleAt(pop, nD, SEED, idx), [pop, nD, idx]);
  const sampleStat = vals[idx];
  const sampleOut = useMemo(() => {
    let k = 0;
    for (const v of sample) if (v < d0 || v > d1) k++;
    return k;
  }, [sample, d0, d1]);

  /* ---------- panel B: histograma de la distribución muestral ---------- */
  const hB = narrow ? 210 : 230;
  const mB = { l: 40, r: 10, t: 12, b: 32 };
  const sxB = scaleOf(dom[0], dom[1], mB.l, wB - mB.r);
  const tx = Array.from({ length: 160 }, (_, i) => dom[0] + ((dom[1] - dom[0]) * i) / 159);
  const ty = seT !== null && target !== null ? tx.map((x) => phi((x - target) / seT) / seT) : null;
  let yMaxB = 0;
  for (let i = 0; i < NB; i++) yMaxB = Math.max(yMaxB, full[i] / (R * bw), hist[i] / (Math.max(B, 1) * bw));
  if (ty) yMaxB = Math.max(yMaxB, ...ty);
  yMaxB *= 1.12;
  const syB = scaleOf(0, yMaxB, hB - mB.b, mB.t);

  /* ---------- panel C: SD frente a n (doble escala log) ---------- */
  const hC = narrow ? 220 : 240;
  const mC = { l: 46, r: 12, t: 12, b: 34 };
  const lx = NS.map((v) => Math.log10(v));
  const ly = sdCurve.map((v) => Math.log10(Math.max(v, 1e-9)));
  const theoryLn = useMemo(() => Array.from({ length: 40 }, (_, i) => Math.log10(5) + ((Math.log10(500) - Math.log10(5)) * i) / 39), []);
  const theoryLy = theoryLn.map((l) => {
    const size = Math.round(10 ** l);
    const t = pk === 'pareto' && !paretoHasFiniteVariance(sk, size) ? null : seTheory(pop, sk, size);
    return t === null ? NaN : Math.log10(t);
  });
  const finiteLy = [...ly, ...theoryLy.filter((v) => Number.isFinite(v)), Math.log10(Math.max(sdHere, 1e-9))];
  let yLo = Math.min(...finiteLy) - 0.2;
  let yHi = Math.max(...finiteLy) + 0.2;
  if (yHi - yLo < 1) {
    const c = 0.5 * (yLo + yHi);
    yLo = c - 0.5;
    yHi = c + 0.5;
  }
  const sxC = scaleOf(Math.log10(4), Math.log10(650), mC.l, wC - mC.r);
  const syC = scaleOf(yLo, yHi, hC - mC.b, mC.t);
  const refLine = [lx[0], lx[lx.length - 1]];
  const refY = [ly[0], ly[0] - 0.5 * (lx[lx.length - 1] - lx[0])];

  const reset = () => {
    setPk('normal');
    setSk('mean');
    setNi(N_INIT);
    setB(300);
    setPlaying(false);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Change the statistic and population, press play and watch the histogram fill. Then increase $n$: below is simulated dispersion versus $n$.' : 'Cambia el estadístico y la población, pulsa reproducir y observa cómo se rellena el histograma. Luego sube $n$: abajo, la dispersión simulada de cada estadístico frente a $n$.'}
      controls={
        <>
          <Select label={en ? 'Population' : 'Población'} value={pk} options={en ? POP_OPTIONS.map(({ value }) => ({ value, label: popEnglish[value] })) : POP_OPTIONS} onChange={(v) => setPk(v)} />
          <Select label={en ? 'Statistic' : 'Estadístico'} value={sk} options={en ? STAT_OPTIONS.map(({ value }) => ({ value, label: statEnglish[value] })) : STAT_OPTIONS} onChange={(v) => setSk(v)} />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño de muestra $n$'} value={ni} min={0} max={NLIST.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={() => String(n)} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={play}>
              {playing ? (en ? 'Pause' : 'Pausa') : B >= R ? (en ? 'Replay' : 'Repetir') : (en ? 'Play' : 'Reproducir')}
            </Button>
            <Button onClick={() => { setPlaying(false); setB((b) => Math.min(R, b + 1)); }}>+1</Button>
            <Button onClick={() => { setPlaying(false); setB(R); }}>{en ? 'All' : 'Todas'} ({R})</Button>
            <Button onClick={() => { setPlaying(false); setB(0); }}>{en ? 'Clear' : 'Vaciar'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Replicates $B$' : 'Réplicas $B$'} value={String(B)} />
          <Readout label={en ? `Mean of $${STAT_TEX[sk]}$ replicates` : `Media de las réplicas de $${STAT_TEX[sk]}$`} value={B ? num(meanSim, 3) : en ? 'n/a' : 'n/d'} />
          <Readout label={en ? 'Population value $\\theta$' : 'Valor poblacional $\\theta$'} value={target === null ? (en ? 'no target' : 'sin objetivo') : num(target, 3)} />
          <Readout label={en ? 'Simulated SD of replicates' : 'Desviación simulada de las réplicas'} value={B > 3 ? (pk === 'pareto' ? num(sdSim, 3) : `${num(sdSim, 3)} ± ${num(mcErr, 3)}`) : en ? 'n/a' : 'n/d'} emphasis />
          <Readout label={en ? 'Monte Carlo uncertainty' : 'Incertidumbre Monte Carlo'} value={pk === 'pareto' ? (en ? 'not estimated for Pareto' : 'no estimada para Pareto') : (en ? '± is an approximate SE' : '± es un SE aproximado')} />
          <Readout label={sk === 'median' || sk === 'p95' ? (en ? 'Asymptotic SE reference' : 'Referencia asintótica del SE') : (en ? 'Theoretical SE' : 'SE teórico')} value={seT === null ? (!varianceExists ? (en ? 'does not exist' : 'no existe') : (en ? 'no formula' : 'sin fórmula')) : num(seT, 3)} />
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Replicate ${B}: ${nD} observations and their $${STAT_TEX[sk]}$` : `Réplica ${B}: una muestra de ${nD} datos y su $${STAT_TEX[sk]}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(d0, d1, 6)} yTicks={[]} xLabel={en ? 'variable value' : 'valor de la variable'} ariaLabel={en ? 'Population density and last sample' : 'Densidad de la población y última muestra'}>
              <path d={areaPath(gxs, gys, 0, sxA, syA)} fill="var(--viz-1)" fillOpacity={0.14} />
              <path d={linePath(gxs, gys, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
              {B > 0 &&
                Array.from(sample, (v, i) => (
                  <circle key={i} cx={sxA(v)} cy={r2c(syA(0) - 8 - ((i * 37) % 11) * (nD > 80 ? 0.9 : 2.6))} r={nD > 80 ? 1.6 : 2.6} fill="var(--viz-1)" fillOpacity={0.75} />
                ))}
              {target !== null && <line x1={sxA(target)} x2={sxA(target)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />}
              {B > 0 && Number.isFinite(sampleStat) && (
                <>
                  <line x1={sxA(sampleStat)} x2={sxA(sampleStat)} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-2)" strokeWidth={2.4} />
                  <SvgText x={sxA(sampleStat) + 5} y={mA.t + 11} color="var(--viz-2)">
                    {num(sampleStat, 2)}
                  </SvgText>
                </>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? `${popEnglish[pk]} population` : `población ${pop.label.toLowerCase()}`, color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'statistic for this sample' : 'estadístico de esta muestra', color: 'var(--viz-2)', kind: 'line' },
                ...(target !== null ? [{ label: en ? 'population value $\\theta$' : 'valor poblacional $\\theta$', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
              ]}
            />
            {sampleOut > 0 && <div style={{ fontSize: '0.74rem', color: 'var(--ink-3)', marginTop: '0.2rem' }}>{sampleOut} {en ? 'sample points fall outside the axis (long tail).' : 'puntos de esta muestra quedan fuera del eje (cola larga).'}</div>}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Sampling distribution of $${STAT_TEX[sk]}$ after ${B} replicates` : `Distribución muestral de $${STAT_TEX[sk]}$ tras ${B} réplicas`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(dom[0], dom[1], 6)} yTicks={linearTicks(0, yMaxB, 3)} xLabel={en ? `statistic value (${statEnglish[sk].toLowerCase()})` : `valor del estadístico (${STAT_LABEL[sk].toLowerCase()})`} yLabel={en ? 'density' : 'densidad'} ariaLabel={en ? 'Histogram of the sampling distribution' : 'Histograma de la distribución muestral'}>
              {Array.from(hist, (c, i) => {
                const hgt = c / (Math.max(B, 1) * bw);
                return <rect key={i} x={sxB(dom[0] + i * bw)} y={syB(hgt)} width={Math.max(0.5, sxB(dom[0] + (i + 1) * bw) - sxB(dom[0] + i * bw) - 0.8)} height={Math.max(0, syB(0) - syB(hgt))} fill="var(--viz-2)" fillOpacity={0.55} />;
              })}
              {ty && <path d={linePath(tx, ty, sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 4" />}
              {target !== null && <line x1={sxB(target)} x2={sxB(target)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="2 3" />}
              {B > 0 && Number.isFinite(sampleStat) && <path d={`M${sxB(sampleStat)},${hB - mB.b}l-5,-9h10z`} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1} />}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'histogram of replicates' : 'histograma de las réplicas', color: 'var(--viz-2)', kind: 'area' },
                ...(ty ? [{ label: en ? 'normal reference $\\Normal(\\theta, \\mathrm{SE}^2)$' : 'referencia normal $\\Normal(\\theta, \\mathrm{SE}^2)$', color: 'var(--ink)', kind: 'dash' as const }] : []),
              ]}
            />
            {outside > 0 && <div style={{ fontSize: '0.74rem', color: 'var(--ink-3)', marginTop: '0.2rem' }}>{outside} {en ? 'replicates fall outside the axis.' : 'réplicas quedan fuera del eje.'}</div>}
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.6rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Simulated standard deviation of $${STAT_TEX[sk]}$ versus $n$ (${RS} replicates per point), on a log-log scale` : `Desviación típica simulada de $${STAT_TEX[sk]}$ frente a $n$ (${RS} réplicas por punto), en doble escala logarítmica`} />
        </div>
        <div ref={refC} style={{ minWidth: 0 }}>
          <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={logTicks(Math.log10(4), Math.log10(650))} yTicks={logTicks(yLo, yHi)} xLabel={en ? 'sample size n' : 'tamaño de muestra n'} yLabel={en ? 'statistic standard deviation' : 'desviación típica del estadístico'} ariaLabel={en ? 'Simulated standard deviation versus n' : 'Desviación típica simulada frente a n'}>
            <path d={linePath(refLine, refY, sxC, syC)} fill="none" stroke="var(--ink-3)" strokeWidth={1.4} strokeDasharray="2 4" />
            {theoryLy.some((v) => Number.isFinite(v)) && <path d={linePath(theoryLn, theoryLy, sxC, syC)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 4" />}
            <path d={linePath(lx, ly, sxC, syC)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
            {lx.map((x, i) => (
              <circle key={i} cx={sxC(x)} cy={syC(ly[i])} r={3.6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.2} />
            ))}
            <circle cx={sxC(Math.log10(nD))} cy={syC(Math.log10(Math.max(sdHere, 1e-9)))} r={7} fill="none" stroke="var(--viz-2)" strokeWidth={2.4} />
            <SvgText x={sxC(lx[lx.length - 1]) - 4} y={syC(refY[1]) + 20} anchor="end" color="var(--ink-3)" size={10.5} weight={500}>
              {en ? 'slope −1/2' : 'pendiente −1/2'}
            </SvgText>
          </Frame>
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'simulation' : 'simulación', color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? 'this configuration' : 'esta configuración', color: 'var(--viz-2)', kind: 'dot' },
              ...(theoryLy.some((v) => Number.isFinite(v)) ? [{ label: sk === 'median' || sk === 'p95' ? (en ? 'asymptotic SE reference' : 'referencia asintótica del SE') : (en ? 'theoretical SE' : 'SE teórico'), color: 'var(--ink)', kind: 'dash' as const }] : []),
              { label: en ? 'slope −1/2 (reference)' : 'pendiente −1/2 (referencia)', color: 'var(--ink-3)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}

const r2c = (v: number) => Math.round(v * 100) / 100;
