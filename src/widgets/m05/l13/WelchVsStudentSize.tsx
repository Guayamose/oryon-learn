import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, logScaleOf, linePath, rng, f2, pctf, twoSample, studentSeRatio, welchDf } from './lib';

/*
  Interactivo 1 de m05-l13: Student frente a Welch.
  Pregunta: si las dos poblaciones tienen la misma media (H0 cierta) pero distinta varianza, ¿con qué frecuencia rechaza cada test?
  Modelo: dos grupos normales N(0, σ₁²) de tamaño n₁ y N(0, σ₂²) de tamaño n₂. Se simulan R réplicas y para cada una se calcula
  el t de Student (varianza común) y el de Welch (Satterthwaite). Si un test es válido, sus valores p son uniformes y rechaza el 5 %.
  Panel izquierdo: histograma de valores p de cada test (20 casillas; la primera es la tasa de rechazo al nivel 0.05).
  Panel derecho: tamaño real de cada test frente al cociente σ₁/σ₂ con los n actuales (simulación aparte, con σ₂ = 1).
*/

const NS = [5, 10, 15, 20, 30, 40, 50, 100];
const RATIOS = [0.25, 1 / 3, 0.5, 0.7, 1, 1.4, 2, 3, 4];
const RATIO_LABEL = ['1/4', '1/3', '1/2', '1/1.4', '1', '1.4', '2', '3', '4'];
const NB = 20;
const R_MAIN = 4000;
const R_CURVE = 1000;
const C_STU = 'var(--viz-1)';
const C_WEL = 'var(--viz-2)';
const C_REJ = 'var(--viz-8)';

interface SimOut {
  hS: Float64Array;
  hW: Float64Array;
  sizeS: number;
  sizeW: number;
  dfW: number;
}

function simulate(n1: number, n2: number, s1: number, s2: number, R: number, seed: number): SimOut {
  const g = rng(seed);
  const z = new Float64Array(n1 + n2);
  const hS = new Float64Array(NB);
  const hW = new Float64Array(NB);
  let dfW = 0;
  for (let r = 0; r < R; r++) {
    for (let i = 0; i < n1; i++) z[i] = s1 * g.normal();
    for (let i = n1; i < n1 + n2; i++) z[i] = s2 * g.normal();
    const t = twoSample(z, n1, n2);
    hS[Math.min(NB - 1, Math.floor(t.pStudent * NB))]++;
    hW[Math.min(NB - 1, Math.floor(t.pWelch * NB))]++;
    dfW += t.dfWelch;
  }
  for (let b = 0; b < NB; b++) {
    hS[b] /= R;
    hW[b] /= R;
  }
  return { hS, hW, sizeS: hS[0], sizeW: hW[0], dfW: dfW / R };
}

const PRESETS: { label: string; n1: number; n2: number; ratio: number }[] = [
  { label: 'Tamaños iguales', n1: 3, n2: 3, ratio: 6 },
  { label: 'Pequeño y variable', n1: 1, n2: 5, ratio: 7 },
  { label: 'Grande y variable', n1: 5, n2: 1, ratio: 7 },
];

export default function WelchVsStudentSize({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [i1, setI1] = useState(1);
  const [i2, setI2] = useState(5);
  const [ir, setIr] = useState(7);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  const n1 = NS[i1];
  const n2 = NS[i2];
  const ratio = RATIOS[ir];

  const sim = useMemo(() => simulate(n1, n2, ratio, 1, R_MAIN, seed * 104729 + 7), [n1, n2, ratio, seed]);
  const curve = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    const yw: number[] = [];
    const M = 13;
    for (let k = 0; k < M; k++) {
      const r = 0.25 * 16 ** (k / (M - 1));
      const o = simulate(n1, n2, r, 1, R_CURVE, 977 + k * 31 + seed);
      xs.push(r);
      ys.push(o.sizeS);
      yw.push(o.sizeW);
    }
    return { xs, ys, yw };
  }, [n1, n2, seed]);

  const mc = 1.96 * Math.sqrt((0.05 * 0.95) / R_MAIN);
  const mcCurve = 1.96 * Math.sqrt((0.05 * 0.95) / R_CURVE);
  const se = studentSeRatio(n1, n2, ratio, 1);
  const dfTh = welchDf(n1, n2, ratio, 1);

  /* paneles de histograma */
  const hH = narrow ? 112 : 128;
  const mH = { l: 40, r: 10, t: 12, b: 24 };
  const sxH = scaleOf(0, 1, mH.l, wA - mH.r);
  const ymaxRaw = Math.max(0.12, ...Array.from(sim.hS), ...Array.from(sim.hW));
  const yMax = Math.ceil(ymaxRaw * 1.12 * 20) / 20;
  const yStep = yMax > 0.16 ? 0.1 : 0.05;
  const yTicks = [0, 1, 2, 3, 4, 5, 6].map((k) => k * yStep).filter((v) => v <= yMax + 1e-9).map((v) => ({ v, label: `${Math.round(v * 100)} %` }));
  const xTicksH = [0, 0.05, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: v === 0 ? undefined : String(v) }));

  const bw = sxH(1 / NB) - sxH(0);
  const histPanel = (h: Float64Array, c: string, name: string, size: number, key: string, showX: boolean) => {
    const hp = showX ? hH + 16 : hH - 14;
    const mb = showX ? 40 : 6;
    const sy = scaleOf(0, yMax, hp - mb, mH.t);
    return (
      <Frame
        width={wA}
        height={hp}
        m={{ ...mH, b: mb }}
        sx={sxH}
        sy={sy}
        xTicks={showX ? xTicksH : xTicksH.map((t) => ({ v: t.v }))}
        yTicks={yTicks}
        xLabel={showX ? (en ? 'p value' : 'valor p') : undefined}
        ariaLabel={en ? `Histogram of ${name} test p values under the null hypothesis` : `Histograma de los valores p del test ${name} bajo la hipótesis nula`}
      >
        {Array.from({ length: NB }, (_, b) => (
          <rect key={`${key}${b}`} x={sxH(b / NB) + bw * 0.06} y={sy(h[b])} width={Math.max(0.5, bw * 0.88)} height={Math.max(0, sy(0) - sy(h[b]))} fill={b === 0 ? C_REJ : c} fillOpacity={b === 0 ? 0.92 : 0.75} />
        ))}
        <line x1={mH.l} x2={wA - mH.r} y1={sy(0.05)} y2={sy(0.05)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
        <SvgText x={wA - mH.r - 4} y={mH.t + 10} anchor="end" color={size > 0.075 || size < 0.03 ? C_REJ : 'var(--ink-2)'} size={11.5}>
          {`${name}: ${en ? 'rejects' : 'rechaza'} ${pctf(size, 1)}`}
        </SvgText>
      </Frame>
    );
  };

  /* panel derecho */
  const hB = narrow ? 250 : 300;
  const mB = { l: 40, r: 14, t: 14, b: 40 };
  const sxB = logScaleOf(0.25, 4, mB.l, wB - mB.r);
  const yMaxB = Math.max(0.12, Math.ceil(Math.max(...curve.ys, ...curve.yw) * 1.1 * 20) / 20);
  const syB = scaleOf(0, yMaxB, hB - mB.b, mB.t);
  const yTicksB = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5].filter((v) => v <= yMaxB + 1e-9).map((v) => ({ v, label: `${Math.round(v * 100)} %` }));
  const xTicksB = [0.25, 0.5, 1, 2, 4].map((v, i) => ({ v, label: ['1/4', '1/2', '1', '2', '4'][i] }));

  const reset = () => {
    setI1(1);
    setI2(5);
    setIr(7);
    setSeed(1);
  };

  const tone = sim.sizeS > 0.075 ? 'warn' : 'good';
  const message =
    sim.sizeS > 0.075
      ? (en ? `With $n_1 = ${n1}$, $n_2 = ${n2}$ and $\\sigma_1/\\sigma_2 = ${RATIO_LABEL[ir]}$, Student's $t$ rejects ${pctf(sim.sizeS, 1)} of the time when there is no effect, ${f2(sim.sizeS / 0.05, 1)} times nominal: its assumed standard error is ${f2(se, 2)} times smaller than the true one. Welch stays at ${pctf(sim.sizeW, 1)}.` : `Con $n_1 = ${n1}$, $n_2 = ${n2}$ y $\\sigma_1/\\sigma_2 = ${RATIO_LABEL[ir]}$, el $t$ de Student rechaza ${pctf(sim.sizeS, 1)} de las veces cuando no hay efecto, ${f2(sim.sizeS / 0.05, 1)} veces lo nominal: supone un error estándar ${f2(se, 2)} veces menor que el real. Welch se mantiene en ${pctf(sim.sizeW, 1)}.`)
      : sim.sizeS < 0.03
        ? (en ? `Student is conservative here (${pctf(sim.sizeS, 1)}): the larger group is more variable and the pooled standard error overestimates it. This loses power. Welch stays at ${pctf(sim.sizeW, 1)}.` : `Aquí Student es conservador (${pctf(sim.sizeS, 1)}): el grupo grande es el más variable y el error estándar común lo sobrestima. No es un favor, porque pierde potencia. Welch mantiene ${pctf(sim.sizeW, 1)}.`)
        : (en ? `With this allocation both tests reject close to 5%. With equal sizes or similar variances Student works; Welch's advantage is that it also works when these change.` : `En este reparto los dos tests rechazan cerca del 5 %. Con tamaños iguales o varianzas parecidas, Student no se equivoca; la ventaja de Welch es que tampoco lo hace cuando eso cambia.`);

  const active = PRESETS.findIndex((p) => p.n1 === i1 && p.n2 === i2 && p.ratio === ir);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Start with $n_1 = 10$ (variable) versus $n_2 = 40$: Student's first red bin rises sharply. Try equal sizes or make the larger group more variable, and see how the direction of the error changes." : "Parte de $n_1 = 10$ (variable) frente a $n_2 = 40$, el caso de la motivación: la primera casilla roja de Student se dispara. Prueba a igualar los tamaños, o a poner el grupo grande como el más variable, y observa cómo cambia el signo del error."}
      controls={
        <>
          <Slider label={en ? "Group 1 size, $n_1$" : "Tamaño del grupo 1, $n_1$"} value={i1} min={0} max={NS.length - 1} step={1} onChange={(v) => setI1(Math.round(v))} format={(v) => String(NS[Math.round(v)])} color={C_STU} />
          <Slider label={en ? "Group 2 size, $n_2$" : "Tamaño del grupo 2, $n_2$"} value={i2} min={0} max={NS.length - 1} step={1} onChange={(v) => setI2(Math.round(v))} format={(v) => String(NS[Math.round(v)])} color={C_WEL} />
          <Slider label={en ? "Standard deviation ratio $\\sigma_1/\\sigma_2$" : "Cociente de desviaciones $\\sigma_1/\\sigma_2$"} value={ir} min={0} max={RATIOS.length - 1} step={1} onChange={(v) => setIr(Math.round(v))} format={(v) => RATIO_LABEL[Math.round(v)]} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {PRESETS.map((p, k) => (
              <Button
                key={p.label}
                variant={active === k ? 'primary' : 'default'}
                onClick={() => {
                  setI1(p.n1);
                  setI2(p.n2);
                  setIr(p.ratio);
                }}
              >
                {en ? ['Equal sizes', 'Small and variable', 'Large and variable'][k] : p.label}
              </Button>
            ))}
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'More replicates' : 'Otras réplicas'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Actual Student size (nominal 5%)" : "Tamaño real de Student (nominal 5 %)"} value={`${pctf(sim.sizeS, 1)} ± ${f2(100 * mc, 1)}`} emphasis color={C_STU} />
          <Readout label={en ? "Actual Welch size" : "Tamaño real de Welch"} value={`${pctf(sim.sizeW, 1)} ± ${f2(100 * mc, 1)}`} emphasis color={C_WEL} />
          <Readout label={en ? "True standard error / Student's assumed error" : "Error estándar real / el que supone Student"} value={f2(se, 2)} />
          <Readout label={en ? "Degrees of freedom: Student | Welch (mean)" : "Grados de libertad: Student | Welch (media)"} value={`${n1 + n2 - 2} | ${f2(sim.dfW, 1)} (${en ? 'theoretical' : 'teórico'} ${f2(dfTh, 1)})`} />
          <Callout tone={tone}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `P values from ${R_MAIN} comparisons without an effect (line is the 5% each bin should have)` : `Valores p de ${R_MAIN} comparaciones sin efecto (la línea es el 5 % que cada casilla debería tener)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            {histPanel(sim.hS, C_STU, 'Student', sim.sizeS, 's', false)}
            {histPanel(sim.hW, C_WEL, 'Welch', sim.sizeW, 'w', true)}
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'Student (pooled variance)' : 'Student (varianza común)', color: C_STU, kind: 'area' },
                { label: 'Welch', color: C_WEL, kind: 'area' },
                { label: en ? 'rejection region $p < 0.05$' : 'región de rechazo $p < 0.05$', color: C_REJ, kind: 'area' },
                { label: en ? 'ideal uniform' : 'uniforme ideal', color: 'var(--ink)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Actual size versus $\\sigma_1/\\sigma_2$ with $n_1 = ${n1}$ and $n_2 = ${n2}$` : `Tamaño real frente a $\\sigma_1/\\sigma_2$ con $n_1 = ${n1}$ y $n_2 = ${n2}$`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={yTicksB} xLabel={en ? "σ₁ / σ₂ (log scale)" : "σ₁ / σ₂ (escala logarítmica)"} ariaLabel={en ? "Actual size of Student and Welch tests versus standard deviation ratio" : "Tamaño real de los tests de Student y de Welch frente al cociente de desviaciones típicas"}>
              <rect x={mB.l} y={syB(0.05 + mcCurve)} width={wB - mB.l - mB.r} height={Math.max(0, syB(0.05 - mcCurve) - syB(0.05 + mcCurve))} fill="var(--ink-2)" fillOpacity={0.12} />
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0.05)} y2={syB(0.05)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />
              <line x1={sxB(ratio)} x2={sxB(ratio)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
              <path d={linePath(curve.xs, curve.ys, sxB, syB)} fill="none" stroke={C_STU} strokeWidth={2.4} />
              <path d={linePath(curve.xs, curve.yw, sxB, syB)} fill="none" stroke={C_WEL} strokeWidth={2.4} />
              <circle cx={sxB(ratio)} cy={syB(sim.sizeS)} r={5.5} fill={C_STU} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(ratio)} cy={syB(sim.sizeW)} r={5.5} fill={C_WEL} stroke="var(--viz-surface)" strokeWidth={1.5} />
              <SvgText x={mB.l + 6} y={syB(0.05) - 6} color="var(--ink)" size={10.5}>
                nominal 5 %
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'Student', color: C_STU, kind: 'line' },
                { label: 'Welch', color: C_WEL, kind: 'line' },
                { label: 'nominal', color: 'var(--ink)', kind: 'dash' },
                { label: en ? `Monte Carlo error (${R_CURVE} replicates per point)` : `error de Monte Carlo (${R_CURVE} réplicas por punto)`, color: 'var(--ink-2)', kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
