import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, rng, f2, POPS, drawSample, bootReps, sdOf, sortedCopy, quantSorted, type Tick } from './lib';

/*
  Interactivo 4 de m05-l16: el jackknife y la mediana.
  Población normal estándar. Para cada n de una rejilla (impar), 60 muestras: se calcula el error estándar jackknife
  (con los n estimadores «dejando uno fuera») y el bootstrap (B = 100) y se dividen por el verdadero (simulado con 1500 muestras).
  Panel izquierdo: los pseudo-valores de una muestra, ordenados por posición: para la media son los propios datos centrados;
  para la mediana solo hay dos (tres) valores distintos, porque al quitar una observación la mediana solo puede tomar
  un par de valores vecinos.
  Panel derecho: la razón SE estimado / SE verdadero para cada n. Para la media, el jackknife converge a 1 (de hecho es exacto: S/√n);
  para la mediana su dispersión no se reduce con n, mientras que el bootstrap sí converge.
*/

const NS = [11, 21, 41, 81, 161, 321, 641];
const R = 60;
const B = 100;
const RT = 1500;
const C_J = 'var(--viz-8)';
const C_B = 'var(--viz-1)';
type St = 'mean' | 'median';

/** Estimadores «dejando uno fuera» de la media o la mediana, en el orden de la muestra ordenada. */
function leaveOneOut(sorted: Float64Array, stat: St): Float64Array {
  const n = sorted.length;
  const out = new Float64Array(n);
  if (stat === 'mean') {
    let s = 0;
    for (let i = 0; i < n; i++) s += sorted[i];
    for (let i = 0; i < n; i++) out[i] = (s - sorted[i]) / (n - 1);
    return out;
  }
  // n impar = 2m + 1: al quitar un dato quedan 2m y la mediana es la media de las posiciones m − 1 y m del resto
  const m = (n - 1) / 2;
  for (let r = 0; r < n; r++) {
    const get = (p: number) => (p < r ? sorted[p] : sorted[p + 1]);
    out[r] = (get(m - 1) + get(m)) / 2;
  }
  return out;
}

const jackSE = (loo: Float64Array) => {
  const n = loo.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += loo[i];
  m /= n;
  let s = 0;
  for (let i = 0; i < n; i++) s += (loo[i] - m) * (loo[i] - m);
  return Math.sqrt(((n - 1) / n) * s);
};

const statOf = (sorted: Float64Array, stat: St) => (stat === 'mean' ? sorted.reduce((a, b) => a + b, 0) / sorted.length : quantSorted(sorted, sorted.length, 0.5));

export default function JackknifeMedianFailure({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [stat, setStat] = useState<St>('median');
  const [nIdx, setNIdx] = useState(3);
  const [seedA, setSeedA] = useState(2);
  const [refA, wA] = useWidth<HTMLDivElement>(360, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 240);

  const study = useMemo(() => {
    const P = POPS.normal;
    const rows = NS.map((n, ni) => {
      const g = rng(ni * 7717 + 3);
      const sts = new Float64Array(RT);
      const w = new Float64Array(n);
      for (let i = 0; i < RT; i++) {
        const x = drawSample(P, n, g);
        w.set(x);
        w.sort();
        sts[i] = statOf(w, stat);
      }
      const seT = sdOf(sts);
      const rj: number[] = [];
      const rb: number[] = [];
      for (let r = 0; r < R; r++) {
        const x = drawSample(P, n, rng(ni * 100003 + r * 131 + 17));
        const s = sortedCopy(x);
        rj.push(jackSE(leaveOneOut(s, stat)) / seT);
        rb.push(sdOf(bootReps(x, stat, B, rng(ni * 90001 + r * 71 + 5))) / seT);
      }
      return { n, seT, rj, rb };
    });
    return rows;
  }, [stat]);

  const n = NS[nIdx];
  const row = study[nIdx];
  const one = useMemo(() => {
    const x = drawSample(POPS.normal, n, rng(nIdx * 5003 + seedA * 7919));
    const s = sortedCopy(x);
    const loo = leaveOneOut(s, stat);
    const th = statOf(s, stat);
    const scale = row.seT * Math.sqrt(n);
    const pseudo = Array.from(loo, (v) => ((n - 1) * (th - v)) / scale);
    const distinct = new Set(Array.from(loo, (v) => v.toFixed(12))).size;
    const seJ = jackSE(loo);
    const seB = sdOf(bootReps(x, stat, 400, rng(seedA * 31 + nIdx)));
    return { pseudo, distinct, seJ, seB };
  }, [n, nIdx, seedA, stat, row.seT]);

  const q = (a: number[], p: number) => quantSorted(sortedCopy(a), a.length, p);
  const jMed = q(row.rj, 0.5);
  const jLo = q(row.rj, 0.1);
  const jHi = q(row.rj, 0.9);
  const bMed = q(row.rb, 0.5);
  const bLo = q(row.rb, 0.1);
  const bHi = q(row.rb, 0.9);

  /* panel A: pseudo-valores */
  const hP = narrow ? 230 : 260;
  const mA = { l: 40, r: 10, t: 14, b: 38 };
  const YA = Math.max(2.5, Math.min(5, Math.ceil(Math.max(...one.pseudo.map(Math.abs)) * 2) / 2));
  const sxA = scaleOf(0, n + 1, mA.l, wA - mA.r);
  const syA = scaleOf(-YA, YA, hP - mA.b, mA.t);
  const dotsA: ReactNode[] = one.pseudo.map((v, i) => <circle key={i} cx={sxA(i + 1)} cy={syA(v)} r={n > 200 ? 1.9 : n > 60 ? 2.6 : 3.4} fill={C_J} fillOpacity={0.85} />);

  /* panel B: razones por n */
  const mB = { l: 40, r: 10, t: 14, b: 38 };
  const sxB = scaleOf(0, NS.length, mB.l, wB - mB.r);
  const LY0 = Math.log10(0.15);
  const LY1 = Math.log10(5);
  const syB = scaleOf(LY0, LY1, hP - mB.b, mB.t);
  const ly = (v: number) => syB(Math.log10(Math.max(0.15, Math.min(5, v))));
  const xTicksB: Tick[] = NS.map((v, i) => ({ v: i + 0.5, label: String(v) }));
  const yTicksB: Tick[] = [0.25, 0.5, 1, 2, 4].map((v) => ({ v: Math.log10(v), label: String(v) }));
  const stripW = (sxB(1) - sxB(0)) * 0.2;
  const dotsB: ReactNode[] = [];
  study.forEach((r, i) => {
    const cx = sxB(i + 0.5);
    r.rj.forEach((v, k) => dotsB.push(<circle key={`j${i}-${k}`} cx={cx - stripW * 0.95 + ((k * 37) % 17) * (stripW * 0.9) / 17} cy={ly(v)} r={2} fill={C_J} fillOpacity={0.5} />));
    r.rb.forEach((v, k) => dotsB.push(<circle key={`b${i}-${k}`} cx={cx + stripW * 0.05 + ((k * 37) % 17) * (stripW * 0.9) / 17} cy={ly(v)} r={2} fill={C_B} fillOpacity={0.5} />));
    const mj = q(r.rj, 0.5);
    const mb = q(r.rb, 0.5);
    dotsB.push(<line key={`mj${i}`} x1={cx - stripW * 1.0} x2={cx - stripW * 0.0} y1={ly(mj)} y2={ly(mj)} stroke={C_J} strokeWidth={3} />);
    dotsB.push(<line key={`mb${i}`} x1={cx} x2={cx + stripW * 1.0} y1={ly(mb)} y2={ly(mb)} stroke={C_B} strokeWidth={3} />);
  });

  const reset = () => {
    setStat('median');
    setNIdx(3);
    setSeedA(2);
  };

  const msg =
    stat === 'median'
      ? `Con $n = ${n}$ los ${n} estimadores «dejando uno fuera» toman solo ${one.distinct} valores distintos, y el error estándar jackknife de esta muestra es ${f2(one.seJ, 3)} frente al verdadero ${f2(row.seT, 3)}. Entre muestras, la razón jackknife/verdadero va de ${f2(jLo, 2)} a ${f2(jHi, 2)} (percentiles 10 y 90) y no se estrecha al crecer $n$; la del bootstrap, de ${f2(bLo, 2)} a ${f2(bHi, 2)}.`
      : `Con la media, el jackknife no falla: sus pseudo-valores son los propios datos centrados y el error estándar jackknife es exactamente $S/\\sqrt n$. La razón con el verdadero va de ${f2(jLo, 2)} a ${f2(jHi, 2)} (percentiles 10 y 90) y converge a 1, igual que la del bootstrap.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "For the median, observe on the left how pseudovalues cluster at two levels (plus one isolated point, the central observation), and on the right how the red cloud (jackknife) does not narrow as $n$ grows, while the blue cloud (bootstrap) does. Switch to the mean to see the contrast." : "Con la mediana, observa en la izquierda cómo los pseudo-valores se agrupan en dos niveles (más un punto aislado, el del dato central), y en la derecha cómo la nube roja (jackknife) no se estrecha al subir $n$, mientras la azul (bootstrap) sí. Cambia a la media para ver el contraste."}
      controls={
        <>
          <Segmented label={en ? "Statistic" : "Estadístico"} value={stat} options={[{ value: 'mean', label: (en ? "mean" : 'media') }, { value: 'median', label: (en ? "median" : 'mediana') }]} onChange={(v) => setStat(v as St)} />
          <Slider label={en ? "Sample size $n$ in the left panel" : "Tamaño $n$ de la muestra del panel izquierdo"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <div>
            <Button onClick={() => setSeedA((s) => s + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Distinct values among the $n$ leave-one-out estimates" : "Valores distintos entre los $n$ estimadores «dejando uno fuera»"} value={en ? `${one.distinct} of ${n}` : `${one.distinct} de ${n}`} emphasis color={C_J} />
          <Readout label={en ? "This sample: jackknife SE | bootstrap SE | true SE" : "Esta muestra: EE jackknife | EE bootstrap | EE verdadero"} value={`${f2(one.seJ, 3)} | ${f2(one.seB, 3)} | ${f2(row.seT, 3)}`} />
          <Readout label={en ? `Estimated SE / true SE, ${R} samples with $n = ${n}$: jackknife` : `Razón EE/EE verdadero, ${R} muestras con $n = ${n}$: jackknife`} value={`${f2(jMed, 2)} (${f2(jLo, 2)} ${en ? 'to' : 'a'} ${f2(jHi, 2)})`} color={C_J} />
          <Readout label={en ? "Estimated SE / true SE: bootstrap" : "Razón EE/EE verdadero: bootstrap"} value={`${f2(bMed, 2)} (${f2(bLo, 2)} ${en ? 'to' : 'a'} ${f2(bHi, 2)})`} color={C_B} />
          <Callout tone={stat === 'median' ? 'warn' : 'good'}>
            <RichText text={en ? (stat === 'median' ? `With $n = ${n}$, the ${n} leave-one-out estimates take only ${one.distinct} distinct values, and the jackknife standard error of this sample is ${f2(one.seJ, 3)} versus the true ${f2(row.seT, 3)}. Across samples, the jackknife-to-true ratio ranges from ${f2(jLo, 2)} to ${f2(jHi, 2)} (10th and 90th percentiles) and does not narrow as $n$ grows; the bootstrap ratio ranges from ${f2(bLo, 2)} to ${f2(bHi, 2)}.` : `For the mean, the jackknife succeeds: its pseudovalues are the centered data themselves, and its standard error is exactly $S/\\sqrt n$. The ratio to the true value ranges from ${f2(jLo, 2)} to ${f2(jHi, 2)} (10th and 90th percentiles) and converges to 1, as does the bootstrap ratio.`) : msg} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Centered pseudovalues $\\tilde\\theta_i - \\hat\\theta$ from a sample with $n = ${n}$ (in units of $\\sqrt n\\,\\mathrm{SE}$)` : `Pseudo-valores centrados $\\tilde\\theta_i - \\hat\\theta$ de una muestra con $n = ${n}$ (en unidades de $\\sqrt n\\,\\mathrm{EE}$)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, n, narrow ? 3 : 5).filter((t) => t.v > 0)} yTicks={linearTicks(-YA, YA, 5)} xLabel={en ? "removed observation (position in the sorted sample)" : "observación quitada (posición en la muestra ordenada)"} ariaLabel={en ? "Jackknife pseudovalues from a sample, ordered by the removed observation" : "Pseudo-valores jackknife de una muestra, ordenados por la observación eliminada"}>
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0)} y2={syA(0)} stroke="var(--ink-2)" strokeDasharray="4 3" />
              {dotsA}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Estimated / true standard error ratio, in 60 samples for each $n$" : "Razón error estándar estimado / verdadero, en 60 muestras por cada $n$"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hP} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={yTicksB} xLabel={en ? "sample size n" : "tamaño de la muestra n"} ariaLabel={en ? "Ratio of jackknife or bootstrap standard error to the true value for different sample sizes" : "Razón entre el error estándar jackknife o bootstrap y el verdadero para distintos tamaños de muestra"}>
              <rect x={sxB(nIdx)} y={mB.t} width={sxB(1) - sxB(0)} height={hP - mB.b - mB.t} fill="var(--ink-3)" fillOpacity={0.1} />
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0)} y2={syB(0)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
              {dotsB}
              <SvgText x={mB.l + 4} y={syB(0) - 6} color="var(--ink)" size={10}>{en ? "True SE" : "\n                EE verdadero\n              "}</SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'jackknife', color: C_J, kind: 'line' },
                { label: 'bootstrap (B = 100)', color: C_B, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
