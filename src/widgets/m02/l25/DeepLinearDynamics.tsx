import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { simulateDLN, saxeCurve, DLN_S, DLN_D, num, px, svgText, useElementWidth, useNarrow } from './lib';

/*
  Interactivo 3 de m02-l25: aprendizaje en escalones.
  Pregunta: ¿en qué orden aprende una red lineal profunda los modos de la relación entrada-salida, y por qué?
  Se entrena por descenso por gradiente una red lineal de profundidad 1, 2 o 3 (anchura 8) hacia el objetivo
  S = diag(4, 3, 2, 1, 0, ...). Las curvas son la fuerza u_α(t) de cada modo; las discontinuas, la solución exacta
  de Saxe et al. para una red alineada y equilibrada con la misma escala inicial. Con inicialización pequeña los
  modos se aprenden uno a uno en orden de valor singular (escalones en la pérdida); con inicialización grande, o con
  una sola capa, todos a la vez. A la derecha, el producto W_L···W_1 en el instante actual.
*/

const MODE_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const DEPTHS = [
  { value: '1', label: '1 capa' },
  { value: '2', label: '2 capas' },
  { value: '3', label: '3 capas' },
];
const DEF = { depth: '2', lg: -2, norm: false };

export default function DeepLinearDynamics({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [depthS, setDepthS] = useState(DEF.depth);
  const [lg, setLg] = useState(DEF.lg);
  const [norm, setNorm] = useState(DEF.norm);
  const narrow = useNarrow();
  const [ref, width] = useElementWidth<HTMLDivElement>(560);
  const depth = Number(depthS);
  const minLg = depth === 3 ? Math.log10(0.05) : -2.3;
  const g = 10 ** Math.max(lg, minLg);

  const trace = useMemo(() => simulateDLN(depth, g), [depth, g]);
  const F = trace.t.length;
  const stepper = useStepper(F, { interval: 45, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(F - 1);
  }, [depth, g, F, setStep, setPlaying]);
  const f = Math.min(stepper.step, F - 1);

  // predicción de la red alineada y equilibrada con la misma escala por capa: u(0) = g^N
  const theory = useMemo(() => (depth === 1 ? null : DLN_S.map((s) => saxeCurve(s, depth, g ** depth, trace.t))), [depth, g, trace]);

  const W = Math.max(260, width);
  const H = narrow ? 230 : 270;
  const L = 40;
  const Rm = 12;
  const T = 12;
  const B = 30;
  const yTop = norm ? 1.15 : 4.4;
  const xOf = (t: number) => L + (t / trace.T) * (W - L - Rm);
  const yOf = (v: number) => T + ((yTop - Math.max(-0.3, Math.min(yTop, v))) / (yTop + 0.3)) * (H - T - B);
  const val = (a: number, v: number) => (norm ? v / DLN_S[a] : v);

  // pérdida (panel pequeño)
  const HL = 100;
  const lMax = trace.loss[0] * 1.05;
  const yL = (v: number) => 20 + (1 - v / lMax) * (HL - 30);

  const learned = DLN_S.map((s, a) => trace.modes[a][f] > 0.9 * s);
  const order = DLN_S.map((s, a) => {
    const idx = trace.modes[a].findIndex((u) => u > 0.5 * s);
    return idx < 0 ? null : trace.t[idx];
  });
  const P = trace.P[f];
  const offDiag = (() => {
    let s = 0;
    for (let i = 0; i < DLN_D; i++) for (let j = 0; j < DLN_D; j++) if (i !== j || i >= DLN_S.length) s += P[i][j] ** 2;
    return Math.sqrt(s);
  })();

  const ticksT = (() => {
    const step = trace.T > 40 ? 10 : trace.T > 16 ? 5 : trace.T > 7 ? 2 : 1;
    const out = [];
    for (let t = 0; t <= trace.T + 1e-9; t += step) out.push(t);
    return out;
  })();

  const halfTimes = order.map((t) => (t === null ? (en ? 'not yet' : 'aún no') : num(t, 2)));
  const status =
    depth === 1
      ? { tone: 'info' as const, text: (en ? 'With one layer the problem is convex and each mode follows $u = s(1 - e^{-t}) + u_0e^{-t}$: with “normalize by $s_\\alpha$” the four curves nearly coincide.' : 'Con una capa el problema es convexo y cada modo sigue $u = s(1 - e^{-t}) + u_0e^{-t}$: con «normalizar por $s_\\alpha$» las cuatro curvas casi coinciden.') }
      : g >= 0.5
        ? { tone: 'info' as const, text: (en ? 'Large initialization: the product is already on the order of the target, there are no plateaus and modes advance together.' : 'Inicialización grande: el producto ya es del orden del objetivo, no hay mesetas y los modos avanzan a la vez.') }
        : { tone: 'good' as const, text: (en ? 'Small initialization: plateaus and steps. Each mode waits on the order of $\\frac{1}{s}\\log\\frac{s}{u_0}$ (two layers) and is then learned abruptly, in order of $s_\\alpha$.' : 'Inicialización pequeña: mesetas y escalones. Cada modo espera un tiempo del orden de $\\frac{1}{s}\\log\\frac{s}{u_0}$ (dos capas) y luego se aprende de golpe, en orden de $s_\\alpha$.') };

  const reset = () => {
    setDepthS(DEF.depth);
    setLg(DEF.lg);
    setNorm(DEF.norm);
  };

  // matriz producto: casillas con color divergente
  const cell = narrow ? 17 : 19;
  const pm = 4.2;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Play training and adjust initial scale. At small scale each mode waits its turn; at large scale or with one layer it does not." : "Reproduce el entrenamiento y mueve la escala inicial. Con escala pequeña, cada modo espera su turno; con escala grande, o con una capa, no."}
      controls={
        <>
          <Segmented label={en ? "Depth" : "Profundidad"} value={depthS} options={en ? DEPTHS.map(({ value }) => ({ value, label: `${value} ${value === '1' ? 'layer' : 'layers'}` })) : DEPTHS} onChange={setDepthS} />
          <Slider label={en ? "Initial scale $g$ (standard deviation $g/\\sqrt{8}$)" : "Escala inicial $g$ (desviación $g/\\sqrt{8}$)"} value={Math.max(lg, minLg)} min={minLg} max={Math.log10(depth === 3 ? 1.2 : 1.5)} step={0.02} onChange={setLg} format={(v) => num(10 ** v, 3)} />
          <Toggle label={en ? "Normalize by $s_\\alpha$" : "Normalizar por $s_\\alpha$"} checked={norm} onChange={setNorm} />
          <Player stepper={stepper} label={(s) => `t = ${num(trace.t[Math.min(s, F - 1)], 1)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Time $t = \\eta \\cdot \\text{steps}$" : "Tiempo $t = \\eta \\cdot \\text{pasos}$"} value={num(trace.t[f], 2)} />
          <Readout label={en ? "Loss $\\tfrac12\\|\\mat{S} - \\mat{W}_L\\cdots\\mat{W}_1\\|_F^2$" : "Pérdida $\\tfrac12\\|\\mat{S} - \\mat{W}_L\\cdots\\mat{W}_1\\|_F^2$"} value={num(trace.loss[f], 3)} emphasis />
          <Readout label={en ? "Modes learned (over 90%)" : "Modos aprendidos (más del 90 %)"} value={`${learned.filter(Boolean).length} ${en ? "of" : "de"} 4`} />
          <Readout label={en ? "$t_{1/2}$ per mode" : "$t_{1/2}$ por modo"} value={halfTimes.join(', ')} />
          <Readout label={en ? "Norm outside target modes" : "Norma fuera de los modos objetivo"} value={num(offDiag, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) auto', gap: '0.75rem', alignItems: 'start' }}>
        <div ref={ref} style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={norm ? (en ? 'Progress of each mode, $u_\\alpha(t)/s_\\alpha$' : 'Progreso de cada modo, $u_\\alpha(t)/s_\\alpha$') : (en ? 'Strength of each mode, $u_\\alpha(t) = \\vb{u}_\\alpha\\T\\mat{W}_L\\cdots\\mat{W}_1\\vb{v}_\\alpha$' : 'Fuerza de cada modo, $u_\\alpha(t) = \\vb{u}_\\alpha\\T\\mat{W}_L\\cdots\\mat{W}_1\\vb{v}_\\alpha$')} />
          </div>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? "Singular mode strength during training" : "Fuerza de los modos singulares a lo largo del entrenamiento"} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
            {(norm ? [0, 0.5, 1] : [0, 1, 2, 3, 4]).map((v) => (
              <g key={v}>
                <line x1={L} x2={W - Rm} y1={px(yOf(v))} y2={px(yOf(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
                <text x={L - 6} y={px(yOf(v))} textAnchor="end" dominantBaseline="middle" style={svgText}>
                  {String(v)}
                </text>
              </g>
            ))}
            {ticksT.map((t) => (
              <text key={t} x={px(xOf(t))} y={H - B + 15} textAnchor="middle" style={svgText}>
                {String(t)}
              </text>
            ))}
            <text x={W - Rm} y={H - 2} textAnchor="end" style={svgText}>
              {en ? "time t" : "tiempo t"}
            </text>
            {theory &&
              theory.map((curve, a) => (
                <polyline
                  key={`th${a}`}
                  points={curve.map((u, i) => `${px(xOf(trace.t[i]))},${px(yOf(val(a, u)))}`).join(' ')}
                  fill="none"
                  stroke={MODE_COLORS[a]}
                  strokeWidth={1.4}
                  strokeDasharray="4 4"
                  opacity={0.75}
                />
              ))}
            {DLN_S.map((s, a) => (
              <g key={a}>
                <polyline
                  points={trace.modes[a]
                    .slice(0, f + 1)
                    .map((u, i) => `${px(xOf(trace.t[i]))},${px(yOf(val(a, u)))}`)
                    .join(' ')}
                  fill="none"
                  stroke={MODE_COLORS[a]}
                  strokeWidth={2.4}
                  strokeLinejoin="round"
                />
                <circle cx={px(xOf(trace.t[f]))} cy={px(yOf(val(a, trace.modes[a][f])))} r={4} fill={MODE_COLORS[a]} stroke="var(--viz-surface)" strokeWidth={1.5} />
              </g>
            ))}
            <line x1={px(xOf(trace.t[f]))} x2={px(xOf(trace.t[f]))} y1={T} y2={H - B} stroke="var(--ink-3)" />
          </svg>
          <svg width={W} height={HL} viewBox={`0 0 ${W} ${HL}`} role="img" aria-label={en ? "Loss during training" : "Pérdida a lo largo del entrenamiento"} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
            <text x={L} y={10} style={{ ...svgText, fontWeight: 600 }}>
              {en ? "loss" : "pérdida"}
            </text>
            <line x1={L} x2={W - Rm} y1={px(yL(0))} y2={px(yL(0))} stroke="var(--viz-axis)" />
            <polyline points={trace.loss.slice(0, f + 1).map((v, i) => `${px(xOf(trace.t[i]))},${px(yL(v))}`).join(' ')} fill="none" stroke="var(--viz-5)" strokeWidth={2} />
            {/* mesetas: ½ Σ_{β > α} s_β² cuando ya se han aprendido los α primeros modos */}
            {[15, 7, 2.5, 0.5].map((lv) =>
              lv < lMax ? (
                <g key={lv}>
                  <line x1={L} x2={W - Rm} y1={px(yL(lv))} y2={px(yL(lv))} stroke="var(--viz-grid)" strokeDasharray="2 4" />
                  {lv >= 2.5 && (
                    <text x={L - 6} y={px(yL(lv))} textAnchor="end" dominantBaseline="middle" style={{ ...svgText, fontSize: 10 }}>
                      {String(lv)}
                    </text>
                  )}
                </g>
              ) : null,
            )}
            <text x={L - 6} y={px(yL(0))} textAnchor="end" dominantBaseline="middle" style={svgText}>
              0
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0, justifySelf: narrow ? 'center' : 'start' }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.1rem' }}>
            <RichText text={en ? "$\\mat{W}_L\\cdots\\mat{W}_1$ now" : "$\\mat{W}_L\\cdots\\mat{W}_1$ ahora"} />
          </div>
          <svg width={cell * DLN_D + 2} height={cell * DLN_D + 2} role="img" aria-label={en ? "Network product matrix at the current instant" : "Matriz producto de la red en el instante actual"}>
            {P.map((row, i) =>
              row.map((v, j) => (
                <rect
                  key={`${i}-${j}`}
                  x={1 + j * cell}
                  y={1 + i * cell}
                  width={cell - 1.5}
                  height={cell - 1.5}
                  rx={2}
                  fill={v >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'}
                  fillOpacity={px(Math.min(1, Math.abs(v) / pm) * 0.95 + 0.04)}
                />
              )),
            )}
          </svg>
          <div style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-2)', maxWidth: cell * DLN_D + 2, marginTop: '0.25rem' }}>{en ? "target: diag(4, 3, 2, 1, 0, 0, 0, 0); blue positive, red negative" : "objetivo: diag(4, 3, 2, 1, 0, 0, 0, 0); azul positivo, rojo negativo"}</div>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            ...DLN_S.map((s, a) => ({ label: `${en ? "mode" : "modo"} $s_${a + 1} = ${s}$`, color: MODE_COLORS[a], kind: 'line' as const })),
            ...(depth > 1 ? [{ label: (en ? 'exact solution, aligned and balanced network' : 'solución exacta, red alineada y equilibrada'), color: 'var(--ink-3)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
