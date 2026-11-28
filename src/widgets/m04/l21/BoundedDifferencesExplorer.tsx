import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Button, Readout, Legend, RichText, Callout, LiveTex } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  TXT,
  useNarrow,
  useWidth,
  num,
  sig,
  intFmt,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  logTicks,
  quantileSorted,
  meanSd,
  histogram,
  simulateBD,
  FUNCS,
  NS,
  REPS,
  p2,
  type FKey,
  type BDSim,
} from './lib';

/*
  Interactivo 1 de m04-l21: explorador de diferencias acotadas.
  Pregunta: ¿cuánto se concentra una función de n variables independientes y cuánto de eso ve McDiarmid?
  El usuario elige la función (cajas vacías, media, supremo del proceso empírico, máximo, subsecuencia creciente más
  larga, vocabulario de un texto Zipf) y n. Se simulan 1000 réplicas. Izquierda: histograma de f con la banda del 95 %
  de McDiarmid, E f ± √(Σcᵢ² log(2/δ)/2), y los cuantiles empíricos del 2.5 y el 97.5 %; el eje puede ir a la escala de la
  cota o a la de los datos. Derecha: tres escalas de dispersión en eje logarítmico, encajadas siempre en el mismo orden:
  desviación típica real ≤ √(cota de Efron-Stein) ≤ √(Σcᵢ²)/2 (el proxy de McDiarmid).
*/

const DELTA = 0.05;
const LOG2D = Math.log(2 / DELTA);
const START_N = NS.indexOf(1000);

type Axis = 'bound' | 'data';

export default function BoundedDifferencesExplorer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [fk, setFk] = useState<FKey>('bins');
  const [ni, setNi] = useState(START_N);
  const [axis, setAxis] = useState<Axis>('bound');
  const [seed, setSeed] = useState(1);
  const [sim, setSim] = useState<BDSim | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(440, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);

  const n = NS[ni];
  const info = FUNCS.find((f) => f.key === fk)!;
  const simKey = `${fk}-${n}-${seed}`;

  // la simulación se hace en el cliente, fuera del renderizado
  useEffect(() => {
    if (sim?.key === simKey) return;
    const id = window.setTimeout(() => setSim(simulateBD(fk, n, seed)), 20);
    return () => window.clearTimeout(id);
  }, [fk, n, seed, simKey, sim]);

  const data = sim?.key === simKey ? sim : null;

  const c = info.c(n);
  const sumC2 = n * c * c;
  const hwMcD = Math.sqrt((sumC2 * LOG2D) / 2); // semianchura bilateral del 95 %
  const proxySd = Math.sqrt(sumC2) / 2; // McDiarmid ⇒ f − Ef ∈ SG(Σcᵢ²/4)
  const [rLo, rHi] = info.range(n);

  const stats = useMemo(() => {
    if (!data) return null;
    const [m, sd] = meanSd(data.vals);
    const s = Float64Array.from(data.vals).sort();
    const q025 = quantileSorted(s, 0.025);
    const q975 = quantileSorted(s, 0.975);
    const hwEmp = Math.max(m - q025, q975 - m);
    let tailMcD = 0;
    for (const v of data.vals) if (Math.abs(v - m) >= hwMcD) tailMcD++;
    return { m, sd, q025, q975, hwEmp, esSd: Math.sqrt(data.es), tailMcD: tailMcD / REPS };
  }, [data, hwMcD]);

  /* ---------- panel A: histograma ---------- */
  const hA = narrow ? 250 : 300;
  const mA = { l: 14, r: 14, t: 26, b: 36 };
  const center = stats ? stats.m : (rLo + rHi) / 2;
  const minHalf = info.integer ? 3 : 0;
  const half = stats ? (axis === 'bound' ? 1.18 * Math.max(hwMcD, 4 * stats.sd) : Math.max(minHalf, 1.25 * Math.max(4 * stats.sd, stats.q975 - stats.m, stats.m - stats.q025))) : 1;
  const x0 = center - half;
  const x1 = center + half;
  const sxA = scaleOf(x0, x1, mA.l, wA - mA.r);
  const hist = useMemo(() => (data ? histogram(data.vals, x0, x1, narrow ? 40 : 56, info.integer) : null), [data, x0, x1, narrow, info.integer]);
  const cMax = hist ? Math.max(5, ...hist.counts) : 10;
  const syA = scaleOf(0, cMax * 1.12, hA - mA.b, mA.t);
  const bandL = center - hwMcD;
  const bandR = center + hwMcD;
  const bandInL = bandL > x0;
  const bandInR = bandR < x1;

  /* ---------- panel B: escalas de dispersión (log) ---------- */
  const bars = stats
    ? [
        { label: (en ? "actual standard deviation" : 'desviación típica real'), v: stats.sd, color: 'var(--viz-1)' },
        { label: (en ? "√ Efron–Stein bound" : '√ cota de Efron-Stein'), v: stats.esSd, color: 'var(--viz-3)' },
        { label: (en ? "McDiarmid scale √(Σcᵢ²)/2" : 'escala de McDiarmid √(Σcᵢ²)/2'), v: proxySd, color: 'var(--viz-2)' },
      ]
    : [];
  const vals = bars.map((b) => Math.log10(Math.max(1e-12, b.v)));
  const lgLo = bars.length ? Math.floor(Math.min(...vals) - 0.15) : -2;
  const lgHi = bars.length ? Math.ceil(Math.max(...vals) + 0.15) : 1;
  const rowB = 52;
  const mB = { l: 12, r: 16, t: 8, b: 32 };
  const hB = mB.t + 3 * rowB + mB.b;
  const sxB = scaleOf(lgLo, lgHi, mB.l, wB - mB.r);

  const reset = () => {
    setFk('bins');
    setNi(START_N);
    setAxis('bound');
  };

  const intOr = (v: number) => (info.integer ? num(v, v < 100 ? 2 : 1) : sig(v));
  const ratio = stats ? hwMcD / stats.hwEmp : NaN;

  const namesEn: Record<FKey, string> = { bins: 'Empty boxes (n balls, n boxes)', mean: 'Mean of uniforms', ks: 'Empirical supremum (KS)', max: 'Maximum of uniforms', lis: 'Increasing subsequence', distinct: 'Text vocabulary (Zipf)' };
  const notesEn: Record<FKey, string> = {
    bins: 'Moving a ball empties at most one box and fills at most one other: $c_i = 1$. McDiarmid is within a factor of 2 of actual width: the worst case is close to typical, and Efron–Stein barely improves it because resampling a ball changes $Z$ almost half the time.',
    mean: 'With $c_i = 1/n$, McDiarmid is exactly Hoeffding. Efron–Stein is an equality for sums: its bound equals the variance.',
    ks: 'A supremum over infinitely many $t$, yet changing one point moves $F_n$ by at most $1/n$ at every $t$. This is key to uniform generalization bounds.',
    max: 'Changing the coordinate that is the maximum can move $M_n$ by nearly 1, but this almost never happens. McDiarmid pays for the worst case and its scale grows like $\\sqrt n$ while the actual scale falls like $1/n$. Efron–Stein looks at the typical case.',
    lis: 'Changing one value lengthens or shortens the subsequence by at most 1. McDiarmid gives fluctuations of order $\\sqrt n$, Efron–Stein order $n^{1/4}$ and the truth is $n^{1/6}$ (Baik, Deift and Johansson).',
    distinct: 'The observed vocabulary size: changing one word removes at most one type and adds at most another, so $c_i = 1$. Changing a frequent word changes nothing, but this Zipf law has many words seen once, so vocabulary changes in nearly half of resamplings: the three scales nearly coincide and McDiarmid is accurate.',
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Start with empty boxes: the orange McDiarmid band is within a factor of 2 of the histogram. Switch to the maximum of uniforms and set the axis to the bound's scale: the histogram shrinks to a line." : "Empieza con las cajas vacías: la banda naranja de McDiarmid queda a un factor 2 del histograma. Cambia al máximo de uniformes y pon el eje a la escala de la cota: el histograma se reduce a una raya."}
      controls={
        <>
          <Select label={en ? "Function f(X₁, …, Xₙ)" : "Función f(X₁, …, Xₙ)"} value={fk} options={FUNCS.map((f) => ({ value: f.key, label: en ? namesEn[f.key] : f.label.replace(/\$/g, '') }))} onChange={setFk} />
          <Slider label={en ? "Number of variables $n$" : "Número de variables $n$"} value={ni} min={0} max={NS.length - 1} step={1} onChange={setNi} format={() => intFmt(n)} />
          <Segmented
            label={en ? "Axis scale" : "Escala del eje"}
            value={axis}
            options={[
              { value: 'bound', label: (en ? "bound scale" : 'la de la cota') },
              { value: 'data', label: (en ? "data scale" : 'la de los datos') },
            ]}
            onChange={setAxis}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New" : "Otras"} {REPS} {en ? "replicates" : "réplicas"}</Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`${en && fk === "bins" ? String.raw`Z = \#\{\text{empty boxes}\}` : info.tex},\\qquad ${info.cTex},\\quad \\textstyle\\sum_i c_i^2 = ${sumC2 >= 1 ? intFmt(sumC2) : sig(sumC2)}`} />
          <Readout label={en ? "Simulated mean of f" : "Media simulada de f"} value={stats ? intOr(stats.m) : (en ? "simulating…" : 'simulando…')} />
          <Readout label={en ? "Actual 95% half-width" : "Semianchura del 95 %: real"} value={stats ? intOr(stats.hwEmp) : '…'} color="var(--viz-1)" emphasis />
          <Readout label={en ? "McDiarmid 95% half-width" : "Semianchura del 95 %: McDiarmid"} value={sig(hwMcD)} color="var(--viz-2)" emphasis />
          <Readout label="McDiarmid / real" value={stats ? `×${num(ratio, ratio < 10 ? 2 : 0)}` : '…'} />
          <Readout label={en ? "Replicates outside the McDiarmid band" : "Réplicas fuera de la banda de McDiarmid"} value={stats ? `${intFmt(stats.tailMcD * REPS)} ${en ? "of" : "de"} ${intFmt(REPS)}` : '…'} />
          <Callout tone={stats && ratio > 8 ? 'warn' : 'info'}>
            <RichText text={en ? notesEn[fk] : info.note} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.35)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Histogram of $f$ in ${REPS} replicates with $n = ${intFmt(n).replace(/ /g, '\\,')}$` : `Histograma de $f$ en ${REPS} réplicas con $n = ${intFmt(n).replace(/ /g, '\\,')}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(x0, x1, narrow ? 4 : 6)} yTicks={[]} xLabel={en ? "value of f" : "valor de f"} ariaLabel={en ? "Histogram of the function with McDiarmid band and empirical quantiles" : "Histograma de la función con la banda de McDiarmid y los cuantiles empíricos"}>
              {/* zona imposible: fuera del rango de f */}
              {x0 < rLo && <rect x={sxA(x0)} y={mA.t} width={Math.max(0, sxA(rLo) - sxA(x0))} height={hA - mA.t - mA.b} fill="var(--ink-3)" opacity={0.1} />}
              {x1 > rHi && <rect x={sxA(rHi)} y={mA.t} width={Math.max(0, sxA(x1) - sxA(rHi))} height={hA - mA.t - mA.b} fill="var(--ink-3)" opacity={0.1} />}
              {stats && <rect x={sxA(Math.max(bandL, x0))} y={mA.t} width={Math.max(0, sxA(Math.min(bandR, x1)) - sxA(Math.max(bandL, x0)))} height={hA - mA.t - mA.b} fill="var(--viz-2)" opacity={0.1} />}
              {hist &&
                hist.counts.map((cnt, k) => {
                  if (!cnt) return null;
                  const a = sxA(hist.edges[k]);
                  const b = sxA(hist.edges[k + 1]);
                  return <rect key={k} x={p2(a + 0.4)} y={syA(cnt)} width={Math.max(1, p2(b - a - 0.8))} height={Math.max(0, p2(syA(0) - syA(cnt)))} fill="var(--viz-1)" opacity={0.78} />;
                })}
              {stats && bandInL && <line x1={sxA(bandL)} x2={sxA(bandL)} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="6 4" />}
              {stats && bandInR && <line x1={sxA(bandR)} x2={sxA(bandR)} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="6 4" />}
              {stats && (
                <>
                  <line x1={sxA(stats.q025)} x2={sxA(stats.q025)} y1={mA.t + 14} y2={hA - mA.b} stroke="var(--viz-1)" strokeWidth={1.6} />
                  <line x1={sxA(stats.q975)} x2={sxA(stats.q975)} y1={mA.t + 14} y2={hA - mA.b} stroke="var(--viz-1)" strokeWidth={1.6} />
                  <line x1={sxA(stats.m)} x2={sxA(stats.m)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.3} strokeOpacity={0.75} />
                </>
              )}
              {stats && !bandInL && !bandInR && (
                <SvgText x={(mA.l + wA - mA.r) / 2} y={mA.t + 12} anchor="middle" color="var(--viz-2)">
                  {`${en ? "← McDiarmid band" : "← la banda de McDiarmid"} (±${sig(hwMcD)}) ${en ? "exceeds axis →" : "se sale del eje →"}`}
                </SvgText>
              )}
              {stats && bandInR && (
                <SvgText x={sxA(bandR) - 4} y={mA.t + 12} anchor="end" color="var(--viz-2)">
                  McDiarmid 95 %
                </SvgText>
              )}
              {!data && (
                <SvgText x={(mA.l + wA - mA.r) / 2} y={hA / 2} anchor="middle" color="var(--ink-3)">{en ? "simulating…" : "\n                  simulando…\n                "}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "simulated histogram" : 'histograma simulado'), color: 'var(--viz-1)', kind: 'area' },
                { label: (en ? "2.5% and 97.5% quantiles" : 'cuantiles del 2.5 y 97.5 %'), color: 'var(--viz-1)', kind: 'line' },
                { label: (en ? "McDiarmid 95% band" : 'banda del 95 % de McDiarmid'), color: 'var(--viz-2)', kind: 'dash' },
                { label: (en ? "outside the possible range of f" : 'fuera del rango posible de f'), color: 'var(--ink-3)', kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Three dispersion scales (logarithmic axis)" : "Tres escalas de dispersión (eje logarítmico)"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${wB} ${hB}`} width={wB} height={hB} role="img" aria-label={en ? "Actual standard deviation, Efron–Stein bound and McDiarmid scale on a log axis" : "Desviación típica real, cota de Efron-Stein y escala de McDiarmid en escala logarítmica"} style={{ display: 'block', maxWidth: '100%' }}>
              {logTicks(lgLo, lgHi).map((t, i) => (
                <g key={i}>
                  <line x1={sxB(t.v)} x2={sxB(t.v)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-grid)" strokeWidth={t.minor ? 0.5 : 1} opacity={t.minor ? 0.7 : 1} />
                  {t.label && (
                    <text x={sxB(t.v)} y={hB - mB.b + 15} textAnchor="middle" style={TXT}>
                      {t.label}
                    </text>
                  )}
                </g>
              ))}
              {bars.map((b, i) => {
                const y = mB.t + i * rowB;
                const xe = sxB(Math.log10(Math.max(1e-12, b.v)));
                const rel = stats ? b.v / stats.sd : 1;
                return (
                  <g key={b.label}>
                    <SvgText x={mB.l} y={y + 13} color="var(--ink-2)" size={10.5}>
                      {b.label}
                    </SvgText>
                    <rect x={sxB(lgLo)} y={y + 19} width={Math.max(0, p2(xe - sxB(lgLo)))} height={17} fill={b.color} opacity={0.85} />
                    <SvgText x={xe > wB - 120 ? xe - 5 : xe + 5} y={y + 32} anchor={xe > wB - 120 ? 'end' : 'start'} color="var(--ink)" size={11}>
                      {i === 0 ? sig(b.v) : `${sig(b.v)}  (×${num(rel, rel < 10 ? 2 : 0)})`}
                    </SvgText>
                  </g>
                );
              })}
              {!stats && (
                <text x={wB / 2} y={hB / 2} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-3)' }}>{en ? "simulating…" : "\n                  simulando…\n                "}</text>
              )}
            </svg>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', lineHeight: 1.4, margin: '0.2rem 0.25rem 0' }}>
            <RichText text={en ? "Always $\\sqrt{\\Var f} \\le \\sqrt{v_{\\mathrm{ES}}} \\le \\tfrac12\\sqrt{\\sum_i c_i^2}$. Parenthesized factors show the excess over the actual standard deviation." : "Siempre $\\sqrt{\\Var f} \\le \\sqrt{v_{\\mathrm{ES}}} \\le \\tfrac12\\sqrt{\\sum_i c_i^2}$. Los factores entre paréntesis son el exceso sobre la desviación típica real."} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
