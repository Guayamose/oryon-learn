import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, rng, f2, pctf, histogram, histBars, POPS, STATS, truth, drawSample, bootReps, sdOf, sortedCopy, quantSorted, PhiInv, type PopKey, type StatKey, type Tick } from './lib';

/*
  Interactivo 5 de m05-l16: intervalos normal, percentil y básico.
  Una muestra observada y su distribución bootstrap (B = 2000) con los tres intervalos: normal (θ̂ ± z·EE_boot),
  percentil [q*_{α/2}, q*_{1−α/2}] y básico [2θ̂ − q*_{1−α/2}, 2θ̂ − q*_{α/2}] (el percentil «reflejado» respecto a θ̂).
  El botón de cobertura repite el procedimiento sobre 400 muestras nuevas (B = 300) y mide qué fracción de intervalos contiene
  al parámetro y su anchura media: no hay un ganador universal; depende del estadístico, de la asimetría y de n.
*/

interface Scenario {
  label: string;
  pop: PopKey;
  stat: StatKey;
}
const SCENARIOS: Record<string, Scenario> = {
  meanLn: { label: 'media, lognormal', pop: 'lognormal', stat: 'mean' },
  medExp: { label: 'mediana, exponencial', pop: 'exp', stat: 'median' },
  sdExp: { label: 'desv. típica, exponencial', pop: 'exp', stat: 'sd' },
  meanN: { label: 'media, normal', pop: 'normal', stat: 'mean' },
};
const NS = [10, 20, 40, 80];
const NB = 40;
const BIG = 2000;
const SIMS = 400;
const BSIM = 300;
const C_NORM = 'var(--viz-3)';
const C_PERC = 'var(--viz-5)';
const C_BASIC = 'var(--viz-2)';
const C_HIST = 'var(--viz-1)';

type Iv = [number, number];
interface Three {
  normal: Iv;
  percentile: Iv;
  basic: Iv;
}

function intervals(thHat: number, boot: Float64Array, alpha: number): Three {
  const s = sortedCopy(boot);
  const B = s.length;
  const ql = quantSorted(s, B, alpha / 2);
  const qh = quantSorted(s, B, 1 - alpha / 2);
  const z = PhiInv(1 - alpha / 2);
  const se = sdOf(boot);
  return { normal: [thHat - z * se, thHat + z * se], percentile: [ql, qh], basic: [2 * thHat - qh, 2 * thHat - ql] };
}

interface Cov {
  key: string;
  cov: [number, number, number];
  width: [number, number, number];
}

export default function IntervalCoverage({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const scenarioLabels: Record<string, string> = { meanLn: 'mean, lognormal', medExp: 'median, exponential', sdExp: 'standard deviation, exponential', meanN: 'mean, normal' };
  const statLabels: Record<StatKey, string> = { mean: 'mean', median: 'median', p90: '90th percentile', sd: 'standard deviation' };
  const narrow = useNarrow();
  const [sc, setSc] = useState<keyof typeof SCENARIOS>('medExp');
  const [nIdx, setNIdx] = useState(1);
  const [level, setLevel] = useState<'90' | '95'>('95');
  const [seed, setSeed] = useState(1);
  const [cov, setCov] = useState<Cov | null>(null);
  const [busy, setBusy] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(520, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const S = SCENARIOS[sc];
  const n = NS[nIdx];
  const alpha = level === '95' ? 0.05 : 0.1;
  const key = `${sc}-${n}-${level}`;

  const d = useMemo(() => {
    const P = POPS[S.pop];
    const th = truth(P, S.stat);
    const f = STATS[S.stat].f;
    const x = drawSample(P, n, rng(Object.keys(SCENARIOS).indexOf(sc) * 7001 + n * 13 + seed * 7919));
    const thHat = f(x, new Float64Array(n));
    const boot = bootReps(x, S.stat, BIG, rng(seed * 104729 + n));
    const iv = intervals(thHat, boot, alpha);
    const all = [iv.normal[0], iv.normal[1], iv.percentile[0], iv.percentile[1], iv.basic[0], iv.basic[1], th, thHat];
    const sb = sortedCopy(boot);
    let lo = Math.min(quantSorted(sb, BIG, 0.002), ...all);
    let hi = Math.max(quantSorted(sb, BIG, 0.998), ...all);
    const pad = 0.05 * (hi - lo);
    lo -= pad;
    hi += pad;
    const counts = histogram(boot, BIG, lo, hi, NB);
    let ymax = 1;
    for (let b = 0; b < NB; b++) ymax = Math.max(ymax, counts[b]);
    return { th, thHat, iv, lo, hi, counts, ymax: ymax * 1.1, se: sdOf(boot) };
  }, [sc, n, alpha, seed, S.pop, S.stat]);

  const runCoverage = () => {
    setBusy(true);
    timer.current = window.setTimeout(() => {
      const P = POPS[S.pop];
      const th = truth(P, S.stat);
      const f = STATS[S.stat].f;
      const g = rng(424242 + n * 3);
      const w = new Float64Array(n);
      const hit: [number, number, number] = [0, 0, 0];
      const wid: [number, number, number] = [0, 0, 0];
      for (let r = 0; r < SIMS; r++) {
        const x = drawSample(P, n, g);
        const thHat = f(x, w);
        const iv = intervals(thHat, bootReps(x, S.stat, BSIM, g), alpha);
        [iv.normal, iv.percentile, iv.basic].forEach((v, j) => {
          if (v[0] <= th && th <= v[1]) hit[j]++;
          wid[j] += v[1] - v[0];
        });
      }
      setCov({ key, cov: [hit[0] / SIMS, hit[1] / SIMS, hit[2] / SIMS], width: [wid[0] / SIMS, wid[1] / SIMS, wid[2] / SIMS] });
      setBusy(false);
    }, 20);
  };

  // estado inicial instructivo: la cobertura del escenario por defecto se mide al montar (solo en el cliente)
  useEffect(() => {
    runCoverage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cv = cov && cov.key === key ? cov : null;

  const hP = narrow ? 260 : 290;
  const mA = { l: 14, r: 12, t: 14, b: 38 };
  const ROWS = 66;
  const sxA = scaleOf(d.lo, d.hi, mA.l, wA - mA.r);
  const syA = scaleOf(0, d.ymax, hP - mA.b - ROWS, mA.t);
  const rowY = (j: number) => hP - mA.b - ROWS + 16 + j * 19;
  const rowsData: [string, Iv, string][] = [
    ['normal', d.iv.normal, C_NORM],
    [(en ? "percentile" : 'percentil'), d.iv.percentile, C_PERC],
    [(en ? "basic" : 'básico'), d.iv.basic, C_BASIC],
  ];
  const contains = (v: Iv) => v[0] <= d.th && d.th <= v[1];

  /* panel de cobertura */
  const hQ = narrow ? 200 : 230;
  const mQ = { l: 12, r: 14, t: 14, b: 38 };
  const sxQ = scaleOf(0.5, 1, mQ.l, wB - mQ.r);
  const syQ = scaleOf(0, 3, hQ - mQ.b, mQ.t);
  const xTicksQ: Tick[] = [0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => ({ v, label: `${Math.round(v * 100)}` }));
  const names = ['normal', (en ? "percentile" : 'percentil'), (en ? "basic" : 'básico')];
  const cols = [C_NORM, C_PERC, C_BASIC];

  const message = cv
    ? `Nivel nominal ${100 * (1 - alpha)} %. Cobertura medida en ${SIMS} muestras: normal ${pctf(cv.cov[0], 1)}, percentil ${pctf(cv.cov[1], 1)}, básico ${pctf(cv.cov[2], 1)} (con ${SIMS} muestras, cada cobertura medida tiene un error de Monte Carlo de 1 a 2 puntos). Ninguno es el mejor en todos los escenarios.`
    : 'Pulsa «Medir cobertura» para repetir el procedimiento completo (muestra, bootstrap, tres intervalos) sobre 400 muestras nuevas y ver qué fracción contiene de verdad al parámetro.';

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setSc('medExp');
        setNIdx(1);
        setLevel('95');
        setSeed(1);
        setCov(null);
      }}
      hint={en ? "Change the scenario and request several samples: the basic interval is the percentile interval reflected about $\\hat\\theta$, and they separate for skewed distributions. Then measure coverage: with small $n$ none reaches the nominal level." : "Cambia de escenario y pide varias muestras: el intervalo básico es el percentil reflejado respecto a $\\hat\\theta$, y con distribuciones asimétricas se separan. Después mide la cobertura: con $n$ pequeño ninguno llega al nivel nominal."}
      controls={
        <>
          <Segmented label={en ? "Statistic and population" : "Estadístico y población"} value={sc as string} options={Object.keys(SCENARIOS).map((k) => ({ value: k, label: en ? scenarioLabels[k] : SCENARIOS[k].label }))} onChange={(v) => setSc(v)} />
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Segmented label={en ? "Level" : "Nivel"} value={level} options={[{ value: '90', label: '90 %' }, { value: '95', label: '95 %' }]} onChange={(v) => setLevel(v as '90' | '95')} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
            <Button variant="primary" onClick={runCoverage} disabled={busy}>
              {busy ? (en ? "Calculating…" : 'Calculando…') : (en ? "Measure coverage" : 'Medir cobertura')}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Parameter $\\theta$ | estimate $\\hat\\theta$ | bootstrap SE" : "Parámetro $\\theta$ | estimación $\\hat\\theta$ | EE bootstrap"} value={`${f2(d.th, 3)} | ${f2(d.thHat, 3)} | ${f2(d.se, 3)}`} />
          {rowsData.map(([nm, v, c]) => (
            <Readout key={nm} label={en ? `${nm} interval${contains(v) ? ' (contains θ)' : ' (does not contain θ)'}` : `Intervalo ${nm}${contains(v) ? ' (contiene a θ)' : ' (no contiene a θ)'}`} value={`[${f2(v[0], 3)}, ${f2(v[1], 3)}]`} color={c} />
          ))}
          {cv && <Readout label={en ? "Mean width: normal | percentile | basic" : "Anchura media: normal | percentil | básico"} value={`${f2(cv.width[0], 3)} | ${f2(cv.width[1], 3)} | ${f2(cv.width[2], 3)}`} />}
          <Callout tone={cv ? 'warn' : 'info'}>
            <RichText text={en ? (cv ? `Nominal level ${100 * (1 - alpha)}%. Coverage measured over ${SIMS} samples: normal ${pctf(cv.cov[0], 1)}, percentile ${pctf(cv.cov[1], 1)}, basic ${pctf(cv.cov[2], 1)} (with ${SIMS} samples, each measured coverage has a Monte Carlo error of 1 to 2 percentage points). No method is best in every scenario.` : "Press ‘Measure coverage’ to repeat the complete procedure (sample, bootstrap, three intervals) over 400 new samples and see what fraction actually contains the parameter.") : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.6)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Bootstrap distribution of the ${statLabels[S.stat]} (${BIG} replicates) and the three ${level}% intervals` : `Distribución bootstrap de la ${STATS[S.stat].label} (${BIG} réplicas) y los tres intervalos del ${level} %`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(d.lo, d.hi, narrow ? 4 : 6)} yTicks={[]} xLabel={en ? statLabels[S.stat] : STATS[S.stat].label} ariaLabel={en ? "Bootstrap histogram with the normal, percentile, and basic intervals" : "Histograma bootstrap con los intervalos normal, percentil y básico"}>
              {histBars(d.counts, d.lo, d.hi, sxA, syA, C_HIST, 0.55, 'h')}
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--viz-axis)" />
              <line x1={sxA(d.th)} x2={sxA(d.th)} y1={mA.t} y2={hP - mA.b} stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="5 3" />
              <line x1={sxA(d.thHat)} x2={sxA(d.thHat)} y1={mA.t} y2={syA(0)} stroke="var(--ink)" strokeWidth={2} />
              {rowsData.map(([nm, v, c], j) => (
                <g key={nm}>
                  <line x1={sxA(v[0])} x2={sxA(v[1])} y1={rowY(j)} y2={rowY(j)} stroke={c} strokeWidth={5} strokeLinecap="round" strokeOpacity={contains(v) ? 1 : 0.5} />
                  <line x1={sxA(v[0])} x2={sxA(v[0])} y1={rowY(j) - 6} y2={rowY(j) + 6} stroke={c} strokeWidth={2} />
                  <line x1={sxA(v[1])} x2={sxA(v[1])} y1={rowY(j) - 6} y2={rowY(j) + 6} stroke={c} strokeWidth={2} />
                </g>
              ))}
              <SvgText x={sxA(d.th) + 4} y={mA.t + 11} color="var(--ink)" size={10.5}>
                θ
              </SvgText>
              <SvgText x={sxA(d.thHat) + (sxA(d.thHat) > sxA(d.th) ? 4 : -4)} y={mA.t + 26} anchor={sxA(d.thHat) > sxA(d.th) ? 'start' : 'end'} color="var(--ink)" size={10.5}>
                θ̂
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'bootstrap', color: C_HIST, kind: 'area' },
                { label: 'normal', color: C_NORM, kind: 'line' },
                { label: (en ? "percentile" : 'percentil'), color: C_PERC, kind: 'line' },
                { label: (en ? "basic" : 'básico'), color: C_BASIC, kind: 'line' },
                { label: (en ? "θ (true value)" : 'θ (verdad)'), color: 'var(--ink)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Actual coverage across ${SIMS} samples (${level}% nominal)` : `Cobertura real en ${SIMS} muestras (nominal ${level} %)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hQ} m={mQ} sx={sxQ} sy={syQ} xTicks={xTicksQ} yTicks={[]} xLabel={en ? "coverage (%)" : "cobertura (%)"} ariaLabel={en ? "Empirical coverage of the three bootstrap intervals" : "Cobertura empírica de los tres intervalos bootstrap"}>
              <rect x={sxQ(0.5)} y={mQ.t} width={Math.max(0, sxQ(1 - alpha) - sxQ(0.5))} height={hQ - mQ.b - mQ.t} fill="var(--ink-3)" fillOpacity={0.07} />
              {[0, 1, 2].map((j) => {
                const v = cv ? cv.cov[j] : null;
                return (
                  <g key={j}>
                    <text x={mQ.l + 2} y={syQ(2.5 - j) - 14} style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-2)', fontWeight: 600 }}>
                      {names[j]}
                    </text>
                    {v !== null && (
                      <>
                        <rect x={sxQ(0.5)} y={syQ(2.5 - j) - 8} width={Math.max(0, sxQ(v) - sxQ(0.5))} height={16} fill={cols[j]} fillOpacity={0.9} rx={2} />
                        <SvgText x={mQ.l + 72} y={syQ(2.5 - j) - 14} anchor="start" color="var(--ink)" size={11}>
                          {pctf(v, 1)}
                        </SvgText>
                      </>
                    )}
                  </g>
                );
              })}
              <line x1={sxQ(1 - alpha)} x2={sxQ(1 - alpha)} y1={mQ.t} y2={hQ - mQ.b} stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="5 3" />
              {!cv && (
                <SvgText x={(mQ.l + wB - mQ.r) / 2} y={hQ / 2 - 6} anchor="middle" color="var(--ink-3)" size={11.5}>{en ? "press “Measure coverage”" : "\n                  pulsa «Medir cobertura»\n                "}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={[{ label: en ? `nominal level ${level}%` : `nivel nominal ${level} %`, color: 'var(--ink)', kind: 'dash' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
