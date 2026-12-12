import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Button, Player, useStepper, useThemeTokens } from '@/widgets/kit';
import {
  useWidth,
  pct,
  r2,
  sn,
  sample2D,
  grid2D,
  runAdaBoost,
  predictAt,
  parseColor,
  mix,
  panelTitle,
  SvgText,
  Frame,
  scaleOf,
  pathOf,
  type Kind2D,
  type Model,
} from './lib';

/*
  Interactivo 1 de m11-l16: AdaBoost ronda a ronda.
  Pregunta: ¿qué hace exactamente cada ronda y por qué el error de entrenamiento cae tan deprisa?
  Datos: modelo explícito de lib.ts. 80 puntos uniformes en [−1, 1]²; «círculo»: clase +1 dentro del círculo de
  área 2 (la mitad del cuadrado); «XOR»: clase +1 si x₁x₂ > 0. Sin ruido: el error de Bayes es 0.
  Se ejecuta AdaBoost discreto (100 rondas como máximo) con tocones de mínimo error ponderado o con árboles de
  profundidad 2 (Gini ponderado). El error de test es el error verdadero, medido sobre una rejilla de 64 × 64
  celdas con la etiqueta exacta del modelo. La cota es ∏ 2√(ε_t(1 − ε_t)) y la de la exponencial, exp(−2Σγ_t²).
  Cada ronda tiene dos pasos: (1) ajustar h_t con los pesos D_t; (2) reponderar a D_{t+1}.
*/

const N = 80;
const TMAX = 100;
const INIT = 40; // paso inicial: ronda 21, ajustar
const G = 64;
const CLS = (c: number) => (c > 0 ? 'var(--viz-2)' : 'var(--viz-1)');
const KINDS: { value: Kind2D; label: string }[] = [
  { value: 'circle', label: 'Círculo' },
  { value: 'xor', label: 'XOR' },
];
type Learner = 'stump' | 'tree2';
const LEARNERS: { value: Learner; label: string }[] = [
  { value: 'stump', label: 'Tocón' },
  { value: 'tree2', label: 'Árbol de profundidad 2' },
];

/** Segmentos de corte de un aprendiz en coordenadas [−1, 1]². */
function cuts(m: Model): [number, number, number, number][] {
  const seg = (j: number, u: number, lo: [number, number], hi: [number, number]): [number, number, number, number] | null => {
    if (!Number.isFinite(u)) return null;
    return j === 0 ? [u, lo[1], u, hi[1]] : [lo[0], u, hi[0], u];
  };
  if (m.kind === 'stump' || m.kind === 'reg') {
    const s = seg(m.j, m.u, [-1, -1], [1, 1]);
    return s ? [s] : [];
  }
  const out: [number, number, number, number][] = [];
  const root = seg(m.j, m.u, [-1, -1], [1, 1]);
  if (root) out.push(root);
  m.kids.forEach((k, side) => {
    if (k.j < 0) return;
    const u0 = Number.isFinite(m.u) ? m.u : 1;
    const lo: [number, number] = m.j === 0 ? [side ? u0 : -1, -1] : [-1, side ? u0 : -1];
    const hi: [number, number] = m.j === 0 ? [side ? 1 : u0, 1] : [1, side ? 1 : u0];
    const s = seg(k.j, k.u, lo, hi);
    if (s) out.push(s);
  });
  return out;
}

export default function AdaBoostRounds({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(680, 260);
  const tokens = useThemeTokens();
  const [kind, setKind] = useState<Kind2D>('circle');
  const [learner, setLearner] = useState<Learner>('stump');
  const [seed, setSeed] = useState(3);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const data = useMemo(() => sample2D(kind, N, seed), [kind, seed]);
  const gridTest = useMemo(() => grid2D(kind, G), [kind]);
  const run = useMemo(() => runAdaBoost(data, TMAX, learner, gridTest, { storeWeights: true }), [data, learner, gridTest]);
  const R = run.rounds.length;
  const stepper = useStepper(2 * R, { interval: 650 });
  // estado inicial instructivo: ronda 21, paso «ajustar» (ya hay voto, curvas y pesos desiguales)
  const restart = () => {
    stepper.setPlaying(false);
    stepper.setStep(INIT);
  };
  useEffect(() => {
    stepper.setStep(INIT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const s = Math.min(stepper.step, 2 * R - 1);
  const t = Math.floor(s / 2); // ronda en curso (desde 0)
  const phase = s % 2; // 0: ajustar h_t; 1: reponderar
  const done = t + phase; // aprendices ya en el voto
  const rd = run.rounds[t];
  const D = run.D![t + phase];
  // tocón sin corte (umbral fuera de los datos): ajusta el término constante del voto
  const constant = rd.model.kind === 'stump' && !Number.isFinite(rd.model.u) ? (rd.model.u < 0 ? rd.model.s : -rd.model.s) : 0;
  const hv = useMemo(() => Int8Array.from({ length: N }, (_, i) => (predictAt(rd.model, data.X, i) > 0 ? 1 : -1)), [rd, data]);

  const wide = w >= 640;
  const P = r2(wide ? Math.min(380, (w - 18) / 2) : Math.min(w, 380));
  const CW = r2(wide ? w - P - 18 : w);

  // fondo: voto normalizado f/Σα de los aprendices ya incorporados
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    cv.width = G;
    cv.height = G;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(G, G);
    const surf = parseColor(tokens.surface);
    const cNeg = parseColor(tokens.viz[0]);
    const cPos = parseColor(tokens.viz[1]);
    const f = new Float64Array(G * G);
    let A = 0;
    let inf = -1;
    for (let k = 0; k < done; k++) {
      const a = run.rounds[k].alpha;
      if (!Number.isFinite(a)) {
        inf = k;
        break;
      }
      A += a;
      for (let q = 0; q < G * G; q++) f[q] += a * predictAt(run.rounds[k].model, gridTest.X, q);
    }
    for (let q = 0; q < G * G; q++) {
      let v = A > 0 ? f[q] / A : 0;
      if (inf >= 0) v = predictAt(run.rounds[inf].model, gridTest.X, q);
      const col = done === 0 ? surf : mix(v > 0 ? cPos : cNeg, surf, 0.1 + 0.4 * Math.min(1, Math.abs(v)));
      img.data[4 * q] = col[0];
      img.data[4 * q + 1] = col[1];
      img.data[4 * q + 2] = col[2];
      img.data[4 * q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [run, done, gridTest, tokens]);

  const px = (v: number) => r2(((v + 1) / 2) * P);
  const py = (v: number) => r2(((1 - v) / 2) * P);
  const truePath = useMemo(() => {
    if (kind === 'circle') {
      const rr = Math.sqrt(2 / Math.PI);
      const pts: [number, number][] = [];
      for (let i = 0; i <= 96; i++) pts.push([px(rr * Math.cos((2 * Math.PI * i) / 96)), py(rr * Math.sin((2 * Math.PI * i) / 96))]);
      return pathOf(pts);
    }
    return `M${px(0)},${py(1)}L${px(0)},${py(-1)}M${px(-1)},${py(0)}L${px(1)},${py(0)}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, P]);

  // panel derecho: curvas frente a la ronda
  const H2 = wide ? P : 230;
  const mg = { l: 40, r: 12, t: 10, b: 34 };
  const sx = scaleOf(0, TMAX, mg.l, CW - mg.r);
  const sy = scaleOf(0, 1, H2 - mg.b, mg.t);
  const upto = run.rounds.slice(0, Math.max(1, done));
  const curve = (f: (k: number) => number) => pathOf(upto.map((_, k) => [sx(k + 1), sy(Math.min(1, f(k)))]));
  const xTicks = [0, 20, 40, 60, 80, 100].map((v) => ({ v, label: String(v) }));
  const yTicks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: `${Math.round(v * 100)} %` }));

  const shown = run.rounds[Math.max(0, done - 1)];
  const finiteA = Number.isFinite(rd.alpha);
  const gamma = 0.5 - rd.eps;
  const zeroAt = run.rounds.findIndex((r) => r.trainErr === 0) + 1;

  const reset = () => {
    setKind('circle');
    setLearner('stump');
    setSeed(3);
    restart();
  };

  let msg: string;
  if (!finiteA) {
    msg = (en ? `Round ${t + 1}: this tree classifies all ${N} points correctly, $\\varepsilon_t = 0$ and $\\alpha_t = \\infty$. Its vote overrides previous ones and AdaBoost stops: a learner that is too strong leaves nothing to correct.` : `Ronda ${t + 1}: este árbol clasifica bien los ${N} puntos, $\\varepsilon_t = 0$ y $\\alpha_t = \\infty$. Su voto anula a todos los anteriores y AdaBoost se detiene: un aprendiz demasiado fuerte no deja nada que corregir.`);
  } else if (phase === 0) {
    msg =
      t === 0
        ? (en ? `Round 1: all points weigh $1/${N}$. The learner fits with those weights and misses the ringed points, totaling $\\varepsilon_1 = ${rd.eps.toFixed(3)}$. Advance one step to reweight.` : `Ronda 1: todos los puntos pesan $1/${N}$. El aprendiz se ajusta con esos pesos y falla en los puntos rodeados, que suman $\\varepsilon_1 = ${rd.eps.toFixed(3)}$. Avanza un paso para reponderar.`)
        : (en ? `Round ${t + 1}: with current weights, the best learner misses the ringed points, totaling $\\varepsilon_{${t + 1}} = ${rd.eps.toFixed(3)}$; its vote will be $\\alpha_{${t + 1}} = ${rd.alpha.toFixed(3)}$.` : `Ronda ${t + 1}: con los pesos actuales, el mejor aprendiz falla en los puntos rodeados, que suman $\\varepsilon_{${t + 1}} = ${rd.eps.toFixed(3)}$; su voto será $\\alpha_{${t + 1}} = ${rd.alpha.toFixed(3)}$.`);
  } else {
    msg = (en ? `Reweight: errors are multiplied by $e^{\\alpha} = ${Math.exp(rd.alpha).toFixed(2)}$ and correct points by $e^{-\\alpha} = ${Math.exp(-rd.alpha).toFixed(2)}$; after normalization $h_{${t + 1}}$ errors weigh exactly ${pct(rd.missFrac ?? 0.5, 1)}. The next learner cannot repeat this one.` : `Reponderar: los fallos se multiplican por $e^{\\alpha} = ${Math.exp(rd.alpha).toFixed(2)}$ y los aciertos por $e^{-\\alpha} = ${Math.exp(-rd.alpha).toFixed(2)}$; tras normalizar, los fallos de $h_{${t + 1}}$ pesan exactamente ${pct(rd.missFrac ?? 0.5, 1)}. El siguiente aprendiz no puede repetir este.`);
  }
  if (kind === 'xor' && learner === 'stump' && t >= 15)
    msg = (en ? `With stumps XOR has no useful weak learner: $\\gamma_t = ${gamma.toFixed(3)}$ and the bound barely falls. Training error falls by memorizing ${N} points, but true error remains ${pct(shown.testErr, 0)}: a sum of functions of $x_1$ and $x_2$ cannot represent $\\operatorname{sign}(x_1x_2)$.` : `Con tocones, el XOR no tiene aprendiz débil útil: $\\gamma_t = ${gamma.toFixed(3)}$ y la cota apenas baja. El error de entrenamiento cae memorizando los ${N} puntos, pero el verdadero se queda en ${pct(shown.testErr, 0)}: una suma de funciones de $x_1$ y de $x_2$ no puede representar $\\operatorname{sign}(x_1x_2)$.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Play or step through: each round has two steps (fit and reweight). Each point’s area is its weight. Change the problem and base learner." : "Reproduce o avanza paso a paso: cada ronda tiene dos pasos (ajustar y reponderar). El área de cada punto es su peso. Cambia el problema y el aprendiz base."}
      controls={
        <>
          <Segmented label={en ? "Problem" : "Problema"} value={kind} onChange={(v) => { setKind(v); restart(); }} options={en ? KINDS.map(x => ({ ...x, label: x.value === 'circle' ? 'Circle' : x.label })) : KINDS} />
          <Segmented label={en ? "Base learner" : "Aprendiz base"} value={learner} onChange={(v) => { setLearner(v); restart(); }} options={en ? LEARNERS.map(x => ({ ...x, label: x.value === 'stump' ? 'Stump' : 'Depth-2 tree' })) : LEARNERS} />
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <Player stepper={stepper} label={(k) => `${en ? 'round' : 'ronda'} ${Math.floor(Math.min(k, 2 * R - 1) / 2) + 1}, ${k % 2 ? (en ? 'reweight' : 'reponderar') : (en ? 'fit' : 'ajustar')}`} />
          </div>
          <Button onClick={() => { setSeed((v) => v + 1); restart(); }}>{en ? 'Other data' : 'Otros datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Round $t$" : "Ronda $t$"} value={`${t + 1} ${en ? 'of' : 'de'} ${R}`} />
          <Readout label={en ? "Weighted error $\\varepsilon_t$" : "Error ponderado $\\varepsilon_t$"} value={rd.eps.toFixed(3)} color="var(--viz-3)" />
          <Readout label={en ? "Edge $\\gamma_t = 1/2 - \\varepsilon_t$" : "Ventaja $\\gamma_t = 1/2 - \\varepsilon_t$"} value={gamma.toFixed(3)} />
          <Readout label={en ? "Vote $\\alpha_t$" : "Voto $\\alpha_t$"} value={sn(rd.alpha, 3)} emphasis />
          <Readout label={en ? "Training error of the vote" : "Error de entrenamiento del voto"} value={done ? pct(shown.trainErr, 1) : '−'} color="var(--viz-7)" />
          <Readout label={en ? "Bound $\\prod_t 2\\sqrt{\\varepsilon_t(1-\\varepsilon_t)}$" : "Cota $\\prod_t 2\\sqrt{\\varepsilon_t(1-\\varepsilon_t)}$"} value={done ? shown.bound.toFixed(3) : '1'} color="var(--ink-2)" />
          <Readout label={en ? "True error of the vote" : "Error verdadero del voto"} value={done ? pct(shown.testErr, 1) : '−'} color="var(--viz-8)" />
          <Callout tone={!finiteA ? 'warn' : phase ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: wide ? `${P}px minmax(0, 1fr)` : 'minmax(0, 1fr)', gap: 18 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={phase ? (en ? `Weights $D_{${t + 2}}$ after reweighting; background: vote of ${done} learners` : `Pesos $D_{${t + 2}}$ tras reponderar; fondo: voto de ${done} aprendices`) : (en ? `Weights $D_{${t + 1}}$ and $h_{${t + 1}}$ split; background: vote of ${done} learners` : `Pesos $D_{${t + 1}}$ y corte de $h_{${t + 1}}$; fondo: voto de ${done} aprendices`)} />
          </div>
          <div style={{ position: 'relative', width: P, height: P, maxWidth: '100%' }}>
            <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: P, height: P, imageRendering: 'pixelated', borderRadius: 6 }} />
            <svg viewBox={`0 0 ${P} ${P}`} width={P} height={P} style={{ position: 'absolute', inset: 0 }} role="img" aria-label={en ? "Points sized by weight, current learner split and cumulative vote" : "Puntos con área proporcional a su peso, corte del aprendiz actual y voto acumulado"}>
              <path d={truePath} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 4" opacity={0.7} />
              {Array.from(data.y).map((c, i) => {
                const rr = Math.min(16, Math.max(1.6, 4.2 * Math.sqrt(N * D[i])));
                const miss = hv[i] !== c;
                return (
                  <circle
                    key={i}
                    cx={px(data.X[0][i])}
                    cy={py(data.X[1][i])}
                    r={r2(rr)}
                    fill={CLS(c)}
                    fillOpacity={0.8}
                    stroke={miss ? 'var(--viz-5)' : 'var(--viz-surface)'}
                    strokeWidth={miss ? 2 : 0.8}
                  />
                );
              })}
              {cuts(rd.model).map(([a, b, c, d], k) => (
                <line key={k} x1={px(a)} y1={py(b)} x2={px(c)} y2={py(d)} stroke="var(--viz-5)" strokeWidth={k === 0 ? 2.6 : 2} strokeDasharray={phase ? '7 4' : undefined} />
              ))}
              <SvgText x={6} y={14} size={10.5}>
                {`ronda ${t + 1} · ${phase ? 'reponderar' : 'ajustar'}`}
              </SvgText>
              {constant !== 0 && (
                <SvgText x={6} y={30} size={10.5} color="var(--viz-5)">
                  {`h${t + 1} sin corte: predice ${constant > 0 ? '+1' : '−1'} en todo el cuadrado`}
                </SvgText>
              )}
            </svg>
          </div>
          <Legend
            items={[
              { label: en ? "class +1" : "clase +1", color: 'var(--viz-2)', kind: 'dot' },
              { label: en ? "class −1" : "clase −1", color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? "$h_t$ split (ringed: its errors)" : "corte de $h_t$ (rodeados: sus fallos)", color: 'var(--viz-5)', kind: 'line' },
              { label: en ? "true boundary" : "frontera verdadera", color: 'var(--ink)', kind: 'dash' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Errors, bounds and $\\varepsilon_t$ versus round" : "Errores, cotas y $\\varepsilon_t$ frente a la ronda"} />
          </div>
          <Frame width={CW} height={H2} m={mg} sx={sx} sy={sy} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "round t" : "ronda t"} ariaLabel={en ? "Training error, true error, bound and weighted error versus round" : "Error de entrenamiento, error verdadero, cota y error ponderado frente a la ronda"}>
            <line x1={sx(0)} x2={sx(TMAX)} y1={sy(0.5)} y2={sy(0.5)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
            {done > 0 && (
              <>
                <path d={curve((k) => run.rounds[k].eps)} fill="none" stroke="var(--viz-3)" strokeWidth={1.3} strokeDasharray="8 3 2 3" opacity={0.85} />
                <path d={curve((k) => run.rounds[k].expBound)} fill="none" stroke="var(--ink-3)" strokeWidth={1.4} strokeDasharray="2 3" />
                <path d={curve((k) => run.rounds[k].bound)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="6 4" />
                <path d={curve((k) => run.rounds[k].testErr)} fill="none" stroke="var(--viz-8)" strokeWidth={2.2} strokeDasharray="10 3" />
                <path d={curve((k) => run.rounds[k].trainErr)} fill="none" stroke="var(--viz-7)" strokeWidth={2.2} />
                <circle cx={sx(done)} cy={sy(shown.trainErr)} r={3.8} fill="var(--viz-surface)" stroke="var(--viz-7)" strokeWidth={2} />
              </>
            )}
            {zeroAt > 0 && zeroAt <= done && (
              <SvgText x={sx(zeroAt) + 4} y={sy(0.62)} size={10}>
                {`error de entrenamiento 0 en t = ${zeroAt}`}
              </SvgText>
            )}
            <SvgText x={CW - mg.r - 4} y={sy(0.5) - 4} anchor="end" size={10} color="var(--ink-3)">
              azar
            </SvgText>
          </Frame>
          <Legend
            items={[
              { label: en ? "training error" : "error de entrenamiento", color: 'var(--viz-7)', kind: 'line' },
              { label: en ? "true error (long dashes)" : "error verdadero (guiones largos)", color: 'var(--viz-8)', kind: 'dash' },
              { label: en ? '$\\prod 2\\sqrt{\\varepsilon(1-\\varepsilon)}$ (dashes)' : '$\\prod 2\\sqrt{\\varepsilon(1-\\varepsilon)}$ (guiones)', color: 'var(--ink-2)', kind: 'dash' },
              { label: en ? '$e^{-2\\sum\\gamma^2}$ (dots)' : '$e^{-2\\sum\\gamma^2}$ (puntos)', color: 'var(--ink-3)', kind: 'dash' },
              { label: en ? '$\\varepsilon_t$ (dash-dot)' : '$\\varepsilon_t$ (trazo-punto)', color: 'var(--viz-3)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
