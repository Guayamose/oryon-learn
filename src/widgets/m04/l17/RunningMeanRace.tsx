import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Toggle, Button, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  pct,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  bandPath,
  logTicks,
  linearTicks,
  RACE_DISTS,
  RACE_RUNS,
  RACE_CPS,
  simulateRace,
  measuredSlope,
  type DistKey,
  type Tick,
} from './lib';

/*
  Interactivo 1 de m04-l17: carrera de medias acumuladas.
  Pregunta: ¿a dónde va la media muestral, con qué rapidez y cuándo no va a ninguna parte?
  200 trayectorias de X̄_n (n hasta 10⁴) para cinco leyes. Izquierda: 24 trayectorias, la banda del 5 al 95 % de las
  200 y, si hay varianza, el cono teórico ±1.645 σ/√n. Derecha: la mediana de |X̄_n − μ| en log-log y su pendiente.
  Las lecturas distinguen la ley débil P(|X̄_n − μ| > ε) de la fuerte P(sup_{m ≥ n} |X̄_m − μ| > ε).
*/

const SHOWN = 24;
const OPTIONS: { value: DistKey; label: string }[] = [
  { value: 'bern', label: 'Bernoulli(0.3)' },
  { value: 'exp', label: 'Exponencial(1)' },
  { value: 'p15', label: 'Pareto α = 1.5' },
  { value: 'p08', label: 'Pareto α = 0.8' },
  { value: 'cauchy', label: 'Cauchy' },
];

const X_TICKS: Tick[] = logTicks(0, 4);
const START = RACE_CPS.findIndex((k) => k >= 100);

export default function RunningMeanRace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Exponencial(1)":"Exponential(1)","no existe":"undefined"};
  const narrow = useNarrow();
  const [dist, setDist] = useState<DistKey>('exp');
  const [seed, setSeed] = useState(3);
  const [ci, setCi] = useState(START); // índice del punto de control: n = 100
  const [eps, setEps] = useState(0.1);
  const [showCone, setShowCone] = useState(true);
  const [showBand, setShowBand] = useState(true);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const D = RACE_DISTS[dist];
  const res = useMemo(() => simulateRace(D, seed), [D, seed]);
  const slope = useMemo(() => measuredSlope(res), [res]);
  const C = res.ns.length;
  const idx = Math.min(ci, C - 1);
  const n = res.ns[idx];
  const mu = D.mean;
  const center = mu ?? 0;

  // lecturas de la ley débil (en n) y de la fuerte (supremo desde n)
  const { weak, strong } = useMemo(() => {
    if (mu === null) return { weak: null as number | null, strong: null as number | null };
    let w = 0;
    let s = 0;
    res.means.forEach((m, run) => {
      if (Math.abs(m[idx] - mu) > eps) w++;
      // supremo exacto sobre todas las m entre n y 10⁴ (no solo en los puntos de control)
      const dv = res.dev[run];
      let bad = false;
      for (let c = idx; c < C; c++) if (dv[c] > eps) { bad = true; break; }
      if (bad) s++;
    });
    return { weak: w / RACE_RUNS, strong: s / RACE_RUNS };
  }, [res, idx, eps, mu, C]);
  const medShare = useMemo(() => {
    const col = res.share.map((s) => s[idx]).sort((a, b) => a - b);
    return col[Math.floor(col.length / 2)];
  }, [res, idx]);

  /* ---------- panel A: trayectorias ---------- */
  const hA = narrow ? 280 : 320;
  const mA = { l: 46, r: 10, t: 22, b: 36 };
  const [y0, y1] = D.yDomain;
  const sxA = scaleOf(0, 4, mA.l, wA - mA.r);
  const sya = scaleOf(y0, y1, hA - mA.b, mA.t);
  const toY = (v: number) => (D.yLog ? Math.log10(Math.max(v, 1e-9)) : v);
  const syA = (v: number) => sya(v);
  const yTicksA: Tick[] = D.yLog ? logTicks(y0, y1, true) : linearTicks(y0, y1, 5);
  const xs = res.logn;
  const cone = useMemo(() => {
    if (D.sd === null || mu === null) return null;
    const hi = res.ns.map((k) => mu + (1.645 * D.sd!) / Math.sqrt(k));
    const lo = res.ns.map((k) => mu - (1.645 * D.sd!) / Math.sqrt(k));
    return { hi, lo };
  }, [D, mu, res]);
  const bandPts = useMemo(() => ({ lo: res.q05.map(toY), hi: res.q95.map(toY) }), [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const trajs = useMemo(() => res.means.slice(0, SHOWN).map((m) => Array.from(m, toY)), [res]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- panel B: error mediano en log-log ---------- */
  const hB = narrow ? 250 : 320;
  const mB = { l: 46, r: 10, t: 22, b: 36 };
  const med = res.medErr.map((v) => Math.log10(Math.max(v, 1e-12)));
  const lo = Math.min(...med.slice(15));
  const hi = Math.max(...med.slice(15));
  const padv = Math.max(0.35, (hi - lo) * 0.18);
  const bd: [number, number] = [Math.floor((lo - padv) * 2) / 2, Math.ceil((hi + padv) * 2) / 2];
  const sxB = scaleOf(0, 4, mB.l, wB - mB.r);
  const syB = scaleOf(bd[0], bd[1], hB - mB.b, mB.t);
  const yTicksB: Tick[] = logTicks(bd[0], bd[1], true, bd[1] - bd[0] <= 2.5);
  // recta de referencia con la pendiente teórica, anclada en n = 100
  const i100 = res.ns.findIndex((k) => k >= 100);
  const anchor = med[i100];
  const refLine = [1, 4].map((lx) => anchor + D.slope * (lx - 2));
  const titleB =
    dist === 'cauchy' ? tr("Tamaño típico: mediana de $|\\bar X_n|$", "Typical size: median of $|\\bar X_n|$") : D.mean === null ? tr("Tamaño típico: mediana de $\\bar X_n$ (no hay $\\mu$)", "Typical size: median of $\\bar X_n$ (there is no $\\mu$)") : tr("Tamaño típico del error: mediana de $|\\bar X_n - \\mu|$", "Typical error size: median of $|\\bar X_n - \\mu|$");

  const reset = () => {
    setDist('exp');
    setSeed(3);
    setCi(START);
    setEps(0.1);
    setShowCone(true);
    setShowBand(true);
  };

  const iMark = idx;
  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Cambia de ley y mueve $n$. Con la exponencial, casi todas las trayectorias caben en el cono $1/\\sqrt{n}$. Pasa a Pareto 1.5, a Pareto 0.8 y a Cauchy y mira qué se rompe.", "Change the law and move $n$. With the exponential, almost all paths fit inside the $1/\\sqrt{n}$ cone. Switch to Pareto 1.5, Pareto 0.8 and Cauchy to see what breaks.")}
      controls={
        <>
          <Select label={tr("Ley de $X_i$", "Law of $X_i$")} value={dist} options={OPTIONS.map((option) => ({ ...option, label: tr(option.label, globalsEn[option.label] ?? option.label) }))} onChange={(v) => setDist(v)} />
          <Slider label="$n$" value={idx} min={0} max={C - 1} step={1} onChange={setCi} format={() => String(n)} />
          <Slider label="$\varepsilon$" value={eps} min={0.02} max={0.5} step={0.01} onChange={setEps} disabled={mu === null} format={(v) => num(v, 2)} />
          <Toggle label={tr("Cono $\\pm 1.645\\,\\sigma/\\sqrt{n}$", "Cone $\\pm 1.645\\,\\sigma/\\sqrt{n}$")} checked={showCone} onChange={setShowCone} disabled={cone === null} />
          <Toggle label={tr("Banda del 5 al 95 %", "5–95% band")} checked={showBand} onChange={setShowBand} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr("Otra tanda de 200", "Another set of 200")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$\mu = \E[X]$" value={tr(D.meanText, globalsEn[D.meanText] ?? D.meanText)} />
          <Readout label="$\Var(X)$" value={D.varText} />
          <Readout label={tr("Pendiente medida (log-log)", "Measured slope (log-log)")} value={num(slope, 2)} emphasis />
          <Readout label={tr("Pendiente teórica", "Theoretical slope")} value={D.slopeText} />
          <Readout label={(locale === 'en' ? `$\\Pr(|\\bar X_{n} - \\mu| > \\varepsilon)$ at $n = ${n}$ (weak law)` : `$\\Pr(|\\bar X_{n} - \\mu| > \\varepsilon)$ en $n = ${n}$ (ley débil)`)} value={weak === null ? tr("sin media", "no mean") : pct(weak, 1)} />
          <Readout label={tr("$\\Pr(\\sup_{n \\le m \\le 10^4} |\\bar X_m - \\mu| > \\varepsilon)$ (ley fuerte)", "$\\Pr(\\sup_{n \\le m \\le 10^4} |\\bar X_m - \\mu| > \\varepsilon)$ (strong law)")} value={strong === null ? tr("sin media", "no mean") : pct(strong, 1)} />
          <Readout label={tr("Peso del mayor sumando en la suma (mediana)", "Largest summand's share of the sum (median)")} value={pct(medShare, 1)} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Running means $\\bar X_n$ of ${SHOWN} of the ${RACE_RUNS} trajectories, up to $n = 10^4$` : `Medias acumuladas $\\bar X_n$ de ${SHOWN} de las ${RACE_RUNS} trayectorias, hasta $n = 10^4$`)} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={X_TICKS} yTicks={yTicksA} xLabel={tr("n (escala logarítmica)", "n (logarithmic scale)")} yLabel={D.yLog ? tr("X̄ₙ (escala logarítmica)", "X̄ₙ (logarithmic scale)") : 'X̄ₙ'} ariaLabel={(locale === 'en' ? `Running mean paths for ${tr(D.label, globalsEn[D.label] ?? D.label)}` : `Trayectorias de la media acumulada para ${tr(D.label, globalsEn[D.label] ?? D.label)}`)}>
              {showBand && <path d={bandPath(xs, bandPts.lo, bandPts.hi, sxA, syA)} fill="var(--viz-1)" fillOpacity={0.13} />}
              {showCone && cone && (
                <>
                  <path d={linePath(xs, cone.hi.map(toY), sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
                  <path d={linePath(xs, cone.lo.map(toY), sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
                </>
              )}
              {mu !== null && <line x1={sxA(0)} x2={sxA(4)} y1={syA(toY(mu))} y2={syA(toY(mu))} stroke="var(--ink)" strokeWidth={1.5} />}
              {dist === 'cauchy' && <line x1={sxA(0)} x2={sxA(4)} y1={syA(0)} y2={syA(0)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />}
              {trajs.slice(1).map((t, i) => (
                <path key={i} d={linePath(xs, t, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeOpacity={0.4} strokeWidth={1.15} strokeLinejoin="round" />
              ))}
              <path d={linePath(xs, trajs[0], sxA, syA)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} strokeLinejoin="round" />
              <line x1={sxA(xs[iMark])} x2={sxA(xs[iMark])} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.7} />
              <circle cx={sxA(xs[iMark])} cy={Math.max(mA.t - 6, Math.min(hA - mA.b + 6, syA(trajs[0][iMark])))} r={4.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              {mu !== null && (
                <SvgText x={sxA(4) - 4} y={syA(toY(mu)) - 6} anchor="end" color="var(--ink)">
                  {`μ = ${D.meanText}`}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("trayectoria resaltada", "highlighted path"), color: 'var(--viz-2)', kind: 'line' },
                { label: tr("otras trayectorias", "other paths"), color: 'var(--viz-1)', kind: 'line' },
                ...(mu !== null ? [{ label: 'μ', color: 'var(--ink)', kind: 'line' as const }] : []),
                ...(cone ? [{ label: tr("cono ±1.645σ/√n", "cone ±1.645σ/√n"), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
                ...(showBand ? [{ label: tr("banda del 5 al 95 % de las 200", "5–95% band of the 200"), color: 'var(--viz-1)', kind: 'area' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={titleB} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={X_TICKS} yTicks={yTicksB} xLabel={tr("n (escala logarítmica)", "n (logarithmic scale)")} ariaLabel={(locale === 'en' ? `Median error on log-log scale for ${tr(D.label, globalsEn[D.label] ?? D.label)}` : `Error mediano en escala log-log para ${tr(D.label, globalsEn[D.label] ?? D.label)}`)}>
              <path d={linePath([1, 4], refLine, sxB, syB)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />
              <path d={linePath(res.logn, med, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} strokeLinejoin="round" />
              <line x1={sxB(res.logn[iMark])} x2={sxB(res.logn[iMark])} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.7} />
              <circle cx={sxB(res.logn[iMark])} cy={syB(med[iMark])} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={mB.l + 8} y={mB.t + 14} color="var(--ink)">
                {(locale === 'en' ? `measured slope ${num(slope, 2)}` : `pendiente medida ${num(slope, 2)}`)}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("mediana entre las 200", "median across all 200"), color: 'var(--viz-1)', kind: 'line' },
                { label: (locale === 'en' ? `theoretical slope ${D.slopeText.split(' ')[0]}` : `pendiente teórica ${D.slopeText.split(' ')[0]}`), color: 'var(--ink-2)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
