import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Player, useStepper, Readout, Callout, RichText, Select, Slider, Segmented, ControlGroup, Tex, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { parseExpr, buildTrace, runTrace, evalOut, defTex, tanTex, type Trace, type TraceNode } from './lib';

/*
  Interactivo 1 de m09-l14: la cinta de Wengert hacia delante.
  Pregunta: ¿qué calcula exactamente el modo forward y en qué orden?
  El lector escribe una expresión en x1 y x2 (por defecto la de Baydin et al., ln x1 + x1 x2 − sin x2). Se
  construye la traza con subexpresiones compartidas, se dibuja su grafo (columnas por profundidad) y su tabla.
  Al avanzar, cada instrucción calcula a la vez su valor primal y su tangente para la dirección elegida
  (ẋ1, ẋ2). La salida ẏ se compara con diferencias centradas, que es una comprobación independiente.
*/

const TAN = 'var(--viz-2)';
const PRESETS = [
  { value: 'baydin', label: 'Baydin et al.', expr: 'ln(x1) + x1*x2 - sin(x2)' },
  { value: 'shared', label: 'Subexpresión compartida', expr: 'x1*x2 + exp(x1*x2)' },
  { value: 'norm', label: 'Norma', expr: 'sqrt(x1^2 + x2^2)' },
  { value: 'tanh', label: 'Neurona tanh', expr: 'tanh(0.5*x1 - x2 + 1)' },
  { value: 'quot', label: 'Cociente', expr: 'sin(x1*x2)/x2' },
];
type Dir = 'e1' | 'e2' | 'diag';
const SEED: Record<Dir, [number, number]> = { e1: [1, 0], e2: [0, 1], diag: [Math.SQRT1_2, Math.SQRT1_2] };
const SUB: Record<string, string> = { '-': '₋', '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
const vsub = (j: number) => 'v' + String(j).split('').map((c) => SUB[c]).join('');
const OPLAB: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷', pow: '^', neg: '−', ln: 'ln', exp: 'exp', sin: 'sin', cos: 'cos', tanh: 'tanh', sqrt: '√' };

export default function WengertTape({ locale = 'es' }: { locale?: Locale }) {
  const loc = (es: string, en: string) => locale === 'en' ? en : es;
  const errText = (s: string) => locale === 'en' ? s.replace('se esperaba', 'expected').replace('en la posición', 'at position').replace('la expresión termina antes de tiempo', 'expression ends prematurely').replace('no es una variable (x1, x2) ni una función conocida', 'is not a variable (x1, x2) or known function').replace('carácter inesperado', 'unexpected character').replace('escribe una expresión en x1 y x2', 'enter an expression in x1 and x2').replace('sobra', 'unexpected trailing').replace('al final', 'at the end').replace('el exponente debe ser una constante (escribe exp(b*ln(a)) para a^b)', 'the exponent must be constant (write exp(b*ln(a)) for a^b)').replace('la traza tiene más de 16 operaciones: usa una expresión más corta', 'trace has more than 16 operations: use a shorter expression') : s;
  const narrow = useNarrow();
  const [preset, setPreset] = useState('baydin');
  const [text, setText] = useState(PRESETS[0].expr);
  const [x1, setX1] = useState(2);
  const [x2, setX2] = useState(5);
  const [dir, setDir] = useState<Dir>('e1');

  const parsed = useMemo((): { tr: Trace | null; err: string | null } => {
    try {
      return { tr: buildTrace(parseExpr(text)), err: null };
    } catch (e) {
      return { tr: null, err: (e as Error).message };
    }
  }, [text]);
  const [lastGood, setLastGood] = useState<Trace>(() => buildTrace(parseExpr(PRESETS[0].expr)));
  useEffect(() => {
    if (parsed.tr) setLastGood(parsed.tr);
  }, [parsed.tr]);
  const tr = parsed.tr ?? lastGood;
  const inter = tr.nodes.filter((n) => n.op !== 'input');
  const st = useStepper(inter.length + 1, { interval: 1100 });
  // estado inicial a mitad de la pasada: ya hay filas calculadas y filas pendientes
  useEffect(() => {
    st.setStep(Math.min(3, inter.length));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [dx1, dx2] = SEED[dir];
  const ev = useMemo(() => runTrace(tr, x1, x2, dx1, dx2), [tr, x1, x2, dx1, dx2]);
  const step = Math.min(st.step, inter.length);
  const done = (n: TraceNode) => n.op === 'input' || n.idx <= step;
  const current = step >= 1 ? step : null;
  const finished = step === inter.length;

  const yv = tr.constOut ?? ev.val.get(tr.out)!;
  const yd = tr.constOut !== null ? 0 : ev.tan.get(tr.out)!;
  const h = 1e-5;
  const fd = (evalOut(tr, x1 + h * dx1, x2 + h * dx2) - evalOut(tr, x1 - h * dx1, x2 - h * dx2)) / (2 * h);

  const reset = () => {
    setPreset('baydin');
    setText(PRESETS[0].expr);
    setX1(2);
    setX2(5);
    setDir('e1');
    st.setPlaying(false);
    st.setStep(3);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={loc("Avanza paso a paso: cada instrucción calcula su valor y, a la vez, su tangente con la regla de la derivada de esa sola operación. Cambia la dirección y vuelve a reproducir: los valores no cambian, las tangentes sí.", "Advance step by step: each instruction computes its value and tangent using the derivative rule for that operation alone. Change direction and replay: values stay the same, tangents change.")}
      controls={
        <>
          <ControlGroup title={loc("Función", "Function")}>
            <Select
              label={loc("Ejemplo", "Example")}
              value={preset}
              options={PRESETS.map((p) => ({ value: p.value, label: locale === 'en' ? ({ baydin: 'Baydin et al.', shared: 'Shared subexpression', norm: 'Norm', tanh: 'tanh neuron', quot: 'Quotient' } as Record<string, string>)[p.value] : p.label }))}
              onChange={(v) => {
                setPreset(v);
                setText(PRESETS.find((p) => p.value === v)!.expr);
                st.setStep(0);
              }}
            />
            <label style={{ display: 'grid', gap: '0.2rem', font: '0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
              f(x1, x2) =
              <input
                value={text}
                spellCheck={false}
                aria-label={loc("Expresión de f en x1 y x2", "Expression for f in x1 and x2")}
                onChange={(e) => {
                  setText(e.target.value);
                  st.setStep(0);
                }}
                style={{
                  font: '0.85rem var(--font-mono)',
                  padding: '0.35rem 0.5rem',
                  border: '1px solid var(--line-strong)',
                  borderRadius: 6,
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                  minWidth: 0,
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              />
            </label>
          </ControlGroup>
          <ControlGroup title={loc("Punto y dirección", "Point and direction")}>
            <Slider label="$x_1$" value={x1} min={0.25} max={4} step={0.25} onChange={setX1} />
            <Slider label="$x_2$" value={x2} min={-4} max={6} step={0.25} onChange={setX2} />
            <Segmented
              label={loc("Semilla $(\\dot x_1, \\dot x_2)$", "Seed $(\\dot x_1, \\dot x_2)$")}
              value={dir}
              options={[
                { value: 'e1', label: '$(1, 0)$' },
                { value: 'e2', label: '$(0, 1)$' },
                { value: 'diag', label: '$(1, 1)/\\sqrt2$' },
              ]}
              onChange={setDir}
            />
          </ControlGroup>
          <Player stepper={st} label={(s) => (s === 0 ? loc("entradas", "inputs") : `v${s} ${loc('de', 'of')} ${inter.length}`)} />
        </>
      }
      readouts={
        <>
          <Readout label="$y = f(x_1, x_2)$" value={finished ? num(yv, 6) : '…'} />
          <Readout label={loc("$\\dot y = \\nabla f \\cdot \\dot{\\vb{x}}$ (modo forward)", "$\\dot y = \\nabla f \\cdot \\dot{\\vb{x}}$ (forward mode)")} value={finished ? num(yd, 10) : '…'} color={TAN} emphasis={finished} />
          <Readout label={loc("Diferencias centradas, $h = 10^{-5}$", "Central differences, $h = 10^{-5}$")} value={num(fd, 10)} />
          <Readout label={loc("Diferencia entre las dos", "Difference between the two")} value={finished && Number.isFinite(yd - fd) ? (Math.abs(yd - fd) === 0 ? '0' : Math.abs(yd - fd).toExponential(1).replace('-', '−')) : '…'} />
          {parsed.err && (
            <Callout tone="warn">
              <RichText text={locale === 'en' ? `Cannot parse expression: ${errText(parsed.err)}. Showing the last valid one.` : `No se puede leer la expresión: ${parsed.err}. Se muestra la última válida.`} />
            </Callout>
          )}
          {!parsed.err && finished && (
            <Callout tone="good">
              <RichText
                text={(locale === 'en' ? `One pass produced $f$ and its directional derivative along $(${num(dx1, 3)}, ${num(dx2, 3)})$. The full gradient needs another pass with the other seed.` : `Una sola pasada ha dado $f$ y la derivada direccional en la dirección $(${num(dx1, 3)}, ${num(dx2, 3)})$. Para el gradiente completo hace falta otra pasada con la otra semilla.`)}
              />
            </Callout>
          )}
        </>
      }
    >
      <TraceGraph locale={locale} tr={tr} ev={ev} done={done} current={current} narrow={narrow} />
      <TraceTable locale={locale} tr={tr} ev={ev} done={done} current={current} narrow={narrow} />
    </Widget>
  );
}

function TraceGraph({ tr, ev, done, current, narrow, locale }: { tr: Trace; ev: ReturnType<typeof runTrace>; done: (n: TraceNode) => boolean; current: number | null; narrow: boolean; locale: Locale }) {
  const loc = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const maxD = Math.max(...tr.nodes.map((n) => n.depth));
  const cols = new Map<number, TraceNode[]>();
  for (const n of tr.nodes) {
    if (!cols.has(n.depth)) cols.set(n.depth, []);
    cols.get(n.depth)!.push(n);
  }
  const maxRows = Math.max(...[...cols.values()].map((c) => c.length));
  const rowH = narrow ? 64 : 70;
  const height = Math.max(150, maxRows * rowH + 16);
  const padX = narrow ? 30 : 46;
  const colW = maxD > 0 ? (width - 2 * padX) / maxD : 0;
  const pos = new Map<number, [number, number]>();
  for (const [d, list] of cols) {
    const off = (maxRows - list.length) / 2;
    list.forEach((n, j) => pos.set(n.idx, [r2(maxD > 0 ? padX + d * colW : width / 2), r2(8 + rowH * (off + j + 0.5))]));
  }
  const R = narrow ? 14 : 16;
  const curNode = current !== null ? tr.nodes.find((n) => n.idx === current) : undefined;
  const curArgs = new Set(curNode ? curNode.args.filter((a) => a.kind === 'v').map((a) => (a as { j: number }).j) : []);
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={height} role="img" aria-label={loc("Grafo de la traza de evaluación", "Evaluation trace graph")} style={{ display: 'block' }}>
        {tr.nodes.flatMap((n) =>
          n.args
            .filter((a) => a.kind === 'v')
            .map((a, k) => {
              const p = pos.get((a as { j: number }).j)!;
              const q = pos.get(n.idx)!;
              const hot = n.idx === current;
              const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
              const x2 = r2(q[0] - (R + 3) * Math.cos(ang));
              const y2 = r2(q[1] - (R + 3) * Math.sin(ang));
              return (
                <g key={`${n.idx}-${k}`}>
                  <line x1={p[0]} y1={p[1]} x2={x2} y2={y2} stroke={hot ? TAN : 'var(--ink-3)'} strokeWidth={hot ? 2.5 : 1.2} strokeOpacity={hot ? 1 : done(n) ? 0.7 : 0.3} />
                  <circle cx={x2} cy={y2} r={2.5} fill={hot ? TAN : 'var(--ink-3)'} fillOpacity={hot ? 1 : 0.6} />
                </g>
              );
            }),
        )}
        {tr.nodes.map((n) => {
          const [x, y] = pos.get(n.idx)!;
          const isDone = done(n);
          const hot = n.idx === current;
          const isOut = n.idx === tr.out;
          const lab = n.op === 'input' ? (n.idx === -1 ? 'x₁' : 'x₂') : OPLAB[n.op];
          return (
            <g key={n.idx}>
              <circle
                cx={x}
                cy={y}
                r={R}
                fill={isDone ? (hot ? 'var(--accent-soft)' : 'var(--surface-3)') : 'var(--viz-surface)'}
                stroke={hot ? TAN : curArgs.has(n.idx) ? 'var(--viz-1)' : isOut ? 'var(--ink)' : 'var(--ink-3)'}
                strokeWidth={hot || curArgs.has(n.idx) || isOut ? 2.25 : 1.2}
                strokeDasharray={isDone ? undefined : '3 3'}
              />
              <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: `600 ${lab.length > 3 ? 9.5 : 11.5}px var(--font-sans)`, fill: isDone ? 'var(--ink)' : 'var(--ink-3)' }}>
                {lab}
              </text>
              <text x={x} y={r2(y - R - 4)} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {vsub(n.idx)}
              </text>
              {isDone && (
                <text x={x} y={r2(y + R + 12)} textAnchor="middle" style={{ font: '10.5px var(--font-mono)' }}>
                  <tspan style={{ fill: 'var(--ink-2)' }}>{fmt(ev.val.get(n.idx)!)}</tspan>
                  <tspan style={{ fill: TAN, fontWeight: 600 }}>{` ${fmt(ev.tan.get(n.idx)!)}`}</tspan>
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const fmt = (x: number) => num(x, Math.abs(x) >= 100 ? 1 : 3);

function TraceTable({ tr, ev, done, current, narrow, locale }: { tr: Trace; ev: ReturnType<typeof runTrace>; done: (n: TraceNode) => boolean; current: number | null; narrow: boolean; locale: Locale }) {
  const loc = (es: string, en: string) => locale === 'en' ? en : es;
  const cell: CSSProperties = { padding: narrow ? '0.2rem 0.3rem' : '0.25rem 0.5rem', borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap', verticalAlign: 'middle' };
  const head: CSSProperties = { ...cell, font: '600 0.74rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'left', borderBottom: '1px solid var(--line-strong)' };
  return (
    <div style={{ overflowX: 'auto', maxWidth: '100%', marginTop: '0.4rem', fontSize: narrow ? '0.74rem' : '0.82rem' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th style={head}>Variable</th>
            <th style={head}>{loc("Valor primal", "Primal value")}</th>
            <th style={{ ...head, textAlign: 'right' }} />
            <th style={{ ...head, color: TAN }}>{loc("Tangente", "Tangent")}</th>
            <th style={{ ...head, color: TAN, textAlign: 'right' }} />
          </tr>
        </thead>
        <tbody>
          {tr.nodes.map((n) => {
            const ok = done(n);
            const hot = n.idx === current;
            return (
              <tr key={n.idx} style={{ background: hot ? 'var(--accent-soft)' : undefined, opacity: ok ? 1 : 0.45 }}>
                <td style={cell}>
                  <Tex>{`v_{${n.idx}}`}</Tex>
                </td>
                <td style={cell}>
                  <Tex>{`= ${defTex(n)}`}</Tex>
                </td>
                <td style={{ ...cell, textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{ok ? fmtLong(ev.val.get(n.idx)!) : '·'}</td>
                <td style={cell}>
                  <Tex>{`\\dot v_{${n.idx}} = ${tanTex(n)}`}</Tex>
                </td>
                <td style={{ ...cell, textAlign: 'right', fontFamily: 'var(--font-mono)', color: TAN, fontWeight: 600 }}>{ok ? fmtLong(ev.tan.get(n.idx)!) : '·'}</td>
              </tr>
            );
          })}
          <tr>
            <td style={{ ...cell, borderBottom: 'none' }} colSpan={5}>
              <span style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>
                {Number.isNaN(tr.out) ? loc("La expresión es constante: su tangente es 0.", "The expression is constant: its tangent is 0.") : `${loc('Salida', 'Output')}: y = ${vsub(tr.out)}, ẏ = ${vsub(tr.out).replace('v', 'v̇')}.`}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const fmtLong = (x: number) => num(x, 4);
