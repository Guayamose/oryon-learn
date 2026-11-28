import type { Locale } from '@/lib/i18n';
import { english, translateError } from './translations';
import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { Widget, Select, Segmented, Button, Readout, Callout, RichText, Tex, Legend, ControlGroup, useWidth } from '@/widgets/kit';
import { GraphView, NODE_NAMES, certify, evalF, freeVars, maxConst, parseFormula, quantDepth, structFromEdges, toTex, EvalError, type Struct } from './lib';

/*
  Interactivo 2 de m01-l02: un comprobador de modelos finito sobre un grafo que dibuja el lector.
  Pregunta: ¿qué dice exactamente una fórmula de primer orden sobre una estructura concreta, y por qué?
  El lector edita la relación E (clic en un nodo y después en otro) y escribe fórmulas sobre la firma {E, =}.
  La herramienta decide M ⊨ φ con la semántica de Tarski y muestra el certificado: los testigos que elige el
  verificador o el contraejemplo del refutador, resaltados en el dibujo (aristas que sostienen el veredicto en
  aguamarina, aristas cuya ausencia lo decide en rojo discontinuo). Si la fórmula tiene variables libres, pide su valor.
*/

type GKey = 'ciclo' | 'orden' | 'funcion' | 'simetrico' | 'vacio';
const GRAPHS: Record<GKey, { label: string; n: number; edges: [number, number][] }> = {
  ciclo: { label: 'Ciclo de 4 con un atajo', n: 4, edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]] },
  orden: { label: 'Orden estricto a < b < c < d', n: 4, edges: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]] },
  funcion: { label: 'Gráfica de una función', n: 5, edges: [[0, 1], [1, 2], [2, 0], [3, 2], [4, 4]] },
  simetrico: { label: 'Simétrico (no dirigido)', n: 4, edges: [[0, 1], [1, 0], [1, 2], [2, 1], [2, 3], [3, 2]] },
  vacio: { label: 'Sin aristas', n: 3, edges: [] },
};

const PRESETS: { label: string; src: string }[] = [
  { label: 'Todo nodo tiene sucesor', src: '∀x ∃y E(x, y)' },
  { label: 'Un nodo al que apuntan todos', src: '∃y ∀x E(x, y)' },
  { label: 'Un nodo sin predecesores', src: '∃x ∀y ¬E(y, x)' },
  { label: 'Irreflexiva', src: '∀x ¬E(x, x)' },
  { label: 'Simétrica', src: '∀x ∀y (E(x, y) → E(y, x))' },
  { label: 'Transitiva', src: '∀x ∀y ∀z (E(x, y) ∧ E(y, z) → E(x, z))' },
  { label: 'E es la gráfica de una función', src: '∀x ∃y (E(x, y) ∧ ∀z (E(x, z) → z = y))' },
  { label: 'Abierta: x tiene sucesor', src: '∃y E(x, y)' },
  { label: 'Abierta: y es alcanzable en dos pasos desde x', src: '∃z (E(x, z) ∧ E(z, y))' },
  { label: 'Irreflexiva, transitiva y sin final', src: '∀x ¬E(x, x) ∧ ∀x ∀y ∀z (E(x, y) ∧ E(y, z) → E(x, z)) ∧ ∀x ∃y E(x, y)' },
  { label: 'Trampa: ∃ con →', src: '∃x (E(x, x) → ∀y E(x, y))' },
];

const VAR_COLORS: Record<string, string> = { x: 'var(--viz-1)', y: 'var(--viz-2)', z: 'var(--viz-7)', u: 'var(--viz-5)', v: 'var(--viz-4)', w: 'var(--viz-6)' };
const varColor = (v: string) => VAR_COLORS[v[0]] ?? 'var(--viz-5)';

const PALETTE: { ins: string; label: string }[] = [
  { ins: '∀', label: '∀' },
  { ins: '∃', label: '∃' },
  { ins: '¬', label: '¬' },
  { ins: ' ∧ ', label: '∧' },
  { ins: ' ∨ ', label: '∨' },
  { ins: ' → ', label: '→' },
  { ins: ' ↔ ', label: '↔' },
  { ins: ' = ', label: '=' },
  { ins: ' ≠ ', label: '≠' },
  { ins: 'E(', label: 'E(' },
];

const chip: CSSProperties = {
  minWidth: 34,
  height: 30,
  padding: '0 0.45rem',
  borderRadius: 6,
  border: '1px solid var(--line-strong)',
  background: 'var(--viz-surface)',
  color: 'var(--ink)',
  font: '600 0.95rem var(--font-sans)',
  cursor: 'pointer',
};

function build(k: GKey): Struct {
  return structFromEdges(GRAPHS[k].n, GRAPHS[k].edges);
}

export default function FiniteModelChecker({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const details = (text: string) => en ? text.replace(/^Verdadera:/, 'True:').replace(/^Falsa:/, 'False:').replace('con $', 'with $').replace('para cada valor de', 'for each value of').replace('ningún valor de', 'no value of').replace(' sirve', ' works').replace('\\text{todo }', '\\text{every }').replace('\\text{ cumple}', '\\text{ satisfies}').replace('\\text{ningún }', '\\text{no }').replace('\\text{ sirve}', '\\text{ works}') : text;
  const [gKey, setGKey] = useState<GKey | 'custom'>('ciclo');
  const [M, setM] = useState<Struct>(() => build('ciclo'));
  const [src, setSrc] = useState(PRESETS[0].src);
  const [pending, setPending] = useState<number | null>(null);
  const [env, setEnv] = useState<Record<string, number>>({});
  const input = useRef<HTMLInputElement>(null);
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 520;

  const parsed = useMemo(() => parseFormula(src), [src]);
  const inputBorder = parsed.ok ? 'var(--line-strong)' : 'var(--danger-ink)';
  const fv = parsed.ok ? [...freeVars(parsed.f)].sort() : [];
  const envFull: Record<string, number> = {};
  for (const v of fv) envFull[v] = Math.min(env[v] ?? 0, M.n - 1);

  let verdict: boolean | null = null;
  let evalErr: string | null = null;
  let atoms = 0;
  let cert: ReturnType<typeof certify> | null = null;
  if (parsed.ok) {
    try {
      if (maxConst(parsed.f) >= M.n) throw new EvalError(`el nodo ${NODE_NAMES[maxConst(parsed.f)]} no existe en el grafo`);
      const counter = { atoms: 0 };
      verdict = evalF(parsed.f, M, envFull, counter);
      atoms = counter.atoms;
      cert = certify(parsed.f, M, envFull);
    } catch (e) {
      if (e instanceof EvalError) evalErr = e.message;
      else throw e;
    }
  }
  const depth = parsed.ok ? quantDepth(parsed.f) : 0;

  const tags = new Map<number, { text: string; color: string }[]>();
  const addTag = (d: number, v: string, mark = '') => {
    const a = tags.get(d) ?? [];
    if (!a.some((t) => t.text === v + mark)) a.push({ text: v + mark, color: varColor(v) });
    tags.set(d, a);
  };
  for (const v of fv) addTag(envFull[v], v);
  if (cert) cert.tags.forEach((vs, d) => vs.forEach((v) => addTag(d, v)));

  const clickNode = (i: number) => {
    if (pending === null) {
      setPending(i);
      return;
    }
    const j = i;
    const from = pending;
    setM((m) => {
      const E = m.E.map((r) => [...r]);
      E[from][j] = !E[from][j];
      return { n: m.n, E };
    });
    setGKey('custom');
    setPending(null);
  };

  const setN = (n: number) => {
    setM((m) => {
      const E = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i < m.n && j < m.n ? m.E[i][j] : false)));
      return { n, E };
    });
    setGKey('custom');
    setPending(null);
  };

  const insert = (s: string) => {
    const el = input.current;
    const a = el?.selectionStart ?? src.length;
    const b = el?.selectionEnd ?? src.length;
    const next = src.slice(0, a) + s + src.slice(b);
    setSrc(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(a + s.length, a + s.length);
    });
  };

  const reset = () => {
    setGKey('ciclo');
    setM(build('ciclo'));
    setSrc(PRESETS[0].src);
    setPending(null);
    setEnv({});
  };

  const presetIdx = PRESETS.findIndex((p) => p.src === src);
  const gW = Math.min(width, narrow ? 360 : 400);
  const gH = narrow ? 270 : 300;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Pulsa un nodo y después otro para poner o quitar la arista (dos veces el mismo: un bucle). Escribe la fórmula con los botones o en ASCII: forall, exists, ~, &, |, ->.")}
      controls={
        <>
          <Select
            label={tr("Fórmula de ejemplo")}
            value={presetIdx >= 0 ? String(presetIdx) : 'own'}
            options={[...PRESETS.map((p, i) => ({ value: String(i), label: tr(p.label) })), ...(presetIdx < 0 ? [{ value: 'own', label: tr("La tuya") }] : [])]}
            onChange={(v) => {
              if (v !== 'own') setSrc(PRESETS[Number(v)].src);
            }}
          />
          <Select
            label={tr("Grafo de partida")}
            value={gKey}
            options={[...(Object.keys(GRAPHS) as GKey[]).map((k) => ({ value: k, label: tr(GRAPHS[k].label) })), ...(gKey === 'custom' ? [{ value: 'custom' as const, label: tr("Dibujado por ti") }] : [])]}
            onChange={(k) => {
              if (k === 'custom') return;
              setGKey(k);
              setM(build(k));
              setPending(null);
            }}
          />
          <ControlGroup title={tr("Nodos")}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <Button onClick={() => setN(Math.max(1, M.n - 1))} disabled={M.n <= 1}>{""}{tr("Quitar nodo")}{""}</Button>
              <Button onClick={() => setN(Math.min(6, M.n + 1))} disabled={M.n >= 6}>{""}{tr("Añadir nodo")}{""}</Button>
              <Button
                onClick={() => {
                  setM({ n: M.n, E: M.E.map((r) => r.map(() => false)) });
                  setGKey('custom');
                }}
              >
                {""}{tr("Borrar aristas")}{"\n              "}</Button>
            </div>
          </ControlGroup>
          {fv.length > 0 && verdict !== null && (
            <ControlGroup title={tr("Valores de las variables libres")}>
              {fv.map((v) => (
                <Segmented
                  key={v}
                  label={`$${v}$`}
                  value={String(envFull[v])}
                  options={Array.from({ length: M.n }, (_, d) => ({ value: String(d), label: NODE_NAMES[d] }))}
                  onChange={(d) => setEnv((e) => ({ ...e, [v]: Number(d) }))}
                />
              ))}
            </ControlGroup>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={tr("Veredicto")} value={verdict === null ? tr("sin evaluar") : verdict ? tr("verdadera") : tr("falsa")} emphasis={verdict !== null} />
          <Readout label={tr("Variables libres")} value={parsed.ok ? (fv.length ? `{${fv.join(', ')}}` : tr("∅ (es una sentencia)")) : '...'} />
          <Readout label={tr("Profundidad de cuantificadores")} value={parsed.ok ? String(depth) : '...'} />
          <Readout label={tr("Átomos evaluados")} value={verdict === null ? '...' : String(atoms)} />
          <Readout label={tr("Asignaciones en el peor caso, $\\abs{D}^k$")} value={parsed.ok ? `${M.n}^{${depth}} = ${M.n ** depth}` : '\\dots'} tex />
          {parsed.ok && fv.length > 0 && verdict !== null && (
            <Callout tone="info">
              <RichText text={`${en ? 'Open formula: its value depends on the assignment. With' : 'Fórmula abierta: su valor depende de la asignación. Con'} ${fv.map((v) => `$${v} = \\mathsf{${NODE_NAMES[envFull[v]]}}$`).join(', ')} ${en ? 'it is' : 'es'} ${verdict ? tr("verdadera") : tr("falsa")}; ${en ? 'change values in the panel' : 'cambia los valores en el panel'}.`} />
            </Callout>
          )}
          {evalErr && (
            <Callout tone="warn">
              <RichText text={en ? translateError(evalErr) : evalErr} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <label style={{ display: 'block', font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem' }} htmlFor="fmc-input">
          {""}{tr("Fórmula (firma: relación binaria E e igualdad; los nodos, de a a f, son constantes)")}{"\n        "}</label>
        <input
          id="fmc-input"
          ref={input}
          value={src}
          onChange={(e) => setSrc(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            height: 40,
            padding: '0 0.65rem',
            borderRadius: 8,
            borderWidth: 1.5,
            borderStyle: 'solid',
            borderTopColor: inputBorder,
            borderRightColor: inputBorder,
            borderBottomColor: inputBorder,
            borderLeftColor: inputBorder,
            backgroundColor: 'var(--surface)',
            color: 'var(--ink)',
            fontSize: '1.02rem',
            fontFamily: 'var(--font-mono)',
          }}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '0.4rem 0 0.5rem' }}>
          {PALETTE.map((p) => (
            <button key={p.label} type="button" style={chip} onClick={() => insert(p.ins)} aria-label={`${en ? "insert" : "insertar"} ${p.label}`}>
              {p.label}
            </button>
          ))}
        </div>
        <div style={{ minHeight: 34, marginBottom: '0.35rem', overflowX: 'auto' }}>
          {parsed.ok ? (
            <span style={{ display: 'inline-flex', gap: '0.5rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
              <span style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)' }}>{""}{tr("Se lee")}{""}</span>
              <Tex>{toTex(parsed.f)}</Tex>
            </span>
          ) : (
            <span style={{ font: '0.85rem var(--font-sans)', color: 'var(--danger-ink)' }}>
              <code style={{ whiteSpace: 'pre' }}>{src.slice(0, parsed.pos)}</code>
              <span aria-hidden="true">▲ </span>
              {en ? translateError(parsed.error) : parsed.error}
            </span>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `${gW}px minmax(0, 1fr)`, gap: '0.5rem 1rem', alignItems: 'start' }}>
          <div style={{ display: 'flex', justifyContent: 'center', minWidth: 0 }}>
            <GraphView
              M={M}
              width={narrow ? gW : gW}
              height={gH}
              support={cert?.support}
              missing={cert?.missing}
              tags={tags}
              selected={pending}
              onNode={clickNode}
              ariaLabel={tr("Grafo editable: pulsa dos nodos para poner o quitar una arista")}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>{""}{tr("Certificado")}{""}</div>
            {cert && verdict !== null ? (
              <ul style={{ margin: 0, paddingLeft: '1.1rem', font: '0.86rem var(--font-sans)', color: 'var(--ink)', display: 'grid', gap: '0.2rem' }}>
                {cert.lines.map((l, i) => (
                  <li key={i} style={{ overflowX: 'auto' }}>
                    <RichText text={details(l)} />
                  </li>
                ))}
              </ul>
            ) : (
              <div style={{ font: '0.86rem var(--font-sans)', color: 'var(--ink-3)' }}>{""}{tr("Corrige la fórmula para evaluarla.")}{""}</div>
            )}
            {pending !== null && (
              <div style={{ marginTop: '0.5rem', font: '0.84rem var(--font-sans)', color: 'var(--accent)' }}>
                {""}{tr("Arista desde")}{" "}{NODE_NAMES[pending]}{""}{tr(": pulsa el nodo de destino.")}{"\n              "}</div>
            )}
          </div>
        </div>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: tr("arista que sostiene el veredicto"), color: 'var(--viz-3)', kind: 'line' },
              { label: tr("arista cuya ausencia lo decide"), color: 'var(--viz-8)', kind: 'dash' },
              { label: tr("etiqueta x, y, z...: nodo que toma esa variable (un color por variable)"), color: 'var(--viz-1)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
