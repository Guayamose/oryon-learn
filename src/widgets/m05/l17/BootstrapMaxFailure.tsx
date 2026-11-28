import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, logTicks, rng, f2, pctf, linePath, type Tick } from './lib';

/*
  Interactivo 3 de m05-l17: el bootstrap del máximo.
  Muestra U(0, θ) con θ = 1. La distribución verdadera de n(θ − máx) tiene función de distribución 1 − (1 − t/n)^n,
  continua, con límite Exp(1). La bootstrap de n(máx − máx*) es exacta (sin Monte Carlo): vale 1 − (K/n)^n con
  K = #{X_i < máx − t/n}, y en t = 0 salta a 1 − (1 − 1/n)^n ≈ 0.632. El bootstrap m de n usa m(máx − máx*_m),
  cuyo átomo 1 − (1 − 1/n)^m ≈ m/n desaparece si m/n → 0. Opcionalmente, el bootstrap paramétrico U(0, máx).
*/

const NS = [10, 20, 50, 100, 200, 500, 1000];
const TMAX = 5;
const GRID = 500;
const C_TRUE = 'var(--ink)';
const C_LIM = 'var(--ink-3)';
const C_NN = 'var(--viz-8)';
const C_MN = 'var(--viz-3)';
const C_PAR = 'var(--viz-7)';

/** m a partir de la posición s ∈ [0, 1] del deslizador (escala logarítmica entre 2 y n). */
const mOf = (n: number, s: number) => Math.max(2, Math.min(n, Math.round(2 * Math.pow(n / 2, s))));

export default function BootstrapMaxFailure({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [nIdx, setNIdx] = useState(4);
  const [s, setS] = useState(0.5);
  const [seed, setSeed] = useState(1);
  const [showPar, setShowPar] = useState(false);
  const [refA, wA] = useWidth<HTMLDivElement>(460, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const n = NS[nIdx];
  const m = mOf(n, s);

  const d = useMemo(() => {
    const g = rng(seed * 104729 + n);
    const u = new Float64Array(n);
    for (let i = 0; i < n; i++) u[i] = g.uniform();
    u.sort();
    const mx = u[n - 1];
    const ts: number[] = [];
    const fTrue: number[] = [];
    const fLim: number[] = [];
    const fNN: number[] = [];
    const fMN: number[] = [];
    const fPar: number[] = [];
    // K(c) = #{u_i < c}, con u ordenado; puntero creciente porque c decrece con t
    const countBelow = (c: number) => {
      let lo = 0;
      let hi = n;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (u[mid] < c) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    let ksNN = 0;
    let ksMN = 0;
    for (let i = 0; i <= GRID; i++) {
      const t = (TMAX * i) / GRID;
      ts.push(t);
      const ft = t >= n ? 1 : 1 - Math.pow(1 - t / n, n);
      fTrue.push(ft);
      fLim.push(1 - Math.exp(-t));
      const fnn = 1 - Math.pow(countBelow(mx - t / n) / n, n);
      const fmn = 1 - Math.pow(countBelow(mx - t / m) / n, m);
      fNN.push(fnn);
      fMN.push(fmn);
      fPar.push(t >= n * mx ? 1 : 1 - Math.pow(1 - t / (n * mx), n));
      ksNN = Math.max(ksNN, Math.abs(fnn - ft));
      ksMN = Math.max(ksMN, Math.abs(fmn - ft));
    }
    return { u, mx, ts, fTrue, fLim, fNN, fMN, fPar, ksNN, ksMN };
  }, [n, m, seed]);

  const atomNN = 1 - Math.pow(1 - 1 / n, n);
  const atomMN = 1 - Math.pow(1 - 1 / n, m);

  /* panel A: funciones de distribución */
  const STRIP = 34;
  const hA = narrow ? 270 : 300;
  const mA = { l: 36, r: 12, t: 12 + STRIP, b: 38 };
  const sxA = scaleOf(0, TMAX, mA.l, wA - mA.r);
  const syA = scaleOf(0, 1, hA - mA.b, mA.t);
  const yTicksA: Tick[] = [0, 0.25, 0.5, 0.632, 0.75, 1].map((v) => ({ v, label: v === 0.632 ? '0.632' : String(v), minor: v === 0.25 || v === 0.75 }));
  const sxU = scaleOf(0, 1, mA.l, wA - mA.r);
  const yU = 12 + STRIP / 2 - 2;

  /* panel B: masa del átomo frente a n */
  const hB = hA;
  const mB = { l: 40, r: 14, t: 12, b: 38 };
  const lx = (v: number) => Math.log10(v);
  const sxBl = scaleOf(lx(5), lx(2000), mB.l, wB - mB.r);
  const sxB = (v: number) => sxBl(lx(v));
  const syB = scaleOf(0, 0.8, hB - mB.b, mB.t);
  const nn: number[] = [];
  const aNN: number[] = [];
  const aMN: number[] = [];
  for (let i = 0; i <= 120; i++) {
    const v = Math.pow(10, lx(5) + ((lx(2000) - lx(5)) * i) / 120);
    nn.push(v);
    aNN.push(1 - Math.pow(1 - 1 / v, v));
    const mv = Math.max(2, Math.min(v, 2 * Math.pow(v / 2, s)));
    aMN.push(1 - Math.pow(1 - 1 / v, mv));
  }
  const xTicksB = logTicks(5, 2000).map((t) => ({ ...t, v: t.v }));

  const message = `Con $n = ${n}$, el bootstrap pone una masa de ${pctf(atomNN, 1)} en $T^\\ast = 0$ (el máximo remuestreado coincide con el observado), mientras que la ley verdadera es continua: la distancia de Kolmogorov entre ambas es ${f2(d.ksNN, 3)} y no baja al crecer $n$. Con $m = ${m}$ el átomo pesa ${pctf(atomMN, 1)} y la distancia es ${f2(d.ksMN, 3)}.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setNIdx(4);
        setS(0.5);
        setSeed(1);
        setShowPar(false);
      }}
      hint={en ? "Increase $n$ to 1000: the red jump at $t = 0$ remains. Then lower $m$: the green steps approach the true curve. If $m$ reaches $n$, you return to the ordinary bootstrap." : "Sube $n$ hasta 1000: el salto rojo en $t = 0$ no se va. Después baja $m$: la escalera verde se pega a la curva verdadera. Si $m$ llega a $n$, vuelves al bootstrap ordinario."}
      controls={
        <>
          <Slider label={en ? "Sample size $n$" : "Tamaño de la muestra $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Slider label={en ? "Resample size $m$ (logarithmic scale)" : "Tamaño de la remuestra $m$ (escala logarítmica)"} value={s} min={0} max={1} step={0.01} onChange={setS} format={() => `m = ${m}`} color={C_MN} />
          <Toggle label={en ? "Parametric bootstrap U(0, max)" : "Bootstrap paramétrico U(0, máx)"} checked={showPar} onChange={setShowPar} color={C_PAR} />
          <Button onClick={() => setSeed((v) => v + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$P^\ast(\max^\ast = \max)$ con $m = n$" value={pctf(atomNN, 2)} color={C_NN} />
          <Readout label={en ? "Same for $m$ out of $n$: $1 - (1 - 1/n)^m$" : "Ídem con $m$ de $n$: $1 - (1 - 1/n)^m$"} value={pctf(atomMN, 2)} color={C_MN} />
          <Readout label={en ? "Kolmogorov distance to the true law: $n$ out of $n$ | $m$ out of $n$" : "Distancia de Kolmogorov a la ley verdadera: $n$ de $n$ | $m$ de $n$"} value={`${f2(d.ksNN, 3)} | ${f2(d.ksMN, 3)}`} />
          <Callout tone="warn">
            <RichText text={en ? `With $n = ${n}$, the bootstrap places mass ${pctf(atomNN, 1)} at $T^\\ast = 0$ (the resampled maximum equals the observed maximum), while the true law is continuous: the Kolmogorov distance between them is ${f2(d.ksNN, 3)} and does not shrink as $n$ grows. With $m = ${m}$ the atom has mass ${pctf(atomMN, 1)} and the distance is ${f2(d.ksMN, 3)}.` : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.45)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Above, the sample in $[0, 1]$. Below, distribution functions of $n(\\theta - \\max)$ and its bootstrap versions" : "Arriba, la muestra en $[0, 1]$. Abajo, funciones de distribución de $n(\\theta - \\max)$ y de sus versiones bootstrap"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame
              width={wA}
              height={hA}
              m={mA}
              sx={sxA}
              sy={syA}
              xTicks={linearTicks(0, TMAX, 5)}
              yTicks={yTicksA}
              xLabel="t"
              ariaLabel={en ? "True and bootstrap distribution functions of the rescaled maximum" : "Funciones de distribución verdadera y bootstrap del máximo reescalado"}
              overlay={
                <g>
                  <line x1={sxU(0)} x2={sxU(1)} y1={yU} y2={yU} stroke="var(--viz-axis)" strokeWidth={1.2} />
                  {Array.from(d.u).map((v, i) => (
                    <circle key={i} cx={sxU(v)} cy={yU} r={i === n - 1 ? 4.5 : 2.2} fill={i === n - 1 ? C_NN : 'var(--viz-1)'} fillOpacity={i === n - 1 ? 1 : 0.55} />
                  ))}
                  <line x1={sxU(1)} x2={sxU(1)} y1={yU - 8} y2={yU + 8} stroke="var(--ink)" strokeWidth={2} />
                  <SvgText x={sxU(1) - 4} y={yU - 7} anchor="end" color="var(--ink)" size={10.5}>
                    θ = 1
                  </SvgText>
                </g>
              }
            >
              <line x1={sxA(0)} x2={sxA(TMAX)} y1={syA(1 - Math.exp(-1))} y2={syA(1 - Math.exp(-1))} stroke="var(--ink-3)" strokeWidth={0.8} strokeDasharray="2 3" />
              <path d={linePath(d.ts, d.fLim, sxA, syA)} fill="none" stroke={C_LIM} strokeWidth={1.4} strokeDasharray="5 4" />
              <path d={linePath(d.ts, d.fTrue, sxA, syA)} fill="none" stroke={C_TRUE} strokeWidth={2.2} />
              {showPar && <path d={linePath(d.ts, d.fPar, sxA, syA)} fill="none" stroke={C_PAR} strokeWidth={2} strokeDasharray="7 3" />}
              <path d={`M${sxA(0)},${syA(0)}L${sxA(0)},${syA(d.fNN[0])}${linePath(d.ts, d.fNN, sxA, syA).replace(/^M/, 'L')}`} fill="none" stroke={C_NN} strokeWidth={2.2} />
              <path d={`M${sxA(0)},${syA(0)}L${sxA(0)},${syA(d.fMN[0])}${linePath(d.ts, d.fMN, sxA, syA).replace(/^M/, 'L')}`} fill="none" stroke={C_MN} strokeWidth={2.2} />
              <circle cx={sxA(0)} cy={syA(d.fNN[0])} r={4} fill={C_NN} />
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Mass of the atom at $T^\\ast = 0$ versus $n$" : "Masa del átomo en $T^\\ast = 0$ frente a $n$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={[0, 0.2, 0.4, 0.6, 0.8].map((v) => ({ v, label: String(v) }))} xLabel={en ? "n (logarithmic scale)" : "n (escala logarítmica)"} ariaLabel={en ? "Probability of repeating the maximum versus sample size" : "Probabilidad de repetir el máximo frente al tamaño muestral"}>
              <line x1={sxB(5)} x2={sxB(2000)} y1={syB(1 - Math.exp(-1))} y2={syB(1 - Math.exp(-1))} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="4 3" />
              <path d={linePath(nn, aNN, sxB, syB)} fill="none" stroke={C_NN} strokeWidth={2.2} />
              <path d={linePath(nn, aMN, sxB, syB)} fill="none" stroke={C_MN} strokeWidth={2.2} />
              <line x1={sxB(n)} x2={sxB(n)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={sxB(n)} cy={syB(atomNN)} r={4.5} fill={C_NN} />
              <circle cx={sxB(n)} cy={syB(atomMN)} r={4.5} fill={C_MN} />
              <SvgText x={wB - mB.r - 4} y={syB(1 - Math.exp(-1)) + 16} anchor="end" color="var(--ink-2)" size={10.5}>
                1 − 1/e
              </SvgText>
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: (en ? "true" : 'verdadera'), color: C_TRUE, kind: 'line' },
            { label: (en ? "Exp(1) limit" : 'límite Exp(1)'), color: C_LIM, kind: 'dash' },
            { label: (en ? "n-out-of-n bootstrap" : 'bootstrap n de n'), color: C_NN, kind: 'line' },
            { label: (en ? "m-out-of-n bootstrap" : 'bootstrap m de n'), color: C_MN, kind: 'line' },
            ...(showPar ? [{ label: (en ? "parametric" : 'paramétrico'), color: C_PAR, kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
