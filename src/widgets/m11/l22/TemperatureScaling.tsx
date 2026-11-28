import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, pct, Frame, SvgText, scaleOf, logScaleOf, linearTicks, pathOf, panelTitle } from './lib';
import data from './temperature.json';

/*
  Interactivo 3 de m11-l22: escalado de temperatura.
  Pregunta: ¿qué hace un único parámetro T con las probabilidades de una red sobreconfiada, y por qué no cambia la exactitud?
  Datos: los logits de la red de la celda «Escalado de temperatura para una red multiclase» (MLP de 64 + 64 unidades
  sin regularización, 4 clases): 1000 ejemplos de calibración y 3000 de test, exportados con tres decimales al ejecutar
  esa celda. El interactivo solo divide esos logits por T y recalcula softmax, NLL, ECE (15 bins) y el diagrama.
*/

const K = data.K;
const Zc = Float64Array.from(data.cal.z, (v) => v / 1000);
const Yc = Int32Array.from(data.cal.y);
const Zt = Float64Array.from(data.test.z, (v) => v / 1000);
const Yt = Int32Array.from(data.test.y);
const NC = Yc.length;
const NT = Yt.length;
const EXAMPLES = [
  { i: 0, name: 'Acierto seguro' },
  { i: 23, name: 'Error seguro' },
  { i: 6, name: 'Caso dudoso' },
];

function probs(Z: Float64Array, i: number, T: number): number[] {
  let m = -Infinity;
  for (let k = 0; k < K; k++) m = Math.max(m, Z[i * K + k] / T);
  const e = Array.from({ length: K }, (_, k) => Math.exp(Z[i * K + k] / T - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

function nll(Z: Float64Array, Y: Int32Array, T: number): number {
  let tot = 0;
  for (let i = 0; i < Y.length; i++) {
    let m = -Infinity;
    for (let k = 0; k < K; k++) m = Math.max(m, Z[i * K + k] / T);
    let s = 0;
    for (let k = 0; k < K; k++) s += Math.exp(Z[i * K + k] / T - m);
    tot += m + Math.log(s) - Z[i * K + Y[i]] / T;
  }
  return tot / Y.length;
}

/** T* por Newton en β = 1/T (la NLL es convexa en β), como temperature_fit en la lección. */
function fitT(): number {
  let beta = 1;
  for (let it = 0; it < 100; it++) {
    let g = 0;
    let hs = 0;
    for (let i = 0; i < NC; i++) {
      const p = probs(Zc, i, 1 / beta);
      let ez = 0;
      let ez2 = 0;
      for (let k = 0; k < K; k++) {
        ez += p[k] * Zc[i * K + k];
        ez2 += p[k] * Zc[i * K + k] ** 2;
      }
      g += ez - Zc[i * K + Yc[i]];
      hs += ez2 - ez * ez;
    }
    let step = g / hs;
    while (beta - step <= 0) step /= 2;
    beta -= step;
    if (Math.abs(step) < 1e-12) break;
  }
  return 1 / beta;
}
const TSTAR = fitT();

/** Confianza y acierto de la clase predicha en test (el argmax no depende de T). */
const PRED = Int32Array.from({ length: NT }, (_, i) => {
  let b = 0;
  for (let k = 1; k < K; k++) if (Zt[i * K + k] > Zt[i * K + b]) b = k;
  return b;
});
const ACC = PRED.reduce((s, p, i) => s + (p === Yt[i] ? 1 : 0), 0) / NT;

function topStats(T: number) {
  const M = 15;
  const sc = new Array(M).fill(0);
  const sa = new Array(M).fill(0);
  const nb = new Array(M).fill(0);
  const B = 10;
  const rc = new Array(B).fill(0);
  const ra = new Array(B).fill(0);
  const rn = new Array(B).fill(0);
  let meanConf = 0;
  for (let i = 0; i < NT; i++) {
    const c = probs(Zt, i, T)[PRED[i]];
    const a = PRED[i] === Yt[i] ? 1 : 0;
    meanConf += c / NT;
    const b = Math.min(M - 1, Math.floor(c * M));
    sc[b] += c;
    sa[b] += a;
    nb[b] += 1;
    const r = Math.min(B - 1, Math.floor(c * B));
    rc[r] += c;
    ra[r] += a;
    rn[r] += 1;
  }
  let ece = 0;
  for (let b = 0; b < M; b++) if (nb[b]) ece += (nb[b] / NT) * Math.abs(sa[b] / nb[b] - sc[b] / nb[b]);
  const rel = rn.map((nn, r) => ({ lo: r / B, hi: (r + 1) / B, n: nn, acc: nn ? ra[r] / nn : 0, conf: nn ? rc[r] / nn : 0 }));
  return { ece, meanConf, rel };
}

const L2MIN = -2;
const L2MAX = 3;
const TGRID = Array.from({ length: 101 }, (_, j) => 2 ** (L2MIN + ((L2MAX - L2MIN) * j) / 100));
const NLL_CAL = TGRID.map((T) => nll(Zc, Yc, T));
const NLL_TEST = TGRID.map((T) => nll(Zt, Yt, T));

const C_CAL = 'var(--viz-2)'; // naranja: en oscuro, --viz-5 se confundía con el rojo del hueco
const C_TEST = 'var(--viz-7)';
const C_BAR = 'var(--viz-1)';
const C_TRUE = 'var(--viz-3)';
const C_GAP = 'var(--viz-8)';

export default function TemperatureScaling({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [l2, setL2] = useState(0);
  const T = 2 ** l2;
  const st = useMemo(() => topStats(T), [T]);
  const nllC = useMemo(() => nll(Zc, Yc, T), [T]);
  const nllT = useMemo(() => nll(Zt, Yt, T), [T]);

  const W = Math.max(260, w);

  // 1. ejemplos
  const cols = 3;
  const exW = (W - (cols - 1) * 12) / cols;
  const exH = 128;
  const exM = { l: 8, r: 8, t: 34, b: 22 };

  // 2. diagrama de fiabilidad
  const H2 = narrow ? 230 : 250;
  const mg2 = { l: 36, r: 10, t: 10, b: 34 };
  const rx = scaleOf(0, 1, mg2.l, W - mg2.r);
  const ry = scaleOf(0, 1, H2 - mg2.b, mg2.t);
  const maxN = Math.max(...st.rel.map((r) => r.n));

  // 3. NLL frente a T
  const H3 = narrow ? 180 : 190;
  const mg3 = { l: 40, r: 10, t: 10, b: 34 };
  const tx = logScaleOf(2 ** L2MIN, 2 ** L2MAX, mg3.l, W - mg3.r);
  const yMax = Math.min(2.2, Math.max(...NLL_CAL, ...NLL_TEST));
  const yMin = Math.min(...NLL_CAL, ...NLL_TEST) * 0.92;
  const ty = scaleOf(yMin, yMax, H3 - mg3.b, mg3.t);
  const clampY = (v: number) => Math.min(yMax * 1.5, v); // el marco recorta lo que sale por arriba
  const tTicks = [0.25, 0.5, 1, 2, 4, 8].map((v) => ({ v, label: String(v) }));

  const status = english ? (Math.abs(Math.log(T / TSTAR)) < 0.03 ? { tone: 'good' as const, text: `$T = T^* = ${num(TSTAR, 2)}$: calibration NLL is minimal. Mean confidence (${pct(st.meanConf, 1)}) almost matches accuracy (${pct(ACC, 1)}).` } : T < TSTAR ? { tone: 'warn' as const, text: `At $T = ${num(T, 2)} < T^*$ the network remains overconfident: mean confidence ${pct(st.meanConf, 1)} versus accuracy ${pct(ACC, 1)}. The bars lie below the diagonal.` } : { tone: 'warn' as const, text: `At $T = ${num(T, 2)} > T^*$ you have gone too far: mean confidence ${pct(st.meanConf, 1)} is below accuracy (${pct(ACC, 1)}). Bars rise above the diagonal.` }) :
    Math.abs(Math.log(T / TSTAR)) < 0.03
      ? { tone: 'good' as const, text: `$T = T^* = ${num(TSTAR, 2)}$: la NLL de calibración es mínima. La confianza media (${pct(st.meanConf, 1)}) casi coincide con la exactitud (${pct(ACC, 1)}).` }
      : T < TSTAR
        ? { tone: 'warn' as const, text: `Con $T = ${num(T, 2)} < T^*$ la red sigue sobreconfiada: confianza media ${pct(st.meanConf, 1)} frente a una exactitud del ${pct(ACC, 1)}. Las barras quedan por debajo de la diagonal.` }
        : { tone: 'warn' as const, text: `Con $T = ${num(T, 2)} > T^*$ te has pasado: confianza media ${pct(st.meanConf, 1)} por debajo de la exactitud (${pct(ACC, 1)}). Las barras suben por encima de la diagonal.` };

  return (
    <Widget
      onReset={() => setL2(0)}
      hint={english ? "Move $T$ and watch all three views. Select $T = T^*$ to reach the minimum calibration NLL: accuracy never changes." : "Mueve $T$ y mira las tres vistas a la vez. Pulsa «$T = T^*$» para ir al mínimo de la NLL de calibración: la exactitud no se mueve en ningún momento."}
      controls={
        <>
          <Slider label={english ? "Temperature $T$ (log scale)" : "Temperatura $T$ (escala logarítmica)"} value={l2} min={L2MIN} max={L2MAX} step={0.01} onChange={setL2} format={(v) => num(2 ** v, 2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setL2(0)}>T = 1</Button>
            <Button variant="primary" onClick={() => setL2(Math.log2(TSTAR))}>
              T = T*
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$T$" value={num(T, 3)} emphasis />
          <Readout label={english ? "Calibration NLL (1000)" : "NLL de calibración (1000)"} value={num(nllC, 4)} color={C_CAL} />
          <Readout label={english ? "Test NLL (3000)" : "NLL de test (3000)"} value={num(nllT, 4)} color={C_TEST} />
          <Readout label={english ? "Test ECE (15 bins)" : "ECE de test (15 bins)"} value={num(st.ece, 4)} />
          <Readout label={english ? "Mean test confidence" : "Confianza media en test"} value={pct(st.meanConf, 1)} />
          <Readout label={english ? "Test accuracy" : "Exactitud en test"} value={pct(ACC, 1)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={english ? `Softmax of three test examples with $T = ${num(T, 2)}$ (outline: $T = 1$)` : `Softmax de tres ejemplos de test con $T = ${num(T, 2)}$ (contorno: $T = 1$)`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '0 12px' }}>
          {EXAMPLES.map((ex) => {
            const p = probs(Zt, ex.i, T);
            const p1 = probs(Zt, ex.i, 1);
            const bx = scaleOf(-0.5, K - 0.5, exM.l, exW - exM.r);
            const by = scaleOf(0, 1, exH - exM.b, exM.t);
            const bw = ((exW - exM.l - exM.r) / K) * 0.6;
            return (
              <svg key={ex.i} viewBox={`0 0 ${exW} ${exH}`} width={exW} height={exH} role="img" aria-label={english ? `Example probabilities: ${ex.i === 0 ? "Confident correct" : ex.i === 23 ? "Confident error" : "Uncertain case"}` : `Probabilidades del ejemplo: ${english ? (ex.i === 0 ? 'Confident correct' : ex.i === 23 ? 'Confident error' : 'Uncertain case') : ex.name}`} style={{ display: 'block', maxWidth: '100%' }}>
                <SvgText x={exW / 2} y={13} anchor="middle" size={11}>
                  {ex.name}
                </SvgText>
                <line x1={exM.l} x2={exW - exM.r} y1={by(0)} y2={by(0)} stroke="var(--viz-axis)" strokeWidth={1} />
                {p.map((v, k) => {
                  const isTrue = k === Yt[ex.i];
                  const x = bx(k) - bw / 2;
                  return (
                    <g key={k}>
                      <rect x={x} y={by(v)} width={bw} height={Math.max(0, by(0) - by(v))} fill={isTrue ? C_TRUE : C_BAR} opacity={0.85} />
                      <rect x={x} y={by(p1[k])} width={bw} height={Math.max(0, by(0) - by(p1[k]))} fill="none" stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 2" />
                      <SvgText x={bx(k)} y={exH - 6} anchor="middle" size={10} weight={isTrue ? 700 : 400} color={isTrue ? C_TRUE : 'var(--ink-2)'}>
                        {`c${k + 1}`}
                      </SvgText>
                      {v > 0.08 && (
                        <SvgText x={bx(k)} y={by(v) - 3} anchor="middle" size={9.5} weight={500}>
                          {num(v, 2)}
                        </SvgText>
                      )}
                    </g>
                  );
                })}
              </svg>
            );
          })}
        </div>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={english ? "Reliability diagram for predicted test class (10 bins; opacity: number of examples)" : "Diagrama de fiabilidad de la clase predicha en test (10 bins; opacidad: nº de ejemplos)"} />
        </div>
        <Frame width={W} height={H2} m={mg2} sx={rx} sy={ry} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(0, 1, 5)} xLabel={english ? "predicted-class confidence" : "confianza de la clase predicha"} ariaLabel={english ? "Reliability diagram for predicted class" : "Diagrama de fiabilidad de la clase predicha"}>
          {st.rel.map((r, k) =>
            r.n ? (
              <g key={k}>
                <rect x={rx(r.lo) + 1} y={ry(r.acc)} width={rx(r.hi) - rx(r.lo) - 2} height={ry(0) - ry(r.acc)} fill={C_BAR} opacity={0.25 + 0.6 * Math.sqrt(r.n / maxN)} />
                <line x1={rx(r.conf)} x2={rx(r.conf)} y1={ry(r.acc)} y2={ry(r.conf)} stroke={C_GAP} strokeWidth={2.4} />
                <circle cx={rx(r.conf)} cy={ry(r.conf)} r={2.6} fill={C_GAP} />
              </g>
            ) : null,
          )}
          <line x1={rx(0)} y1={ry(0)} x2={rx(1)} y2={ry(1)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
          <SvgText x={rx(0.03)} y={ry(0.93)} size={10.5} weight={500} color="var(--ink-3)">
            {english ? 'bar height: bin accuracy' : 'altura de la barra: exactitud del bin'}
          </SvgText>
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={english ? "Mean NLL versus $T$: minimum calibration NLL is at $T^*$" : "NLL media frente a $T$: el mínimo de calibración es $T^*$"} />
        </div>
        <Frame width={W} height={H3} m={mg3} sx={tx} sy={ty} xTicks={tTicks} yTicks={linearTicks(yMin, yMax, 4)} xLabel={english ? "temperature T (log scale)" : "temperatura T (escala logarítmica)"} ariaLabel={english ? "Calibration and test NLL versus temperature" : "NLL de calibración y de test frente a la temperatura"}>
          <path d={pathOf(TGRID.map((t, j) => [tx(t), ty(clampY(NLL_TEST[j]))]))} fill="none" stroke={C_TEST} strokeWidth={1.8} strokeDasharray="5 3" />
          <path d={pathOf(TGRID.map((t, j) => [tx(t), ty(clampY(NLL_CAL[j]))]))} fill="none" stroke={C_CAL} strokeWidth={2.4} />
          <line x1={tx(TSTAR)} x2={tx(TSTAR)} y1={mg3.t} y2={H3 - mg3.b} stroke={C_CAL} strokeWidth={1} strokeDasharray="2 3" />
          <circle cx={tx(TSTAR)} cy={ty(nll(Zc, Yc, TSTAR))} r={4.5} fill="none" stroke={C_CAL} strokeWidth={2} />
          <line x1={tx(T)} x2={tx(T)} y1={mg3.t} y2={H3 - mg3.b} stroke="var(--ink)" strokeWidth={1.3} />
          <circle cx={tx(T)} cy={ty(clampY(nllC))} r={4} fill={C_CAL} />
          <SvgText x={Math.min(tx(TSTAR) + 5, W - 60)} y={mg3.t + 12} size={10.5} color={C_CAL}>
            {`T* = ${num(TSTAR, 3)}`}
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: english ? 'probability (true class in teal)' : 'probabilidad (clase verdadera en aguamarina)', color: C_TRUE, kind: 'area' },
          { label: english ? 'accuracy per bin' : 'exactitud por bin', color: C_BAR, kind: 'area' },
          { label: english ? 'gap to mean bin confidence' : 'hueco hasta la confianza media del bin', color: C_GAP, kind: 'line' },
          { label: english ? 'calibration NLL' : 'NLL de calibración', color: C_CAL, kind: 'line' },
          { label: english ? 'test NLL' : 'NLL de test', color: C_TEST, kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
