import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Toggle, Button, Slider, Readout, Callout, RichText, ControlGroup, Segmented, useWidth, r2 } from '@/widgets/kit';
import {
  MATH_FONT,
  num,
  X,
  add,
  mul,
  neg,
  size,
  height,
  leaves,
  internals,
  evalE,
  showE,
  getAt,
  setAt,
  children,
  layoutExpr,
  usesNeg,
  type Expr,
  type Ctor,
} from './lib';

/*
  Interactivo 1 de m01-l07: constructores, recursión e inducción sobre un árbol.
  Pregunta: ¿qué significa demostrar algo «para todas las expresiones» y por qué basta un caso por constructor?
  El lector construye una expresión aplicando constructores a la subexpresión seleccionada y ve en cada nodo el valor
  de una función definida por recursión estructural. La capa de prueba colorea cada nodo según cumpla la propiedad,
  marca la hipótesis de inducción en los hijos del nodo seleccionado y comprueba el paso con números; la lista de casos
  señala en rojo el constructor cuyo paso no se sigue de la hipótesis.
*/

type Fn = 'tam' | 'alt' | 'val' | 'hojas';
type Prop = 'hojas' | 'altura' | 'signo';
type PresetKey = 'inicial' | 'peine' | 'equilibrado' | 'conmenos';

const PRESETS: Record<PresetKey, { label: string; e: Expr; neg: boolean }> = {
  inicial: { label: 'La del principio', e: add(mul(add(X, num(2)), num(3)), mul(X, X)), neg: false },
  peine: { label: 'Peine (todo a la izquierda)', e: add(add(add(add(X, num(1)), num(2)), num(3)), X), neg: false },
  equilibrado: { label: 'Equilibrado', e: mul(add(X, num(1)), add(num(2), X)), neg: false },
  conmenos: { label: 'Con un menos unario', e: add(mul(X, num(3)), neg(num(2))), neg: true },
};

const FN_LABEL: Record<Fn, string> = { tam: 'tamaño', alt: 'altura', val: 'valor', hojas: 'hojas' };
const PROP_LABEL: Record<Prop, string> = {
  hojas: 'hojas = internos + 1',
  altura: 'tam ≤ 2^(alt+1) − 1',
  signo: 'valor ≥ 0',
};
const PROP_TEX: Record<Prop, string> = {
  hojas: '$P(e)$: $\\operatorname{hojas}(e) = \\operatorname{int}(e) + 1$',
  altura: '$P(e)$: $\\operatorname{tam}(e) \\le 2^{\\operatorname{alt}(e) + 1} - 1$ (abajo, $h$ es la altura del nodo)',
  signo: '$P(e)$: $\\operatorname{val}(e) \\ge 0$ (con $x \\ge 0$)',
};

const CTOR_TEX: Record<Ctor, string> = { num: '$n$', var: '$x$', add: '$(a + b)$', mul: '$(a \\times b)$', neg: '$-a$' };

/** argumento general del caso de cada constructor: si el paso se sigue de la hipótesis y por qué */
const CASES: Record<Prop, Record<Ctor, { ok: boolean; tex: string }>> = {
  hojas: {
    num: { ok: true, tex: '$1 = 0 + 1$' },
    var: { ok: true, tex: '$1 = 0 + 1$' },
    add: { ok: true, tex: '$(\\operatorname{int} a + 1) + (\\operatorname{int} b + 1) = \\operatorname{int}(a + b) + 1$' },
    mul: { ok: true, tex: 'igual que $+$: el constructor tiene dos hijos y un nodo' },
    neg: { ok: false, tex: '$\\operatorname{hojas}(-a) = \\operatorname{int}(a) + 1 = \\operatorname{int}(-a)$: falta un $+1$' },
  },
  altura: {
    num: { ok: true, tex: '$1 \\le 2^{1} - 1$' },
    var: { ok: true, tex: '$1 \\le 2^{1} - 1$' },
    add: { ok: true, tex: '$1 + \\operatorname{tam} a + \\operatorname{tam} b \\le 1 + 2(2^{h} - 1) = 2^{h+1} - 1$' },
    mul: { ok: true, tex: 'igual que $+$' },
    neg: { ok: true, tex: '$1 + \\operatorname{tam} a \\le 2^{h} \\le 2^{h+1} - 1$' },
  },
  signo: {
    num: { ok: true, tex: '$n \\in \\N$' },
    var: { ok: true, tex: '$x \\ge 0$ por hipótesis' },
    add: { ok: true, tex: 'suma de dos números $\\ge 0$' },
    mul: { ok: true, tex: 'producto de dos números $\\ge 0$' },
    neg: { ok: false, tex: '$-\\operatorname{val}(a) \\le 0$: la hipótesis no da $\\ge 0$' },
  },
};

const MAX_LEAVES = 9;
const MAX_DEPTH = 5;

function holds(p: Prop, e: Expr, x: number): boolean {
  if (p === 'hojas') return leaves(e) === internals(e) + 1;
  if (p === 'altura') return size(e) <= 2 ** (height(e) + 1) - 1;
  return evalE(e, x) >= 0;
}

function fnValue(f: Fn, e: Expr, x: number): number {
  if (f === 'tam') return size(e);
  if (f === 'alt') return height(e);
  if (f === 'hojas') return leaves(e);
  return evalE(e, x);
}

const minus = (v: number) => (v < 0 ? `−${Math.abs(v)}` : String(v));

/** ecuación recursiva del nodo seleccionado, con los valores de sus hijos */
function recursionLine(f: Fn, e: Expr, x: number): string {
  const ch = children(e);
  const name = FN_LABEL[f];
  const v = fnValue(f, e, x);
  if (ch.length === 0) {
    if (f === 'val') return `${name}: caso base, vale ${minus(v)}`;
    return `${name}: caso base, vale ${v}`;
  }
  const vs = ch.map((c) => fnValue(f, c, x));
  if (f === 'tam') return `tamaño = 1 + ${vs.join(' + ')} = ${v}`;
  if (f === 'alt') return ch.length === 1 ? `altura = 1 + ${vs[0]} = ${v}` : `altura = 1 + máx(${vs.join(', ')}) = ${v}`;
  if (f === 'hojas') return ch.length === 1 ? `hojas = hojas del hijo = ${v}` : `hojas = ${vs.join(' + ')} = ${v}`;
  if (e.k === 'neg') return `valor = −(${minus(vs[0])}) = ${minus(v)}`;
  return `valor = ${minus(vs[0])} ${e.k === 'add' ? '+' : '×'} ${minus(vs[1])} = ${minus(v)}`;
}

/** el paso de la prueba en el nodo, con números */
function stepLine(p: Prop, e: Expr, x: number): string {
  const ch = children(e);
  if (p === 'hojas') {
    const L = leaves(e);
    const I = internals(e);
    if (ch.length === 0) return `hojas = 1, internos + 1 = 0 + 1 = 1`;
    if (ch.length === 1) return `hojas = ${leaves(ch[0])}, internos + 1 = (${internals(ch[0])} + 1) + 1 = ${I + 1}`;
    return `hojas = ${leaves(ch[0])} + ${leaves(ch[1])} = ${L}, internos + 1 = (${internals(ch[0])} + ${internals(ch[1])} + 1) + 1 = ${I + 1}`;
  }
  if (p === 'altura') {
    const h = height(e);
    return `tam = ${size(e)}, 2^(${h} + 1) − 1 = ${2 ** (h + 1) - 1}`;
  }
  return `valor = ${minus(evalE(e, x))}`;
}

const LEAF_LABEL = (e: Expr) => (e.k === 'num' ? String(e.v) : e.k === 'var' ? 'x' : e.k === 'add' ? '+' : e.k === 'mul' ? '×' : '−');
const CTOR_NAME: Record<Ctor, string> = { num: 'número', var: 'variable', add: 'suma', mul: 'producto', neg: 'menos unario' };

export default function DerivationTreeExplorer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const localize = (s: string) => !en ? s : s
    .replace(/abajo, \$h\$ es la altura del nodo/g, 'below, $h$ is the node height')
    .replace(/con \$x \\ge 0\$/g, 'with $x \\ge 0$')
    .replace(/igual que \$\+\$: el constructor tiene dos hijos y un nodo/g, 'as for $+$: the constructor has two children and one node')
    .replace(/igual que \$\+\$/g, 'as for $+$')
    .replace(/la hipótesis no da/g, 'the hypothesis does not imply')
    .replace(/falta un/g, 'missing a')
    .replace(/por hipótesis/g, 'by hypothesis')
    .replace(/suma de dos números/g, 'sum of two numbers')
    .replace(/producto de dos números/g, 'product of two numbers')
    .replace(/hojas del hijo/g, 'child leaves')
    .replace(/caso base, vale/g, 'base case, equals')
    .replace(/tamaño/g, 'size').replace(/altura/g, 'height').replace(/hojas/g, 'leaves')
    .replace(/internos/g, 'internal nodes').replace(/valor/g, 'value').replace(/máx/g, 'max').replace(/tam =/g, 'size =')
    .replace(/\\operatorname\{tam\}/g, '\\operatorname{size}').replace(/\\operatorname\{alt\}/g, '\\operatorname{height}');
  const [expr, setExpr] = useState<Expr>(PRESETS.inicial.e);
  const [history, setHistory] = useState<Expr[]>([]);
  const [preset, setPreset] = useState<PresetKey | 'custom'>('inicial');
  const [sel, setSel] = useState('a');
  const [fn, setFn] = useState<Fn>('tam');
  const [x, setX] = useState(2);
  const [proof, setProof] = useState(true);
  const [prop, setProp] = useState<Prop>('hojas');
  const [allowNeg, setAllowNeg] = useState(false);
  const [boxRef, W] = useWidth<HTMLDivElement>(560);

  const { nodes, nLeaves, depth } = useMemo(() => layoutExpr(expr), [expr]);
  const selE = getAt(expr, sel) ?? expr;
  const selPath = getAt(expr, sel) ? sel : '';

  const apply = (next: Expr, keepSel = true) => {
    setHistory((h) => [...h.slice(-30), expr]);
    setExpr(next);
    setPreset('custom');
    if (!keepSel) setSel('');
  };
  const wrap = (mk: (e: Expr) => Expr) => {
    const next = setAt(expr, selPath, mk(selE));
    apply(next);
  };
  const canGrowBin = nLeaves < MAX_LEAVES && depth < MAX_DEPTH + 1 && layoutExpr(setAt(expr, selPath, add(selE, num(1)))).depth <= MAX_DEPTH;
  const canGrowNeg = layoutExpr(setAt(expr, selPath, neg(selE))).depth <= MAX_DEPTH;

  // estado de la prueba en cada nodo y contraejemplo mínimo
  const ok = useMemo(() => new Map(nodes.map((n) => [n.path, holds(prop, n.e, x)])), [nodes, prop, x]);
  const counter = useMemo(() => {
    const bad = nodes.filter((n) => !ok.get(n.path));
    if (!bad.length) return null;
    return bad.reduce((m, n) => (size(n.e) < size(m.e) ? n : m), bad[0]);
  }, [nodes, ok]);
  const grammar: Ctor[] = allowNeg ? ['num', 'var', 'add', 'mul', 'neg'] : ['num', 'var', 'add', 'mul'];
  const failing = grammar.filter((c) => !CASES[prop][c].ok);

  // geometría del árbol
  const pad = 26;
  const usable = Math.max(200, W - 2 * pad);
  const spacing = Math.min(66, usable / Math.max(1, nLeaves));
  const treeW = Math.max(W, spacing * nLeaves + 2 * pad);
  const offsetX = (treeW - spacing * (nLeaves - 1)) / 2;
  const levelGap = W < 420 ? 50 : 58;
  const H = 40 + depth * levelGap + 46;
  const PX = (u: number) => r2(offsetX + u * spacing);
  const PY = (d: number) => r2(30 + d * levelGap);
  const R = spacing < 40 ? 13 : 16;
  const byPath = new Map(nodes.map((n) => [n.path, n]));
  const selChildren = new Set(children(selE).map((_, i) => selPath + (i === 0 ? 'a' : 'b')));
  const C_OK = 'var(--viz-3)';
  const C_BAD = 'var(--viz-8)';
  const C_HI = 'var(--viz-1)';

  const reset = () => {
    setExpr(PRESETS.inicial.e);
    setHistory([]);
    setPreset('inicial');
    setSel('a');
    setFn('tam');
    setX(2);
    setProof(true);
    setProp('hojas');
    setAllowNeg(false);
  };

  const stripNeg = (e: Expr): Expr => (e.k === 'neg' ? stripNeg(e.a) : e.k === 'add' || e.k === 'mul' ? { ...e, a: stripNeg(e.a), b: stripNeg(e.b) } : e);

  return (
    <Widget
      locale={locale}
      hint={en ? 'Select a node and apply constructors to it. Enable unary minus and see which proof case turns red.' : 'Pulsa un nodo para seleccionarlo y aplícale constructores. Activa el menos unario y mira qué caso de la prueba se pone en rojo.'}
      onReset={reset}
      controls={
        <>
          <Select
            label={en ? 'Examples' : 'Ejemplos'}
            value={preset}
            onChange={(p) => {
              if (p === 'custom') return;
              setExpr(PRESETS[p].e);
              setHistory([]);
              setPreset(p);
              setSel('');
              if (PRESETS[p].neg) setAllowNeg(true);
            }}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom' as const, label: en ? 'Custom' : 'Personalizada' }] : []),
              ...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ inicial: 'Initial example', peine: 'Comb (all to the left)', equilibrado: 'Balanced', conmenos: 'With unary minus' } as const)[k] : PRESETS[k].label })),
            ]}
          />
          <ControlGroup title={en ? 'Constructors on the selection' : 'Constructores sobre la selección'}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
              <Button onClick={() => wrap((e) => add(e, num(1)))} disabled={!canGrowBin} title={en ? 'Selection e becomes the left child of a sum' : 'La selección e pasa a ser el hijo izquierdo de una suma'}>
                <RichText text="$e \mapsto (e + 1)$" />
              </Button>
              <Button onClick={() => wrap((e) => mul(e, num(1)))} disabled={!canGrowBin} title={en ? 'Selection e becomes the left child of a product' : 'La selección e pasa a ser el hijo izquierdo de un producto'}>
                <RichText text="$e \mapsto (e \times 1)$" />
              </Button>
              {allowNeg && (
                <Button onClick={() => wrap((e) => neg(e))} disabled={!canGrowNeg} title={en ? 'Unary minus applied to the selection' : 'Menos unario aplicado a la selección'}>
                  <RichText text="$e \mapsto -e$" />
                </Button>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.35rem', alignItems: 'center' }}>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>{en ? 'Replace with' : 'Sustituir por'}</span>
              {[num(1), num(2), num(3), X].map((a) => (
                <Button key={showE(a)} onClick={() => apply(setAt(expr, selPath, a))} title={`${en ? 'Replace the selection with' : 'Sustituir la selección por'} ${showE(a)}`}>
                  <span style={{ font: `${a.k === 'var' ? 'italic ' : ''}1rem ${MATH_FONT}` }}>{showE(a)}</span>
                </Button>
              ))}
              <Button
                onClick={() => {
                  const h = history[history.length - 1];
                  if (!h) return;
                  setHistory(history.slice(0, -1));
                  setExpr(h);
                  setPreset('custom');
                }}
                disabled={history.length === 0}
              >
                {en ? 'Undo' : 'Deshacer'}
              </Button>
            </div>
          </ControlGroup>
          <Toggle
            label={en ? 'Allow constructor $-a$' : 'Permitir el constructor $-a$'}
            checked={allowNeg}
            onChange={(v) => {
              setAllowNeg(v);
              if (!v && usesNeg(expr)) {
                apply(stripNeg(expr), false);
              }
            }}
            color="var(--viz-8)"
          />
          <Segmented label={en ? 'Value at each node' : 'Valor en cada nodo'} value={fn} onChange={setFn} options={(Object.keys(FN_LABEL) as Fn[]).map((k) => ({ value: k, label: localize(FN_LABEL[k]) }))} />
          {fn === 'val' || (proof && prop === 'signo') ? <Slider label="$x$" value={x} min={0} max={4} step={1} onChange={setX} /> : null}
          <Toggle label={en ? 'Proof overlay' : 'Capa de prueba'} checked={proof} onChange={setProof} color={C_OK} />
          {proof && (
            <Select label={en ? 'Property to prove' : 'Propiedad que se demuestra'} value={prop} onChange={setProp} options={(Object.keys(PROP_LABEL) as Prop[]).map((k) => ({ value: k, label: en ? ({ hojas: 'leaves = internal nodes + 1', altura: 'size ≤ 2^(height+1) − 1', signo: 'value ≥ 0' } as const)[k] : PROP_LABEL[k] }))} />
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'size' : 'tamaño'} value={String(size(expr))} />
          <Readout label={en ? 'height' : 'altura'} value={String(height(expr))} />
          <Readout label={en ? 'leaves, internal nodes' : 'hojas, internos'} value={`${leaves(expr)}, ${internals(expr)}`} />
          <Readout label={`${en ? 'value with' : 'valor con'} x = ${x}`} value={minus(evalE(expr, x))} />
        </>
      }
    >
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', padding: '0 0.25rem', overflowX: 'auto' }}>
        <span style={{ font: `1.02rem ${MATH_FONT}`, color: 'var(--ink)', whiteSpace: 'nowrap' }}>{showE(expr)}</span>
      </div>
      <div ref={boxRef} style={{ width: '100%', overflowX: 'auto', marginTop: '0.2rem' }}>
        <svg width={treeW} height={H} role="img" aria-label={`${en ? 'Expression tree' : 'Árbol de la expresión'} ${showE(expr)}`} style={{ display: 'block' }}>
          {nodes.map((n) => {
            if (n.path === '') return null;
            const p = byPath.get(n.path.slice(0, -1))!;
            return <line key={`e${n.path}`} x1={PX(p.x)} y1={PY(p.depth)} x2={PX(n.x)} y2={PY(n.depth)} stroke="var(--ink-3)" strokeWidth={1.5} opacity={0.75} />;
          })}
          {nodes.map((n) => {
            const cx = PX(n.x);
            const cy = PY(n.depth);
            const isSel = n.path === selPath;
            const isHI = proof && selChildren.has(n.path);
            const good = ok.get(n.path);
            const c = proof ? (good ? C_OK : C_BAD) : 'var(--ink-3)';
            const leaf = n.e.k === 'num' || n.e.k === 'var';
            const v = fnValue(fn, n.e, x);
            const badge = minus(v);
            const bw = 9 + badge.length * 7;
            const act = () => setSel(n.path);
            return (
              <g
                key={`n${n.path}`}
                role="button"
                tabIndex={0}
                aria-label={`${en ? ({ num: 'number', var: 'variable', add: 'sum', mul: 'product', neg: 'unary minus' } as const)[n.e.k] : CTOR_NAME[n.e.k]} ${showE(n.e)}, ${localize(FN_LABEL[fn])} ${badge}${proof ? (good ? (en ? ', satisfies the property' : ', cumple la propiedad') : en ? ', does not satisfy the property' : ', no la cumple') : ''}`}
                onClick={act}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    act();
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                {isHI && <circle cx={cx} cy={cy} r={R + 6} fill="none" stroke={C_HI} strokeWidth={2} strokeDasharray="4 3" />}
                {isSel && <circle cx={cx} cy={cy} r={R + 6} fill="none" stroke="var(--ink)" strokeWidth={2.4} />}
                {leaf ? (
                  <rect x={r2(cx - R)} y={r2(cy - R)} width={2 * R} height={2 * R} rx={7} fill={`color-mix(in srgb, ${c} ${proof ? 22 : 10}%, var(--surface))`} stroke={c} strokeWidth={2} />
                ) : (
                  <circle cx={cx} cy={cy} r={R} fill={`color-mix(in srgb, ${c} ${proof ? 22 : 10}%, var(--surface))`} stroke={c} strokeWidth={2} />
                )}
                <text x={cx} y={r2(cy + 6)} textAnchor="middle" style={{ font: `${n.e.k === 'var' ? 'italic ' : ''}${R > 14 ? 18 : 16}px ${MATH_FONT}`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {LEAF_LABEL(n.e)}
                </text>
                <g transform={`translate(${r2(cx + R * 0.55)}, ${r2(cy + R * 0.55)})`} style={{ pointerEvents: 'none' }}>
                  <rect x={0} y={0} width={bw} height={15} rx={4} fill="var(--surface-3)" stroke="var(--line-strong)" strokeWidth={0.8} />
                  <text x={r2(bw / 2)} y={11} textAnchor="middle" style={{ font: '650 10.5px var(--font-mono)', fill: 'var(--ink)' }}>
                    {badge}
                  </text>
                </g>
                {isHI && (
                  <text x={r2(cx - R - 4)} y={r2(cy - R - 2)} textAnchor="end" style={{ font: '700 10.5px var(--font-sans)', fill: C_HI, pointerEvents: 'none' }}>
                    {en ? 'IH' : 'HI'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', padding: '0.2rem 0.25rem 0' }}>
        <div>
          <strong style={{ color: 'var(--ink)' }}>{en ? 'Selection' : 'Selección'}</strong> ({en ? ({ num: 'number', var: 'variable', add: 'sum', mul: 'product', neg: 'unary minus' } as const)[selE.k] : CTOR_NAME[selE.k]}): <span style={{ font: `1rem ${MATH_FONT}`, color: 'var(--ink)' }}>{showE(selE)}</span>
        </div>
        <div>
          <strong style={{ color: 'var(--ink)' }}>{en ? 'Recursion' : 'Recursión'}</strong>: {localize(recursionLine(fn, selE, x))}
        </div>
        {proof && (
          <div>
            <strong style={{ color: 'var(--ink)' }}>{en ? 'Step' : 'Paso'}</strong>:{' '}
            {children(selE).length > 0 && (
              <span style={{ color: C_HI }}>
                {en ? 'IH in' : 'HI en'} {children(selE).length === 1 ? (en ? 'the child' : 'el hijo') : en ? 'the children' : 'los hijos'}{' '}
                {children(selE)
                  .map((c) => (holds(prop, c, x) ? '✓' : '✗'))
                  .join(' ')}
                {' · '}
              </span>
            )}
            {localize(stepLine(prop, selE, x))}{' '}
            <strong style={{ color: holds(prop, selE, x) ? 'var(--success-ink)' : 'var(--danger-ink)' }}>{holds(prop, selE, x) ? '✓' : '✗'}</strong>
          </div>
        )}
      </div>
      {proof && (
        <div style={{ marginTop: '0.6rem', border: '1px solid var(--line)', borderRadius: 10, padding: '0.55rem 0.65rem', background: 'var(--surface-2)' }}>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)', marginBottom: '0.35rem' }}>
            <RichText text={en ? `Proof by structural induction of ${localize(PROP_TEX[prop])}: one case per constructor.` : `Prueba por inducción estructural de ${PROP_TEX[prop]}: un caso por constructor.`} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 4.6rem) minmax(0, 1fr)', gap: '0.25rem 0.6rem', fontSize: 'var(--text-sm)', alignItems: 'baseline' }}>
            {grammar.map((c) => {
              const cs = CASES[prop][c];
              const col = cs.ok ? 'var(--success-ink)' : 'var(--danger-ink)';
              return [
                <div key={`${c}-k`} style={{ color: col, fontWeight: 650, whiteSpace: 'nowrap' }}>
                  {cs.ok ? '✓' : '✗'} <RichText text={CTOR_TEX[c]} />
                </div>,
                <div key={`${c}-v`} style={{ color: cs.ok ? 'var(--ink-2)' : 'var(--danger-ink)', minWidth: 0, overflowWrap: 'anywhere' }}>
                  <RichText text={localize(cs.tex)} />
                </div>,
              ];
            })}
          </div>
          <div style={{ marginTop: '0.5rem' }}>
            {failing.length === 0 ? (
              <Callout tone="good">
                <RichText text={en ? `All cases hold, so $P(e)$ holds for **every** expression in this grammar, not only for the ${size(expr)} subexpressions in the tree.` : `Todos los casos se cumplen, así que $P(e)$ vale para **toda** expresión de esta gramática, no solo para las ${size(expr)} subexpresiones del árbol.`} />
              </Callout>
            ) : (
              <Callout tone="warn">
                <RichText
                  text={
                    en ? (counter
                      ? `The case ${CTOR_TEX[failing[0]]} does not follow from the hypothesis, and here is a counterexample: $${showE(counter.e).replace(/−/g, '-').replace(/×/g, '\\times ')}$ does not satisfy $P$.`
                      : `The case ${CTOR_TEX[failing[0]]} does not follow from the hypothesis. Apply that constructor to build a counterexample.`) : counter
                      ? `El caso ${CTOR_TEX[failing[0]]} no se sigue de la hipótesis, y aquí hay un contraejemplo: $${showE(counter.e).replace(/−/g, '-').replace(/×/g, '\\times ')}$ no cumple $P$.`
                      : `El caso ${CTOR_TEX[failing[0]]} no se sigue de la hipótesis. Aplica ese constructor para fabricar un contraejemplo.`
                  }
                />
              </Callout>
            )}
          </div>
        </div>
      )}
    </Widget>
  );
}
