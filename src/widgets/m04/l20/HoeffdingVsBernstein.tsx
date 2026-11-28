import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, RichText, Callout } from '@/widgets/kit';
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
  linePath,
  logTicks,
  linearTicks,
  hoeffdingHalf,
  bernsteinHalf,
  klDeviations,
  normInv,
  type Tick,
} from './lib';

/*
  Interactivo 1 de m04-l20: Hoeffding frente a Bernstein.
  Pregunta: ¿cuánto se pierde por usar solo el rango y no la varianza?
  Variables en [0, 1] con media p (el caso peor de varianza p(1 − p) es la Bernoulli). Izquierda: semianchura bilateral
  de cada intervalo frente a n en log-log; Hoeffding tiene pendiente −1/2 siempre, Bernstein −1 mientras domina el
  término de rango bL/(3n) y −1/2 después, y Chernoff-KL es la cota exacta de Chernoff para la Bernoulli. Derecha: los
  intervalos alrededor de p para el n elegido, con la parte imposible (por debajo de 0) atenuada.
*/

type DeltaKey = '0.1' | '0.05' | '0.01';
const COL = { H: 'var(--viz-2)', B: 'var(--viz-1)', KL: 'var(--viz-3)', CLT: 'var(--ink-3)' };
const LN_MIN = 1;
const LN_MAX = 5;
const LP_MIN = -4;
const LP_MAX = Math.log10(0.5);
const GRID = Array.from({ length: 121 }, (_, i) => LN_MIN + ((LN_MAX - LN_MIN) * i) / 120);
const X_TICKS: Tick[] = logTicks(LN_MIN, LN_MAX);
const Y_LO = -4.5;
const Y_HI = 0;
const Y_TICKS: Tick[] = logTicks(Y_LO, Y_HI, false);

const roundP = (lp: number) => {
  const p = 10 ** lp;
  return Number(p.toPrecision(p < 0.01 ? 1 : 2));
};

export default function HoeffdingVsBernstein({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const narrow = useNarrow();
  const [lp, setLp] = useState(Math.log10(0.01));
  const [ln, setLn] = useState(3);
  const [dk, setDk] = useState<DeltaKey>('0.05');
  const [refA, wA] = useWidth<HTMLDivElement>(440, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);

  const p = roundP(lp);
  const n = Math.round(10 ** ln);
  const delta = Number(dk);
  const L = Math.log(2 / delta);
  const s2 = p * (1 - p);
  const b = Math.max(p, 1 - p);
  const z = normInv(1 - delta / 2);

  const curves = useMemo(() => {
    const H: number[] = [];
    const B: number[] = [];
    const K: number[] = [];
    const T: number[] = [];
    for (const g of GRID) {
      const nn = 10 ** g;
      H.push(Math.log10(hoeffdingHalf(nn, delta)));
      B.push(Math.log10(bernsteinHalf(nn, s2, b, delta).eps));
      K.push(Math.log10(klDeviations(p, nn, delta)[1]));
      T.push(Math.log10((z * Math.sqrt(s2)) / Math.sqrt(nn)));
    }
    return { H, B, K, T };
  }, [p, s2, b, delta, z]);

  const eH = hoeffdingHalf(n, delta);
  const bern = bernsteinHalf(n, s2, b, delta);
  const eB = bern.eps;
  const [kDown, kUp] = klDeviations(p, n, delta);
  const eT = (z * Math.sqrt(s2)) / Math.sqrt(n);
  const nStar = (b * b * L) / (18 * s2);
  const regimeFast = bern.range > bern.gauss;
  const epsRel = 0.1 * p;
  const nH = L / (2 * epsRel * epsRel);
  // n mínimo con √(2σ²L/n) + bL/(3n) ≤ ε: cuadrática en x = 1/√n
  const qa = (b * L) / 3;
  const qb = Math.sqrt(2 * s2 * L);
  const xr = (-qb + Math.sqrt(qb * qb + 4 * qa * epsRel)) / (2 * qa);
  const nB = 1 / (xr * xr);

  /* ---------- panel A: semianchuras frente a n ---------- */
  const hA = narrow ? 280 : 320;
  const mA = { l: 50, r: 12, t: 22, b: 36 };
  const sxA = scaleOf(LN_MIN, LN_MAX, mA.l, wA - mA.r);
  const syA = scaleOf(Y_LO, Y_HI, hA - mA.b, mA.t);
  const lnStar = Math.log10(nStar);

  /* ---------- panel B: intervalos en el n elegido ---------- */
  const rows = [
    { key: 'H', label: 'Hoeffding', lo: p - eH, hi: p + eH, color: COL.H },
    { key: 'B', label: 'Bernstein', lo: p - eB, hi: p + eB, color: COL.B },
    { key: 'KL', label: 'Chernoff-KL', lo: p - kDown, hi: p + kUp, color: COL.KL },
    { key: 'CLT', label: tr("TCL (sin garantía)", "CLT (no guarantee)"), lo: p - eT, hi: p + eT, color: COL.CLT },
  ];
  const span = 1.12 * Math.max(eH, kUp, eB);
  const d0 = Math.max(-0.02 - span, p - span);
  const d1 = Math.min(1 + span, p + span);
  const rowH = 40;
  const mB = { l: 10, r: 12, t: 14, b: 36 };
  const hB = mB.t + rows.length * rowH + mB.b;
  const sxB = scaleOf(d0, d1, mB.l, wB - mB.r);
  const ticksB = linearTicks(d0, d1, narrow ? 4 : 5);

  const reset = () => {
    setLp(Math.log10(0.01));
    setLn(3);
    setDk('0.05');
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Baja $p$ hacia los sucesos raros y mira cómo se separan las dos curvas. Después mueve $n$ y busca el codo de Bernstein: a su izquierda, pendiente $-1$.", "Lower $p$ toward rare events and watch the curves separate. Then move $n$ and find the Bernstein elbow: to its left the slope is $-1$.")}
      controls={
        <>
          <Slider label={tr("Media $p$ (escala logarítmica)", "Mean $p$ (logarithmic scale)")} value={lp} min={LP_MIN} max={LP_MAX} step={0.01} onChange={setLp} format={() => String(p)} />
          <Slider label={tr("Tamaño de muestra $n$", "Sample size $n$")} value={ln} min={LN_MIN} max={LN_MAX} step={0.01} onChange={setLn} format={() => intFmt(n)} />
          <Segmented
            label={tr("Confianza $1 - \\delta$", "Confidence $1 - \\delta$")}
            value={dk}
            options={[
              { value: '0.1', label: '90 %' },
              { value: '0.05', label: '95 %' },
              { value: '0.01', label: '99 %' },
            ]}
            onChange={setDk}
          />
        </>
      }
      readouts={
        <>
          <Readout label={tr("$\\sigma^2 = p(1-p)$ frente al rango al cuadrado", "$\\sigma^2 = p(1-p)$ versus squared range")} value={(locale === 'en' ? `${sig(s2)} versus 1` : `${sig(s2)} frente a 1`)} />
          <Readout label={tr("Semianchura de Hoeffding", "Hoeffding half-width")} value={sig(eH)} color={COL.H} />
          <Readout label={tr("Semianchura de Bernstein", "Bernstein half-width")} value={sig(eB)} color={COL.B} emphasis />
          <Readout label={tr("Términos de Bernstein: $\\sqrt{2\\sigma^2 L/n}$ y $bL/(3n)$", "Bernstein terms: $\\sqrt{2\\sigma^2 L/n}$ and $bL/(3n)$")} value={(locale === 'en' ? `${sig(bern.gauss)} and ${sig(bern.range)}` : `${sig(bern.gauss)} y ${sig(bern.range)}`)} />
          <Readout label="Hoeffding / Bernstein" value={`${num(eH / eB, 1)}×`} />
          <Readout label={tr("Codo $n^* = b^2 L / (18\\sigma^2)$", "Elbow $n^* = b^2 L / (18\\sigma^2)$")} value={intFmt(nStar)} />
          <Readout label={tr("$n$ para error $p/10$: Hoeffding frente a Bernstein", "$n$ for error $p/10$: Hoeffding versus Bernstein")} value={(locale === 'en' ? `${sig(nH)} versus ${sig(nB)}` : `${sig(nH)} frente a ${sig(nB)}`)} />
          <Callout tone={regimeFast ? 'good' : 'info'}>
            <RichText
              text={
                regimeFast
                  ? tr("Régimen exponencial: domina el término de rango $bL/(3n)$ y la semianchura de Bernstein cae como $1/n$.", "Exponential regime: range term $bL/(3n)$ dominates, and Bernstein half-width falls as $1/n$.")
                  : tr("Régimen gaussiano: domina $\\sqrt{2\\sigma^2 L/n}$; Bernstein es Hoeffding con $\\sigma^2$ en lugar de $1/4$.", "Gaussian regime: $\\sqrt{2\\sigma^2 L/n}$ dominates; Bernstein is Hoeffding with $\\sigma^2$ in place of $1/4$.")
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.3)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={tr("Semianchura $\\varepsilon$ del intervalo bilateral frente a $n$ (log-log)", "Two-sided interval half-width $\\varepsilon$ versus $n$ (log-log)")} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={X_TICKS} yTicks={Y_TICKS} xLabel={tr("n (escala logarítmica)", "n (logarithmic scale)")} yLabel="ε" ariaLabel={tr("Semianchura de los intervalos de Hoeffding, Bernstein, Chernoff-KL y TCL frente al tamaño de muestra", "Half-width of Hoeffding, Bernstein, Chernoff-KL and CLT intervals versus sample size")}>
              <path d={linePath(GRID, curves.T, sxA, syA)} fill="none" stroke={COL.CLT} strokeWidth={1.4} strokeDasharray="3 3" />
              <path d={linePath(GRID, curves.K, sxA, syA)} fill="none" stroke={COL.KL} strokeWidth={2} />
              <path d={linePath(GRID, curves.H, sxA, syA)} fill="none" stroke={COL.H} strokeWidth={2.4} />
              <path d={linePath(GRID, curves.B, sxA, syA)} fill="none" stroke={COL.B} strokeWidth={2.6} />
              {lnStar > LN_MIN && lnStar < LN_MAX && (
                <>
                  <line x1={sxA(lnStar)} x2={sxA(lnStar)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 4" />
                  <SvgText x={sxA(lnStar) + 4} y={hA - mA.b - 8} color="var(--ink-3)">
                    n*
                  </SvgText>
                </>
              )}
              <line x1={sxA(ln)} x2={sxA(ln)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.6} />
              <circle cx={sxA(ln)} cy={syA(Math.log10(eH))} r={4.5} fill={COL.H} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxA(ln)} cy={syA(Math.log10(eB))} r={4.5} fill={COL.B} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={sxA(LN_MIN + 0.08)} y={syA(curves.H[6]) - 8} color={COL.H}>
                {tr(" pendiente −1/2 ", " slope −1/2 ")}</SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: tr("Hoeffding (solo el rango)", "Hoeffding (range only)"), color: COL.H, kind: 'line' },
                { label: tr("Bernstein (varianza y rango)", "Bernstein (variance and range)"), color: COL.B, kind: 'line' },
                { label: tr("Chernoff-KL (lado superior)", "Chernoff-KL (upper side)"), color: COL.KL, kind: 'line' },
                { label: tr("TCL: referencia asintótica", "CLT: asymptotic reference"), color: COL.CLT, kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={(locale === 'en' ? `Intervals $p \\pm \\varepsilon$ with $n = ${intFmt(n).replace(/ /g, '\\,')}$` : `Intervalos $p \\pm \\varepsilon$ con $n = ${intFmt(n).replace(/ /g, '\\,')}$`)} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${wB} ${hB}`} width={wB} height={hB} role="img" aria-label={tr("Intervalos de cada método alrededor de la media verdadera", "Intervals for each method around the true mean")} style={{ display: 'block', maxWidth: '100%' }}>
              {ticksB.map((t, i) => (
                <g key={i}>
                  <line x1={sxB(t.v)} x2={sxB(t.v)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={sxB(t.v)} y={hB - mB.b + 15} textAnchor="middle" style={TXT}>
                    {t.label}
                  </text>
                </g>
              ))}
              {d0 < 0 && <rect x={mB.l} y={mB.t} width={Math.max(0, sxB(0) - mB.l)} height={hB - mB.t - mB.b} fill="var(--ink-3)" opacity={0.08} />}
              {d0 < 0 && (
                <SvgText x={Math.max(mB.l + 4, sxB(0) - 4)} y={hB - mB.b - 4} anchor={sxB(0) - mB.l > 70 ? 'end' : 'start'} color="var(--ink-3)" size={10} weight={500}>
                  {tr("imposible: < 0", "impossible: < 0")}
                </SvgText>
              )}
              <line x1={sxB(0)} x2={sxB(0)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <line x1={sxB(p)} x2={sxB(p)} y1={mB.t - 4} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.5} />
              <text x={sxB(p)} y={hB - 6} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink)', fontWeight: 600 }}>
                {`p = ${p}`}
              </text>
              {rows.map((r, i) => {
                const y = mB.t + i * rowH + rowH / 2 + 4;
                const loC = Math.max(r.lo, 0);
                const hiC = Math.min(r.hi, 1);
                return (
                  <g key={r.key}>
                    {r.lo < 0 && <line x1={sxB(r.lo)} x2={sxB(0)} y1={y} y2={y} stroke={r.color} strokeWidth={7} strokeOpacity={0.22} strokeLinecap="butt" />}
                    <line x1={sxB(loC)} x2={sxB(hiC)} y1={y} y2={y} stroke={r.color} strokeWidth={7} strokeLinecap="butt" strokeDasharray={r.key === 'CLT' ? '4 2' : undefined} />
                    <SvgText x={Math.min(sxB(hiC) + 5, wB - mB.r - 2)} y={y - 7} anchor={sxB(hiC) + 90 > wB ? 'end' : 'start'} color={r.key === 'CLT' ? 'var(--ink-2)' : r.color} size={10.5}>
                      {r.label}
                    </SvgText>
                  </g>
                );
              })}
            </svg>
          </div>
          <div style={{ ...panelTitle, fontWeight: 400, marginTop: '0.35rem' }}>
            <RichText text={tr("La franja gris es la parte del intervalo por debajo de 0: Hoeffding la incluye porque no sabe que la varianza es pequeña.", "The gray region is the part of the interval below 0: Hoeffding includes it because it does not know the variance is small.")} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
