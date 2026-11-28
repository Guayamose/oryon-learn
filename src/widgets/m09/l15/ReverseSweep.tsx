import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Player, useStepper, Readout, Callout, RichText, Select, Slider, ControlGroup, Tex, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { parseExpr, buildTrace, defTex, reverseSweep, centralGrad, consumers, type Trace, type TraceNode, type Contribution } from './lib';

/*
  Interactivo 1 de m09-l15: la pasada hacia atrás paso a paso.
  Pregunta: ¿cómo obtiene una sola pasada hacia atrás las dos derivadas parciales, y por qué hace falta sumar?
  Sobre la traza de la lección 14 (por defecto ln x1 + x1 x2 − sin x2 en (2, 5)) se ejecuta primero la pasada
  hacia delante, que guarda los valores, y después la hacia atrás: cada instrucción, empezando por la salida, envía
  a cada argumento la contribución v̄_n ∂v_n/∂v_i. Las variables con dos consumidores (x1 y x2 aquí) reciben dos
  contribuciones y su adjunto es la suma. Las lecturas comparan el gradiente con diferencias centradas.
*/

const ADJ = 'var(--viz-7)';
const VAL = 'var(--viz-1)';
const PRESETS = [
  { value: 'baydin', label: 'Baydin et al.: ln x1 + x1 x2 − sin x2', expr: 'ln(x1) + x1*x2 - sin(x2)' },
  { value: 'shared', label: 'Subexpresión compartida: x1 x2 + exp(x1 x2)', expr: 'x1*x2 + exp(x1*x2)' },
  { value: 'norm', label: 'Norma: sqrt(x1² + x2²)', expr: 'sqrt(x1^2 + x2^2)' },
  { value: 'neuron', label: 'Neurona: tanh(0.5 x1 − x2 + 1)', expr: 'tanh(0.5*x1 - x2 + 1)' },
  { value: 'quot', label: 'Cociente: sin(x1 x2) / x2', expr: 'sin(x1*x2)/x2' },
];
const SUB: Record<string, string> = { '-': '₋', '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
const vsub = (j: number) => 'v' + String(j).split('').map((c) => SUB[c]).join('');
const OPLAB: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷', pow: '^', neg: '−', ln: 'ln', exp: 'exp', sin: 'sin', cos: 'cos', tanh: 'tanh', sqrt: '√' };
const fmt = (x: number) => num(x, Math.abs(x) >= 100 ? 1 : 3);

export default function ReverseSweep({ locale = 'es' }: { locale?: Locale }) {
  const loc = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [preset, setPreset] = useState('baydin');
  const [x1, setX1] = useState(2);
  const [x2, setX2] = useState(5);
  const tr: Trace = useMemo(() => buildTrace(parseExpr(PRESETS.find((p) => p.value === preset)!.expr)), [preset]);
  const inter = tr.nodes.filter((n) => n.op !== 'input');
  const N = inter.length;
  const sw = useMemo(() => reverseSweep(tr, x1, x2), [tr, x1, x2]);
  const nCons = useMemo(() => consumers(tr), [tr]);
  // pasos: 0 = entradas; 1..N = hacia delante; N + 1..N + R = hacia atrás (una instrucción por paso)
  const R = sw.order.length;
  const st = useStepper(N + R + 1, { interval: 1200 });
  const initial = Math.min(N + 4, N + R);
  useEffect(() => {
    st.setStep(initial);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const step = Math.min(st.step, N + R);
  const fwdDone = Math.min(step, N); // instrucciones evaluadas hacia delante
  const back = Math.max(0, step - N); // instrucciones procesadas hacia atrás
  const sent = back > 0 ? sw.doneAfter[back - 1] : 0;
  const sentList = sw.contribs.slice(0, sent);
  const current = back > 0 ? sw.order[back - 1] : step >= 1 && step <= N ? inter[step - 1].idx : null;
  const phase: 'fwd' | 'back' = back > 0 ? 'back' : 'fwd';
  const finished = back === R && R > 0;
  const hasVal = (n: TraceNode) => n.op === 'input' || n.idx <= fwdDone;
  const seeded = back > 0 || step === N; // la semilla ȳ = 1 aparece al terminar la pasada hacia delante
  const adjNow = (j: number) => {
    let s = j === tr.out && seeded ? 1 : 0;
    for (const c of sentList) if (c.to === j) s += c.value;
    return s;
  };
  const adjKnown = (j: number) => (j === tr.out && seeded) || sentList.some((c) => c.to === j);
  const fd = centralGrad(tr, x1, x2);

  const reset = () => {
    setPreset('baydin');
    setX1(2);
    setX2(5);
    st.setPlaying(false);
    st.setStep(Math.min(N + 4, N + R));
  };

  const multi = tr.nodes.filter((n) => (nCons.get(n.idx) ?? 0) >= 2);
  const g1 = sw.adj.get(-1)!;
  const g2 = sw.adj.get(0)!;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={loc("Los primeros pasos rellenan los valores (azul); después la pasada hacia atrás recorre la traza al revés y cada instrucción envía su contribución v̄ · ∂v/∂v_i (violeta) a sus argumentos. Fíjate en los nodos con dos flechas de salida.", "The first steps fill in values (blue); then the backward pass traverses the trace in reverse and each instruction sends its contribution v̄ · ∂v/∂v_i (violet) to its arguments. Notice nodes with two outgoing arrows.")}
      controls={
        <>
          <ControlGroup title={loc("Función y punto", "Function and point")}>
            <Select
              label={loc("Ejemplo", "Example")}
              value={preset}
              options={PRESETS.map((p) => ({ value: p.value, label: locale === 'en' ? ({ baydin: 'Baydin et al.: ln x1 + x1 x2 − sin x2', shared: 'Shared subexpression: x1 x2 + exp(x1 x2)', norm: 'Norm: sqrt(x1² + x2²)', neuron: 'Neuron: tanh(0.5 x1 − x2 + 1)', quot: 'Quotient: sin(x1 x2) / x2' } as Record<string, string>)[p.value] : p.label }))}
              onChange={(v) => {
                setPreset(v);
                st.setPlaying(false);
                st.setStep(0);
              }}
            />
            <Slider label="$x_1$" value={x1} min={0.25} max={4} step={0.25} onChange={setX1} />
            <Slider label="$x_2$" value={x2} min={-4} max={6} step={0.25} onChange={setX2} />
          </ControlGroup>
          <Player
            stepper={st}
            label={(s) => {
              const k = Math.min(s, N + R);
              if (k === 0) return loc("entradas", "inputs");
              if (k <= N) return `${loc('hacia delante', 'forward')}: ${vsub(inter[k - 1].idx)}`;
              return `${loc('hacia atrás', 'backward')}: ${vsub(sw.order[k - N - 1])}`;
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label={loc("Fase", "Phase")} value={phase === 'fwd' ? (step === N ? loc("fin de la pasada hacia delante: ȳ = 1", "end of forward pass: ȳ = 1") : loc("hacia delante (se guardan valores)", "forward (values stored)")) : finished ? loc("terminada", "finished") : loc("hacia atrás (se acumulan adjuntos)", "backward (adjoints accumulated)")} />
          <Readout label="$\bar x_1 = \partial f/\partial x_1$" value={adjKnown(-1) ? num(adjNow(-1), 6) : '…'} color={ADJ} emphasis={finished} />
          <Readout label="$\bar x_2 = \partial f/\partial x_2$" value={adjKnown(0) ? num(adjNow(0), 6) : '…'} color={ADJ} emphasis={finished} />
          <Readout label={loc("Centradas, $h = 10^{-6}$", "Central differences, $h = 10^{-6}$")} value={`${num(fd[0], 6)},  ${num(fd[1], 6)}`} />
          {finished && (
            <Callout tone="good">
              <RichText
                text={locale === 'en' ? `One forward and one backward pass give the full gradient: $(${num(g1, 4)}, ${num(g2, 4)})$. Forward mode would need two passes, one per input. ${multi.length ? `Variables ${multi.map((n) => `$v_{${n.idx}}$`).join(', ')} have multiple consumers: their adjoints sum the contributions received.` : ''}` : `Una pasada hacia delante y una hacia atrás dan el gradiente entero: $(${num(g1, 4)}, ${num(g2, 4)})$. El modo forward habría necesitado dos pasadas, una por entrada. ${
                  multi.length ? `Las variables ${multi.map((n) => `$v_{${n.idx}}$`).join(', ')} tienen varios consumidores: su adjunto es la suma de lo que recibe.` : ''
                }`}
              />
            </Callout>
          )}
          {!finished && phase === 'back' && (
            <Callout tone="info">
              <RichText text={loc("Una variable solo envía su adjunto cuando ya ha recibido todo: en la cinta, sus consumidores van después que ella y la pasada hacia atrás los procesa antes.", "A variable sends its adjoint only after receiving every contribution: on the tape its consumers come later, and the backward pass processes them first.")} />
            </Callout>
          )}
        </>
      }
    >
      <SweepGraph locale={locale} tr={tr} sw={sw} hasVal={hasVal} current={current} phase={phase} sentList={sentList} adjNow={adjNow} adjKnown={adjKnown} narrow={narrow} nCons={nCons} back={back} />
      <div style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0.2rem 0.25rem' }}>
        {loc("Bajo cada nodo, su valor (azul) y su adjunto (violeta). «·2» marca una variable con dos consumidores y «(1/2)», cuántas contribuciones ha recibido ya.", "Below each node, its value (blue) and adjoint (violet). “·2” marks a variable with two consumers and “(1/2)” shows how many contributions have arrived.")}
      </div>
      <SweepTable locale={locale} tr={tr} sw={sw} hasVal={hasVal} current={current} sentList={sentList} adjNow={adjNow} adjKnown={adjKnown} narrow={narrow} nCons={nCons} />
    </Widget>
  );
}

interface GProps {
  locale: Locale;
  tr: Trace;
  sw: ReturnType<typeof reverseSweep>;
  hasVal: (n: TraceNode) => boolean;
  current: number | null;
  phase: 'fwd' | 'back';
  sentList: Contribution[];
  adjNow: (j: number) => number;
  adjKnown: (j: number) => boolean;
  narrow: boolean;
  nCons: Map<number, number>;
  back: number;
}

function SweepGraph({ tr, sw, hasVal, current, phase, sentList, adjNow, adjKnown, narrow, nCons, back, locale }: GProps) {
  const loc = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const maxD = Math.max(...tr.nodes.map((n) => n.depth));
  const cols = new Map<number, TraceNode[]>();
  for (const n of tr.nodes) {
    if (!cols.has(n.depth)) cols.set(n.depth, []);
    cols.get(n.depth)!.push(n);
  }
  const maxRows = Math.max(...[...cols.values()].map((c) => c.length));
  const rowH = narrow ? 78 : 84;
  const height = Math.max(170, maxRows * rowH + 20);
  const padX = narrow ? 32 : 52;
  const colW = maxD > 0 ? (width - 2 * padX) / maxD : 0;
  const pos = new Map<number, [number, number]>();
  for (const [d, list] of cols) {
    const off = (maxRows - list.length) / 2;
    list.forEach((n, j) => pos.set(n.idx, [r2(maxD > 0 ? padX + d * colW : width / 2), r2(14 + rowH * (off + j + 0.5))]));
  }
  const Rr = narrow ? 14 : 16;
  // aristas que transportan una contribución ya enviada (from -> to) y las de la instrucción en curso
  const sentEdges = new Set(sentList.map((c) => `${c.to}>${c.from}`));
  const curEdges = new Set(phase === 'back' && current !== null ? sw.contribs.filter((c) => c.from === current).map((c) => `${c.to}>${c.from}`) : []);
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={height} role="img" aria-label={loc("Grafo de la traza con valores y adjuntos", "Trace graph with values and adjoints")} style={{ display: 'block' }}>
        <defs>
          <marker id="rs-arrow-adj" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={ADJ} />
          </marker>
        </defs>
        {tr.nodes.flatMap((n) =>
          n.args
            .filter((a) => a.kind === 'v')
            .map((a, k) => {
              const j = (a as { j: number }).j;
              const p = pos.get(j)!;
              const q = pos.get(n.idx)!;
              const key = `${j}>${n.idx}`;
              const hotBack = curEdges.has(key);
              const carried = sentEdges.has(key);
              const hotFwd = phase === 'fwd' && current === n.idx;
              const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
              // hacia atrás la flecha va del consumidor al argumento
              const xa = r2(p[0] + (Rr + 4) * Math.cos(ang));
              const ya = r2(p[1] + (Rr + 4) * Math.sin(ang));
              const xb = r2(q[0] - (Rr + 4) * Math.cos(ang));
              const yb = r2(q[1] - (Rr + 4) * Math.sin(ang));
              const off = k * 3;
              return (
                <g key={`${n.idx}-${k}`}>
                  <line x1={xa} y1={ya + off} x2={xb} y2={yb + off} stroke={hotFwd ? VAL : 'var(--ink-3)'} strokeWidth={hotFwd ? 2.5 : 1.1} strokeOpacity={hasVal(n) ? 0.65 : 0.3} />
                  {(carried || hotBack) && (
                    <line
                      x1={xb}
                      y1={r2(yb + off + 5)}
                      x2={xa}
                      y2={r2(ya + off + 5)}
                      stroke={ADJ}
                      strokeWidth={hotBack ? 2.75 : 1.4}
                      strokeOpacity={hotBack ? 1 : 0.55}
                      markerEnd="url(#rs-arrow-adj)"
                    />
                  )}
                </g>
              );
            }),
        )}
        {tr.nodes.map((n) => {
          const [x, y] = pos.get(n.idx)!;
          const isVal = hasVal(n);
          const hot = n.idx === current;
          const isOut = n.idx === tr.out;
          const many = (nCons.get(n.idx) ?? 0) >= 2;
          const lab = n.op === 'input' ? (n.idx === -1 ? 'x₁' : 'x₂') : OPLAB[n.op];
          const known = adjKnown(n.idx);
          const recv = sentList.filter((c) => c.to === n.idx).length;
          return (
            <g key={n.idx}>
              <circle
                cx={x}
                cy={y}
                r={Rr}
                fill={isVal ? (hot ? 'var(--accent-soft)' : 'var(--surface-3)') : 'var(--viz-surface)'}
                stroke={hot ? (phase === 'back' ? ADJ : VAL) : isOut ? 'var(--ink)' : 'var(--ink-3)'}
                strokeWidth={hot || isOut ? 2.4 : 1.2}
                strokeDasharray={isVal ? undefined : '3 3'}
              />
              <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: `600 ${lab.length > 3 ? 9.5 : 11.5}px var(--font-sans)`, fill: isVal ? 'var(--ink)' : 'var(--ink-3)' }}>
                {lab}
              </text>
              <text x={x} y={r2(y - Rr - 5)} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {vsub(n.idx)}
                {many ? ` ·${nCons.get(n.idx)}` : ''}
              </text>
              {isVal && (
                <text x={x} y={r2(y + Rr + 12)} textAnchor="middle" style={{ font: '10.5px var(--font-mono)', fill: VAL }}>
                  {fmt(sw.V.get(n.idx)!)}
                </text>
              )}
              {known && (
                <text x={x} y={r2(y + Rr + 24)} textAnchor="middle" style={{ font: '600 10.5px var(--font-mono)', fill: ADJ }}>
                  {`${fmt(adjNow(n.idx))}${many && back > 0 ? ` (${recv}/${nCons.get(n.idx)})` : ''}`}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function SweepTable({ tr, sw, hasVal, current, sentList, adjNow, adjKnown, narrow, nCons, locale }: Omit<GProps, 'phase' | 'back'>) {
  const loc = (es: string, en: string) => locale === 'en' ? en : es;
  const cell: CSSProperties = { padding: narrow ? '0.2rem 0.3rem' : '0.25rem 0.5rem', borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap', verticalAlign: 'middle' };
  const head: CSSProperties = { ...cell, font: '600 0.74rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'left', borderBottom: '1px solid var(--line-strong)' };
  // fórmula del adjunto de cada variable: suma de v̄_n ∂v_n/∂v_j sobre sus consumidores n
  const allTo = (j: number) => sw.contribs.filter((c) => c.to === j);
  return (
    <div style={{ overflowX: 'auto', maxWidth: '100%', marginTop: '0.4rem', fontSize: narrow ? '0.74rem' : '0.82rem' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th style={head}>Variable</th>
            <th style={{ ...head, color: VAL }}>{loc("Valor", "Value")}</th>
            <th style={{ ...head, color: ADJ }}>
              {loc("Adjunto", "Adjoint")} <Tex>{'\\bar v'}</Tex>
            </th>
            <th style={{ ...head, color: ADJ, textAlign: 'right' }} />
          </tr>
        </thead>
        <tbody>
          {[...tr.nodes].reverse().map((n) => {
            const hot = n.idx === current;
            const terms = allTo(n.idx);
            const got = sentList.filter((c) => c.to === n.idx);
            const formula =
              n.idx === tr.out
                ? `\\bar v_{${n.idx}} = \\bar y = 1`
                : terms.length
                  ? `\\bar v_{${n.idx}} = ${terms.map(term).join(' + ').replace(/\+ -/g, '- ')}`
                  : `\\bar v_{${n.idx}} = 0`;
            const parts = got.map((c) => num(c.value, 3)).join(' + ');
            return (
              <tr key={n.idx} style={{ background: hot ? 'var(--accent-soft)' : undefined }}>
                <td style={cell}>
                  <Tex>{`v_{${n.idx}} = ${defTex(n)}`}</Tex>
                </td>
                <td style={{ ...cell, fontFamily: 'var(--font-mono)', color: VAL, opacity: hasVal(n) ? 1 : 0.35 }}>{hasVal(n) ? num(sw.V.get(n.idx)!, 4) : '·'}</td>
                <td style={{ ...cell, opacity: adjKnown(n.idx) ? 1 : 0.45 }}>
                  <Tex>{formula}</Tex>
                </td>
                <td style={{ ...cell, textAlign: 'right', fontFamily: 'var(--font-mono)', color: ADJ, fontWeight: 600 }}>
                  {adjKnown(n.idx)
                    ? got.length < terms.length
                      ? `${parts} + … (${loc('faltan', 'remaining')} ${terms.length - got.length})`
                      : got.length >= 2
                        ? `${parts} = ${num(adjNow(n.idx), 4)}`
                        : num(adjNow(n.idx), 4)
                    : '·'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const term = (c: Contribution) => (c.partialTex === '1' ? `\\bar v_{${c.from}}` : c.partialTex === '-1' ? `-\\bar v_{${c.from}}` : `\\bar v_{${c.from}}\\,${wrap(c.partialTex)}`);
const wrap = (t: string) => (/^[-\w\\{}^ ]+$/.test(t) && !t.includes(' ') && !t.startsWith('-') ? t : `(${t})`);
