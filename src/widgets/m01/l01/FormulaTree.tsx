import type { Locale } from '@/lib/i18n';
import { english, translateParseError } from './translations';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Select, Toggle, Button, Readout, Callout, RichText, ControlGroup, Player, useStepper, useWidth } from '@/widgets/kit';
import { parse, show, tex, evalF, varsOf, valuations, postorder, getAt, size, height, fmtVal, OPNAME, SYM, C_TRUE, C_FALSE, MATH_FONT, r2, type F, type Valuation } from './lib';

/*
  Interactivo 1 de m01-l01: la fórmula como árbol que se evalúa de abajo arriba.
  Pregunta: ¿qué significa una fórmula y de dónde sale su valor?
  El lector escribe una fórmula (o elige una), ve su árbol sintáctico y conmuta el valor de las hojas: los valores
  suben nodo a nodo hasta la raíz, y se iluminan los nodos que cambian. Con «leer sin precedencia» el mismo texto
  produce otro árbol, y el widget busca la valoración en la que los dos árboles discrepan.
*/

type PresetKey = 'prec' | 'chain' | 'demorgan' | 'peirce' | 'linear' | 'exfalso';
const PRESETS: Record<PresetKey, { label: string; src: string; v: Valuation }> = {
  prec: { label: 'Precedencia de ∧ sobre ∨', src: '¬p ∨ q ∧ r', v: { p: false, q: true, r: false } },
  chain: { label: 'Condicionales encadenados', src: 'p → q → r', v: { p: false, q: true, r: false } },
  demorgan: { label: 'Ley de De Morgan', src: '¬(p ∧ q) ↔ ¬p ∨ ¬q', v: { p: true, q: false } },
  peirce: { label: 'Ley de Peirce', src: '((p → q) → p) → p', v: { p: false, q: true } },
  linear: { label: 'Uno implica al otro', src: '(p → q) ∨ (q → p)', v: { p: true, q: false } },
  exfalso: { label: 'De lo falso, cualquier cosa', src: 'p ∧ ¬p → q', v: { p: true, q: false } },
};

const SYMBOLS: [string, string][] = [
  ['¬', 'negación'],
  ['∧', 'y'],
  ['∨', 'o'],
  ['→', 'condicional'],
  ['↔', 'bicondicional'],
  ['(', 'abrir paréntesis'],
  [')', 'cerrar paréntesis'],
];

interface Node {
  path: string;
  f: F;
  x: number; // en unidades de hoja
  depth: number;
}

function layout(f: F): { nodes: Node[]; leaves: number } {
  const nodes: Node[] = [];
  let leaf = 0;
  const go = (g: F, path: string, depth: number): number => {
    let x: number;
    if (g.k === 'var' || g.k === 'const') x = leaf++;
    else if (g.k === 'not') x = go(g.a, path + 'a', depth + 1);
    else {
      const xa = go(g.a, path + 'a', depth + 1);
      const xb = go(g.b, path + 'b', depth + 1);
      x = (xa + xb) / 2;
    }
    nodes.push({ path, f: g, x, depth });
    return x;
  };
  go(f, '', 0);
  return { nodes, leaves: leaf };
}

const nodeSym = (f: F) => (f.k === 'var' ? f.name : f.k === 'const' ? (f.v ? '⊤' : '⊥') : f.k === 'not' ? '¬' : SYM[f.k]);

export default function FormulaTree({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [preset, setPreset] = useState<PresetKey>('prec');
  const [src, setSrc] = useState(PRESETS.prec.src);
  const [val, setVal] = useState<Valuation>(PRESETS.prec.v);
  const [flat, setFlat] = useState(false);
  const [sel, setSel] = useState('');
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const [boxRef, W] = useWidth<HTMLDivElement>(560);

  const parsed = useMemo(() => parse(src, flat), [src, flat]);
  const parsedStd = useMemo(() => parse(src, false), [src]);
  const parsedFlat = useMemo(() => parse(src, true), [src]);
  // última fórmula correcta: el árbol no desaparece mientras se escribe
  const lastGood = useRef<F>(parsed.ok ? parsed.f : parse(PRESETS.prec.src).ok ? (parse(PRESETS.prec.src) as { f: F }).f : ({ k: 'var', name: 'p' } as F));
  if (parsed.ok) lastGood.current = parsed.f;
  const f = lastGood.current;

  const vars = useMemo(() => varsOf(f), [f]);
  const { nodes, leaves } = useMemo(() => layout(f), [f]);
  const order = useMemo(() => postorder(f).filter((p) => {
    const g = getAt(f, p)!;
    return g.k !== 'var' && g.k !== 'const';
  }), [f]);
  const stepper = useStepper(order.length + 1, { interval: 650, startAtEnd: true });
  const revealed = new Set(order.slice(0, stepper.step));
  const values = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const n of nodes) m.set(n.path, evalF(n.f, val));
    return m;
  }, [nodes, val]);

  // al cambiar de fórmula, vuelve a mostrar todos los valores y selecciona la raíz
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(order.length);
    setSel('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);

  useEffect(() => {
    if (flash.size === 0) return;
    const id = window.setTimeout(() => setFlash(new Set()), 1100);
    return () => window.clearTimeout(id);
  }, [flash]);

  const toggleVar = (x: string) => {
    const next = { ...val, [x]: !val[x] };
    const changed = new Set<string>();
    for (const n of nodes) if (evalF(n.f, next) !== evalF(n.f, val)) changed.add(n.path);
    setVal(next);
    setFlash(changed);
  };

  const choose = (k: PresetKey) => {
    setPreset(k);
    setSrc(PRESETS[k].src);
    setVal({ ...PRESETS[k].v });
    setFlat(false);
  };

  const reset = () => choose('prec');

  const insert = (s: string) => {
    const el = inputRef.current;
    const a = el?.selectionStart ?? src.length;
    const b = el?.selectionEnd ?? src.length;
    const next = src.slice(0, a) + s + src.slice(b);
    setSrc(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(a + s.length, a + s.length);
    });
  };

  // comparación de las dos lecturas del mismo texto
  const compare = useMemo(() => {
    if (!parsedStd.ok || !parsedFlat.ok) return null;
    const vs = varsOf(parsedStd.f, parsedFlat.f);
    if (vs.length > 12) return null;
    const witness = valuations(vs).find((v) => evalF(parsedStd.f, v) !== evalF(parsedFlat.f, v));
    return { std: parsedStd.f, flat: parsedFlat.f, vars: vs, witness };
  }, [parsedStd, parsedFlat]);

  // tautología, contradicción o contingente (si hay pocas variables)
  const kind = useMemo(() => {
    if (vars.length > 12) return null;
    const rows = valuations(vars);
    const t = rows.filter((v) => evalF(f, v)).length;
    return { t, n: rows.length };
  }, [f, vars]);

  // geometría
  const PAD = 30;
  const DY = 62;
  const span = Math.max(1, leaves - 1);
  const sp = Math.max(40, Math.min(120, (W - 2 * PAD) / span));
  const treeW = Math.max(W, sp * span + 2 * PAD);
  const off = (treeW - sp * span) / 2;
  const X = (x: number) => r2(off + x * sp);
  const Y = (d: number) => r2(28 + d * DY);
  const H = Y(height(f)) + 34;
  const byPath = new Map(nodes.map((n) => [n.path, n]));
  // la selección puede apuntar a un nodo que ya no existe (se acaba de cambiar la fórmula): se vuelve a la raíz
  const selPath = byPath.has(sel) ? sel : '';
  const selNode = getAt(f, selPath) ?? f;
  const selVal = values.get(selPath);
  const rootVal = values.get('')!;
  const rootShown = stepper.step >= order.length;

  const colorOf = (path: string) => (values.get(path) ? C_TRUE : C_FALSE);
  const known = (path: string) => {
    const g = byPath.get(path)!.f;
    return g.k === 'var' || g.k === 'const' || revealed.has(path);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Toca una hoja (o usa los interruptores) para cambiar su valor y mira qué nodos cambian. Toca un nodo interno para ver su subfórmula.")}
      controls={
        <>
          <Select label={tr("Fórmula de ejemplo")} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: tr(PRESETS[k].label) }))} onChange={choose} />
          <ControlGroup title={tr("Valoración")}>
            {vars.length <= 8 ? (
              vars.map((x) => <Toggle key={x} label={`$${x.length > 1 ? `\\mathit{${x}}` : x} = ${val[x] ? 1 : 0}$`} checked={!!val[x]} onChange={() => toggleVar(x)} color={C_TRUE} />)
            ) : (
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>{""}{tr("Toca las hojas del árbol.")}{""}</span>
            )}
          </ControlGroup>
          <Toggle label={tr("Leer sin precedencia, de izquierda a derecha")} checked={flat} onChange={setFlat} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Conectiva principal")} value={f.k === 'var' || f.k === 'const' ? tr("ninguna (es atómica)") : `${nodeSym(f)}  (${tr(OPNAME[f.k])})`} />
          <Readout label={tr("Valor de la fórmula")} value={rootShown ? (rootVal ? tr("1 (verdadera)") : tr("0 (falsa)")) : '?'} color={rootShown ? colorOf('') : undefined} emphasis />
          <Readout label={tr("Subfórmulas (nodos) y altura")} value={`${size(f)} ${en ? 'and' : 'y'} ${height(f)}`} />
          {kind && <Readout label={tr("Filas de la tabla en que vale 1")} value={`${kind.t} ${en ? 'of' : 'de'} ${kind.n}`} />}
          {kind && kind.t === kind.n && (
            <Callout tone="good">
              <RichText text={tr("Vale 1 en **todas** las valoraciones: es una tautología. Cambia las hojas como quieras: la raíz no se mueve.")} />
            </Callout>
          )}
          {flat && compare && (
            compare.witness ? (
              <Callout tone="warn">
                <RichText text={en ? `The two readings are different and **not** equivalent. Standard: $${tex(compare.std)}$. Without precedence: $${tex(compare.flat, true)}$. They differ at ${fmtVal(compare.vars, compare.witness)}.` : `Las dos lecturas son fórmulas distintas y **no** equivalentes. Estándar: $${tex(compare.std)}$. Sin precedencia: $${tex(compare.flat, true)}$. Discrepan en ${fmtVal(compare.vars, compare.witness)}.`} />
              </Callout>
            ) : (
              <Callout tone="info">
                <RichText text={`${en ? 'Here the two readings' : 'Aquí las dos lecturas'} ${show(compare.std, true) === show(compare.flat, true) ? tr("dan el mismo árbol") : tr("dan árboles distintos pero equivalentes")}.`} />
              </Callout>
            )
          )}
          {flat && compare?.witness && (
            <Button
              onClick={() => {
                const w = compare.witness!;
                setVal({ ...val, ...w });
              }}
            >
              {""}{tr("Ir a esa valoración")}{"\n            "}</Button>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.4rem' }}>
        <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)' }} htmlFor="m01l01-formula">
          {""}{tr("Fórmula (admite ¬ ∧ ∨ → ↔, o bien ~ & | -> <->)")}{"\n        "}</label>
        <input
          id="m01l01-formula"
          ref={inputRef}
          value={src}
          onChange={(e) => setSrc(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            font: `1.05rem ${MATH_FONT}`,
            padding: '0.45rem 0.6rem',
            borderRadius: 8,
            border: `1.5px solid ${parsed.ok ? 'var(--line-strong)' : 'var(--danger-ink)'}`,
            background: 'var(--surface)',
            color: 'var(--ink)',
          }}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
          {SYMBOLS.map(([s, name]) => (
            <button
              key={s}
              type="button"
              aria-label={`${en ? 'Insert' : 'Insertar'} ${tr(name)}`}
              onClick={() => insert(s)}
              style={{ font: `1rem ${MATH_FONT}`, minWidth: 34, height: 30, borderRadius: 6, border: '1px solid var(--line-strong)', background: 'var(--surface-2)', color: 'var(--ink)', cursor: 'pointer' }}
            >
              {s}
            </button>
          ))}
        </div>
        <div style={{ minHeight: '1.3rem', fontSize: 'var(--text-sm)', color: parsed.ok ? 'var(--ink-2)' : 'var(--danger-ink)' }}>
          {parsed.ok ? (
            <RichText text={`${en ? 'With all parentheses' : 'Con todos los paréntesis'}: $${tex(f, true)}$`} />
          ) : (
            <span>
              {""}{tr("Error en la posición")}{" "}{parsed.error.pos + 1}: {en ? translateParseError(parsed.error.message) : parsed.error.message}{""}{tr(". Se muestra el último árbol correcto.")}{"\n            "}</span>
          )}
        </div>
      </div>
      <div ref={boxRef} style={{ width: '100%', overflowX: 'auto', marginTop: '0.25rem' }}>
        <svg width={treeW} height={H} role="img" aria-label={`${en ? 'Syntax tree of' : 'Árbol sintáctico de'} ${show(f)}`} style={{ display: 'block', opacity: parsed.ok ? 1 : 0.55 }}>
          {/* aristas */}
          {nodes.map((n) => {
            if (n.path === '') return null;
            const parent = byPath.get(n.path.slice(0, -1))!;
            const k = known(n.path);
            return (
              <line
                key={`e${n.path}`}
                x1={X(parent.x)}
                y1={Y(parent.depth)}
                x2={X(n.x)}
                y2={Y(n.depth)}
                stroke={k ? colorOf(n.path) : 'var(--ink-3)'}
                strokeWidth={k ? 2.4 : 1.4}
                strokeDasharray={k ? undefined : '4 3'}
                opacity={k ? 0.85 : 0.6}
              />
            );
          })}
          {/* nodos */}
          {nodes.map((n) => {
            const g = n.f;
            const leaf = g.k === 'var' || g.k === 'const';
            const k = known(n.path);
            const c = k ? colorOf(n.path) : 'var(--ink-3)';
            const x = X(n.x);
            const y = Y(n.depth);
            const label = nodeSym(g);
            const isSel = n.path === selPath;
            const w = leaf ? Math.max(30, 12 + label.length * 9.5) : 34;
            const onAct = () => {
              if (g.k === 'var') toggleVar(g.name);
              setSel(n.path);
            };
            return (
              <g
                key={`n${n.path}`}
                role="button"
                tabIndex={0}
                aria-label={`${tr(OPNAME[g.k])} ${label}${k ? `, ${en ? 'value' : 'vale'} ${values.get(n.path) ? 1 : 0}` : ''}`}
                onClick={onAct}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onAct();
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={leaf ? r2(w / 2 + 6) : 25}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={3}
                  opacity={flash.has(n.path) ? 0.8 : 0}
                  style={{ transition: 'opacity 600ms ease-out' }}
                />
                {leaf ? (
                  <rect x={r2(x - w / 2)} y={y - 15} width={r2(w)} height={30} rx={8} fill={`color-mix(in srgb, ${c} 24%, var(--surface))`} stroke={isSel ? 'var(--ink)' : c} strokeWidth={isSel ? 2.6 : 2} />
                ) : (
                  <circle cx={x} cy={y} r={n.path === '' ? 19 : 17} fill={`color-mix(in srgb, ${c} ${k ? 22 : 6}%, var(--surface))`} stroke={isSel ? 'var(--ink)' : c} strokeWidth={isSel ? 2.8 : n.path === '' ? 2.6 : 2} strokeDasharray={k ? undefined : '4 3'} />
                )}
                <text x={x} y={y + 6} textAnchor="middle" style={{ font: `${leaf && g.k === 'var' ? 'italic ' : ''}${leaf ? 17 : 19}px ${MATH_FONT}`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {label}
                </text>
                <g transform={`translate(${r2(x + (leaf ? w / 2 : 17) + 2)}, ${y - 16})`} style={{ pointerEvents: 'none' }}>
                  <rect x={-1} y={-8} width={15} height={15} rx={4} fill={k ? c : 'var(--surface-3)'} />
                  <text x={6.5} y={3.5} textAnchor="middle" style={{ font: '700 10.5px var(--font-mono)', fill: k ? 'var(--surface)' : 'var(--ink-2)' }}>
                    {k ? (values.get(n.path) ? '1' : '0') : '?'}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem', margin: '0.35rem 0.2rem 0', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
        {[
          { c: C_TRUE, t: tr("vale 1") },
          { c: C_FALSE, t: tr("vale 0") },
          { c: 'var(--accent)', t: tr("acaba de cambiar") },
        ].map((l) => (
          <span key={l.t}>
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: l.c, marginRight: 5, verticalAlign: '-1px' }} />
            {l.t}
          </span>
        ))}
      </div>
      <div style={{ marginTop: '0.5rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', minHeight: '1.4rem' }}>
        <RichText
          text={
            known(selPath)
              ? `${en ? 'Selected subformula' : 'Subfórmula seleccionada'}: $${tex(selNode)}$, ${en ? 'with value' : 'que vale'} **${selVal ? 1 : 0}**${selNode.k === 'var' || selNode.k === 'const' ? '.' : (en ? ': calculated only from its children’s values.' : ': se calcula solo con los valores de sus hijos.')}`
              : `${en ? 'Selected subformula' : 'Subfórmula seleccionada'}: $${tex(selNode)}$, ${en ? 'not yet evaluated' : 'aún sin evaluar'}.`
          }
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player locale={locale}
          stepper={stepper}
          label={(s) => (s >= order.length ? tr("evaluada entera") : s === 0 ? tr("solo las hojas") : `${en ? 'node' : 'nodo'} ${s} ${en ? 'of' : 'de'} ${order.length}`)}
        />
      </div>
    </Widget>
  );
}
