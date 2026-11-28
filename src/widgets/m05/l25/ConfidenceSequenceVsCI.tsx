import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, RichText, Button, Callout, Player, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, rng, panelTitle, scaleOf, logScaleOf, logTicks, linearTicks, linePath, bandPath, f2, pctf, mixtureBound, bestRho, Z975, COL } from './lib';

/*
  Interactivo 3 de m05-l25: secuencia de confianza frente a intervalos repetidos.
  Pregunta: si recalculo el intervalo al 95 % cada vez que llega un dato, ¿con qué probabilidad excluye en algún momento al valor
  verdadero? ¿Qué hay que pagar para que no ocurra?
  Datos: X_t ~ Bernoulli(μ). Se mira desde t = 20 hasta T = 2000. Tres procedimientos:
    - intervalo de Wald fijo recalculado: x̄ ± 1.96 √(x̄(1 − x̄)/t);
    - secuencia de confianza de Hoeffding con mezcla normal (σ = 1/2, ρ óptimo en t₀ = 500): x̄ ± u(t)/t;
    - secuencia de confianza por apuestas (capital cubierto de Waudby-Smith y Ramdas, con λ predecible y θ = 1/2):
      C_t = {m : (K⁺_t(m) + K⁻_t(m))/2 < 1/α}, evaluada en una rejilla de 241 valores de m.
  Sobre 200 secuencias se cuenta qué fracción excluye μ en algún instante: la del intervalo fijo es grande; las secuencias, ≤ 5 %
  por la desigualdad de Ville (para la de apuestas basta evaluar el capital en m = μ).
*/

const T = 2000;
const T0 = 20;
const R = 200;
const ALPHA = 0.05;
const STEPS = 61;
const GRID = 241;
const SIG = 0.5;
const RHO = bestRho(500, SIG);
const SEED_BASE = 9;
const DEFAULTS = { mu: 0.25, mix: true, bet: true };

/** λ predecible (plug-in de Waudby-Smith y Ramdas) para cada t, a partir de los datos x[0..T−1]. */
function plugInLambdas(x: Uint8Array, off: number) {
  const lams = new Float64Array(T);
  let sum = 0;
  let ss = 0.25;
  const c = Math.log(2 / ALPHA);
  for (let t = 1; t <= T; t++) {
    const s2 = ss / t; // σ̂²_{t−1}
    lams[t - 1] = Math.sqrt((2 * c) / (s2 * t * Math.log(1 + t)));
    const xi = x[off + t - 1];
    sum += xi;
    const muT = (0.5 + sum) / (t + 1);
    ss += (xi - muT) ** 2;
  }
  return lams;
}

const tAt = (s: number) => Math.round(T0 * (T / T0) ** (s / (STEPS - 1)));

export default function ConfidenceSequenceVsCI({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mu, setMu] = useState(DEFAULTS.mu);
  const [mix, setMix] = useState(DEFAULTS.mix);
  const [bet, setBet] = useState(DEFAULTS.bet);
  const [seed, setSeed] = useState(0);
  const stepper = useStepper(STEPS, { interval: 90, startAtEnd: true });
  const [ref, w] = useWidth<HTMLDivElement>(700, 260);
  const tNow = tAt(stepper.step);

  const U = useMemo(() => {
    const r = rng(SEED_BASE + 53 * seed);
    const u = new Float64Array(R * T);
    for (let i = 0; i < u.length; i++) u[i] = r.uniform();
    return u;
  }, [seed]);

  const X = useMemo(() => {
    const x = new Uint8Array(R * T);
    for (let i = 0; i < x.length; i++) x[i] = U[i] < mu ? 1 : 0;
    return x;
  }, [U, mu]);

  const ub = useMemo(() => {
    const u = new Float64Array(T + 1);
    for (let t = 1; t <= T; t++) u[t] = mixtureBound(t, SIG, RHO, ALPHA) / t;
    return u;
  }, []);

  /* secuencia mostrada (la 0): medias, Wald, mezcla y apuestas */
  const shown = useMemo(() => {
    const mean = new Float64Array(T + 1);
    let s = 0;
    for (let t = 1; t <= T; t++) {
      s += X[t - 1];
      mean[t] = s / t;
    }
    const lams = plugInLambdas(X, 0);
    const ms = Array.from({ length: GRID }, (_, i) => (i + 0.5) / GRID);
    const lp = new Float64Array(GRID);
    const lm = new Float64Array(GRID);
    const betLo = new Float64Array(T + 1);
    const betHi = new Float64Array(T + 1);
    const thr = Math.log(1 / ALPHA);
    for (let t = 1; t <= T; t++) {
      const xi = X[t - 1];
      let lo = 1;
      let hi = 0;
      for (let j = 0; j < GRID; j++) {
        const m = ms[j];
        const lP = Math.min(lams[t - 1], 0.5 / m);
        const lM = Math.min(lams[t - 1], 0.5 / (1 - m));
        lp[j] += Math.log(1 + lP * (xi - m));
        lm[j] += Math.log(1 - lM * (xi - m));
        const a = Math.max(lp[j], lm[j]);
        const lk = a + Math.log(0.5 * Math.exp(lp[j] - a) + 0.5 * Math.exp(lm[j] - a));
        if (lk < thr) {
          if (m < lo) lo = m;
          if (m > hi) hi = m;
        }
      }
      betLo[t] = Math.max(0, lo - 0.5 / GRID);
      betHi[t] = Math.min(1, hi + 0.5 / GRID);
    }
    return { mean, betLo, betHi };
  }, [X]);

  /* 200 secuencias: primer instante en que cada procedimiento excluye μ */
  const cover = useMemo(() => {
    const wald = new Int32Array(R).fill(-1);
    const mixt = new Int32Array(R).fill(-1);
    const bets = new Int32Array(R).fill(-1);
    const thr = Math.log(1 / ALPHA);
    for (let r = 0; r < R; r++) {
      let s = 0;
      const lams = plugInLambdas(X, r * T);
      let lp = 0;
      let lm = 0;
      const lP = (l: number) => Math.min(l, 0.5 / mu);
      const lM = (l: number) => Math.min(l, 0.5 / (1 - mu));
      for (let t = 1; t <= T; t++) {
        const xi = X[r * T + t - 1];
        s += xi;
        lp += Math.log(1 + lP(lams[t - 1]) * (xi - mu));
        lm += Math.log(1 - lM(lams[t - 1]) * (xi - mu));
        if (t < T0) continue;
        const m = s / t;
        if (wald[r] < 0 && Math.abs(m - mu) > Z975 * Math.sqrt((m * (1 - m)) / t)) wald[r] = t;
        if (mixt[r] < 0 && Math.abs(m - mu) > ub[t]) mixt[r] = t;
        const a = Math.max(lp, lm);
        if (bets[r] < 0 && a + Math.log(0.5 * Math.exp(lp - a) + 0.5 * Math.exp(lm - a)) >= thr) bets[r] = t;
      }
    }
    return { wald, mixt, bets };
  }, [X, mu, ub]);

  const frac = (arr: Int32Array) => Array.from(arr).filter((v) => v >= 0 && v <= tNow).length / R;
  const fW = frac(cover.wald);
  const fM = frac(cover.mixt);
  const fB = frac(cover.bets);
  const failShown = cover.wald[0] >= 0 && cover.wald[0] <= tNow;

  const xbar = shown.mean[tNow];
  const wW = 2 * Z975 * Math.sqrt((xbar * (1 - xbar)) / tNow);
  const wM = 2 * ub[tNow];
  const wB = shown.betHi[tNow] - shown.betLo[tNow];

  /* dibujo */
  const m = { l: 40, r: 14, t: 14, b: 34 };
  const hgt = narrow ? 300 : 360;
  const y0 = Math.max(0, mu - 0.32);
  const y1 = Math.min(1, mu + 0.32);
  const sx = logScaleOf(T0, T, m.l, w - m.r);
  const sy = scaleOf(y0, y1, hgt - m.b, m.t);
  const curves = useMemo(() => {
    const ts: number[] = [];
    for (let t = T0; t <= tNow; t = t < 200 ? t + 1 : t + 4) ts.push(t);
    if (ts[ts.length - 1] !== tNow) ts.push(tNow);
    const mean = ts.map((t) => shown.mean[t]);
    const wl = ts.map((t) => shown.mean[t] - Z975 * Math.sqrt((shown.mean[t] * (1 - shown.mean[t])) / t));
    const wh = ts.map((t) => shown.mean[t] + Z975 * Math.sqrt((shown.mean[t] * (1 - shown.mean[t])) / t));
    const ml = ts.map((t) => shown.mean[t] - ub[t]);
    const mh = ts.map((t) => shown.mean[t] + ub[t]);
    const bl = ts.map((t) => shown.betLo[t]);
    const bh = ts.map((t) => shown.betHi[t]);
    return {
      mean: linePath(ts, mean, sx, sy),
      wald: bandPath(ts, wl, wh, sx, sy),
      waldLo: linePath(ts, wl, sx, sy),
      waldHi: linePath(ts, wh, sx, sy),
      mixLo: linePath(ts, ml, sx, sy),
      mixHi: linePath(ts, mh, sx, sy),
      bet: bandPath(ts, bl, bh, sx, sy),
      betLo: linePath(ts, bl, sx, sy),
      betHi: linePath(ts, bh, sx, sy),
    };
  }, [shown, ub, tNow, sx, sy]);

  /* instantes en que el intervalo fijo excluye μ en la secuencia mostrada */
  const misses = useMemo(() => {
    const out: number[] = [];
    for (let t = T0; t <= tNow; t++) {
      const mm = shown.mean[t];
      if (Math.abs(mm - mu) > Z975 * Math.sqrt((mm * (1 - mm)) / t)) out.push(t);
    }
    return out;
  }, [shown, mu, tNow]);

  const verdict = en
    ? failShown
      ? { tone: 'warn' as const, text: `**The fixed interval failed in this sequence** (first at $t = ${cover.wald[0]}$): an analyst stopping there would make a false “95 %” confidence claim. Among 200 sequences, ${pctf(fW, 0)} fail by $t = ${tNow}$; confidence sequences fail ${pctf(fM, 1)} and ${pctf(fB, 1)}.` }
      : { tone: 'info' as const, text: `In this sequence the fixed interval has not excluded $\\mu$, but it has done so in ${pctf(fW, 0)} of 200 sequences by $t = ${tNow}$. Confidence sequences: ${pctf(fM, 1)} (Hoeffding mixture) and ${pctf(fB, 1)} (betting).` }
    : failShown
    ? { tone: 'warn' as const, text: `**El intervalo fijo ha fallado en esta secuencia** (por primera vez en $t = ${cover.wald[0]}$): un analista que parase ahí afirmaría con un «95 %» de confianza algo falso. Sobre 200 secuencias, ${pctf(fW, 0)} fallan en algún instante hasta $t = ${tNow}$; las secuencias de confianza, ${pctf(fM, 1)} y ${pctf(fB, 1)}.` }
    : { tone: 'info' as const, text: `En esta secuencia el intervalo fijo aún no ha excluido $\\mu$, pero en ${pctf(fW, 0)} de las 200 lo ha hecho en algún instante hasta $t = ${tNow}$. Las secuencias de confianza: ${pctf(fM, 1)} (Hoeffding con mezcla) y ${pctf(fB, 1)} (apuestas).` };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setMu(DEFAULTS.mu);
        setMix(DEFAULTS.mix);
        setBet(DEFAULTS.bet);
        setSeed(0);
        stepper.setStep(STEPS - 1);
      }}
      hint={en ? 'Play the arriving data and watch red axis marks: times when the fixed interval excludes $\\mu$. Lower $\\mu$ to 0.05: the betting sequence adapts to small variance while Hoeffding does not.' : 'Reproduce la llegada de los datos y fíjate en las marcas rojas del eje: son los instantes en que el intervalo fijo deja fuera a $\\mu$. Baja $\\mu$ a 0.05: la secuencia por apuestas se adapta a la varianza pequeña y la de Hoeffding no.'}
      controls={
        <>
          <Slider label={en ? 'True mean $\\mu$ (Bernoulli)' : 'Media verdadera $\\mu$ (Bernoulli)'} value={mu} min={0.05} max={0.95} step={0.01} onChange={setMu} format={(v) => v.toFixed(2)} />
          <Toggle label={en ? 'Hoeffding mixture sequence' : 'Secuencia de Hoeffding con mezcla'} checked={mix} onChange={setMix} color={COL.cs} />
          <Toggle label={en ? 'Betting sequence' : 'Secuencia por apuestas'} checked={bet} onChange={setBet} color={COL.bet} />
          <Player stepper={stepper} label={() => `t = ${tNow}`} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another 200 sequences' : 'Otras 200 secuencias'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Sample mean at t = ${tNow}` : `Media muestral en t = ${tNow}`} value={f2(xbar, 3)} />
          <Readout label={en ? 'Width: fixed CI | Hoeffding mixture | betting' : 'Anchura: IC fijo | Hoeffding-mezcla | apuestas'} value={`${f2(wW, 3)} | ${f2(wM, 3)} | ${f2(wB, 3)}`} />
          <Readout label={en ? `Exclude $\\mu$ at some $t \\le ${tNow}$ (of 200): fixed CI` : `Excluyen $\\mu$ en algún $t \\le ${tNow}$ (de 200): IC fijo`} value={pctf(fW, 1)} emphasis />
          <Readout label={en ? 'Same: Hoeffding mixture | betting' : 'Ídem: Hoeffding-mezcla | apuestas'} value={`${pctf(fM, 1)} | ${pctf(fB, 1)}`} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? 'Intervals for a Bernoulli mean as data arrive (observed from $t = 20$)' : 'Intervalos para la media de una Bernoulli a medida que llegan los datos (se mira desde $t = 20$)'} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame
          width={w}
          height={hgt}
          m={m}
          sx={sx}
          sy={sy}
          xTicks={logTicks(T0, T, !narrow)}
          yTicks={linearTicks(y0, y1, 6)}
          xLabel={en ? 'number of observations t (log scale)' : 'número de observaciones t (escala logarítmica)'}
          ariaLabel={en ? 'Recalculated fixed interval, confidence sequences and true mean by observation count' : 'Intervalo fijo recalculado, secuencias de confianza y media verdadera en función del número de observaciones'}
          overlay={
            <SvgText x={w - m.r - 4} y={sy(mu) - 6} anchor="end" color="var(--ink)" size={10.5}>
              {`μ = ${f2(mu, 2)}`}
            </SvgText>
          }
        >
          <path d={curves.wald} fill={COL.fixed} opacity={0.2} />
          <path d={curves.waldLo} fill="none" stroke={COL.fixed} strokeWidth={1.4} />
          <path d={curves.waldHi} fill="none" stroke={COL.fixed} strokeWidth={1.4} />
          {bet && (
            <>
              <path d={curves.bet} fill={COL.bet} opacity={0.08} />
              <path d={curves.betLo} fill="none" stroke={COL.bet} strokeWidth={2} />
              <path d={curves.betHi} fill="none" stroke={COL.bet} strokeWidth={2} />
            </>
          )}
          {mix && (
            <>
              <path d={curves.mixLo} fill="none" stroke={COL.cs} strokeWidth={2} strokeDasharray="6 3" />
              <path d={curves.mixHi} fill="none" stroke={COL.cs} strokeWidth={2} strokeDasharray="6 3" />
            </>
          )}
          <line x1={m.l} x2={w - m.r} y1={sy(mu)} y2={sy(mu)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="2 3" />
          <path d={curves.mean} fill="none" stroke={COL.path} strokeWidth={1.6} />
          {misses.map((t) => (
            <line key={t} x1={sx(t)} x2={sx(t)} y1={hgt - m.b} y2={hgt - m.b - 9} stroke={COL.bad} strokeWidth={1.4} />
          ))}
          <circle cx={sx(tNow)} cy={sy(xbar)} r={4.5} fill={COL.path} stroke="var(--viz-surface)" strokeWidth={1.5} />
        </Frame>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'sample mean' : 'media muestral', color: COL.path, kind: 'line' },
            { label: en ? 'recalculated fixed 95 % CI' : 'IC fijo al 95 % recalculado', color: COL.fixed, kind: 'area' },
            ...(mix ? [{ label: en ? 'Hoeffding mixture sequence' : 'secuencia de Hoeffding con mezcla', color: COL.cs, kind: 'dash' as const }] : []),
            ...(bet ? [{ label: en ? 'betting sequence' : 'secuencia por apuestas', color: COL.bet, kind: 'line' as const }] : []),
            { label: en ? 'fixed CI excludes μ' : 'el IC fijo excluye a μ', color: COL.bad, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
