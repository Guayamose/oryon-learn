import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Widget, Segmented, Button, Slider, Readout, Legend, RichText, Player, useStepper, ControlGroup, useWidth, r2 } from '@/widgets/kit';
import {
  SORTED_ARRAY as A,
  X_MAX,
  CORRECT,
  simulate,
  verdictOf,
  invariantParts,
  expectedIndex,
  type BsKind,
  type BsVariant,
  type Verdict,
} from './lib';

/*
  Interactivo 1 de m08-l02: el invariante de la búsqueda binaria.
  Pregunta: ¿qué decisiones del bucle son las que hacen correcta la búsqueda?
  El lector ve [lo, hi) sobre un array con centinelas, arrastra lo y hi, cambia el punto medio, la condición y las
  dos asignaciones, y comprueba en cada paso el invariante a[lo-1] < x <= a[hi]. Una tira con el veredicto para
  todos los valores de x muestra de un vistazo qué variantes fallan y cómo.
*/

const N = A.length;
const COL_LEFT = 'var(--viz-1)';
const COL_RIGHT = 'var(--viz-2)';
const COL_OK = 'var(--viz-3)';
const COL_BAD = 'var(--viz-8)';
const COL_LOOP = 'var(--viz-4)';
const COL_OOB = 'var(--viz-7)';

const VERDICT_COLOR: Record<Verdict, string> = { ok: COL_OK, wrong: COL_BAD, loop: COL_LOOP, oob: COL_OOB };
const VERDICT_MARK: Record<Verdict, string> = { ok: '✓', wrong: '✗', loop: '∞', oob: '!' };
const VERDICT_TEXT: Record<Verdict, string> = {
  ok: 'devuelve el índice correcto',
  wrong: 'devuelve un índice incorrecto',
  loop: 'no termina (el estado se repite)',
  oob: 'lee fuera del array',
};

const PRESETS: { label: string; v: BsVariant }[] = [
  { label: 'Correcta', v: CORRECT },
  { label: 'Bucle infinito', v: { mid: 'floor', cond: 'lt', right: 'mid', left: 'mid' } },
  { label: 'Se salta la respuesta', v: { mid: 'floor', cond: 'lt', right: 'mid1', left: 'midm1' } },
  { label: 'Punto medio por exceso', v: { mid: 'ceil', cond: 'lt', right: 'mid1', left: 'mid' } },
  { label: 'Condición ≤', v: { mid: 'floor', cond: 'le', right: 'mid1', left: 'mid' } },
];

const sameVariant = (p: BsVariant, q: BsVariant) => p.mid === q.mid && p.cond === q.cond && p.right === q.right && p.left === q.left;

const idxText = (i: number) => (i < 0 ? '−∞' : i >= N ? '+∞' : String(A[i]));
const minus = (s: string) => s.replace(/-/g, '−');

export default function BinarySearchInvariant({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const verdictEn: Record<Verdict, string> = { ok: 'returns the correct index', wrong: 'returns an incorrect index', loop: 'does not terminate (state repeats)', oob: 'reads outside the array' };
  const [x, setX] = useState(8);
  const [kind, setKind] = useState<BsKind>('lower');
  const [v, setV] = useState<BsVariant>(CORRECT);
  const [lo0, setLo0] = useState(0);
  const [hi0, setHi0] = useState(N);
  const [boxRef, w] = useWidth<HTMLDivElement>(640, 280);
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<'lo' | 'hi' | null>(null);

  const run = useMemo(() => simulate(A, x, kind, v, lo0, hi0), [x, kind, v, lo0, hi0]);
  const stepper = useStepper(run.states.length, { interval: 900 });
  const key = `${x}|${kind}|${v.mid}|${v.cond}|${v.right}|${v.left}|${lo0}|${hi0}`;
  const { reset: stepperReset } = stepper;
  useEffect(() => {
    stepperReset();
  }, [key, stepperReset]);

  const s = Math.min(stepper.step, run.states.length - 1);
  const st = run.states[s];
  const stp = run.steps[s];
  const isLast = s === run.states.length - 1;
  const inv = invariantParts(A, x, kind, st.lo, st.hi);
  const expected = expectedIndex(A, x, kind);
  const verdict: Verdict = run.end === 'oob' ? 'oob' : run.end === 'loop' || run.end === 'cap' ? 'loop' : run.result === expected ? 'ok' : 'wrong';

  const verdicts = useMemo(() => Array.from({ length: X_MAX + 1 }, (_, xx) => verdictOf(A, xx, kind, v, lo0, hi0)), [kind, v, lo0, hi0]);
  const nBad = verdicts.filter((q) => q !== 'ok').length;

  /* geometría */
  const cols = N + 2;
  const pad = 8;
  const cw = (w - 2 * pad) / cols;
  const cellX = (i: number) => r2(pad + (Math.max(-1, Math.min(N, i)) + 1) * cw);
  const cx = (i: number) => r2(cellX(i) + cw / 2);
  const yTop = 34;
  const ch = 40;
  const yBot = yTop + ch;
  const H = yBot + 64;
  const fs = cw < 24 ? 9.5 : cw < 32 ? 11 : 12.5;

  const idxFromEvent = (e: PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * w;
    const c = Math.floor((px - pad) / cw);
    return Math.max(0, Math.min(N, c - 1));
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const i = idxFromEvent(e);
    if (drag === 'lo') setLo0(i);
    else setHi0(i);
  };
  const keyMove = (which: 'lo' | 'hi') => (e: KeyboardEvent<SVGGElement>) => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    if (which === 'lo') setLo0(Math.max(0, Math.min(N, lo0 + d)));
    else setHi0(Math.max(0, Math.min(N, hi0 + d)));
  };

  const cell = (i: number) => {
    const left = i < st.lo;
    const right = i >= st.hi;
    const tint = left ? COL_LEFT : right ? COL_RIGHT : null;
    const sentinel = i < 0 || i >= N;
    return { tint, sentinel };
  };

  const reset = () => {
    setX(8);
    setKind('lower');
    setV(CORRECT);
    setLo0(0);
    setHi0(N);
  };

  const cmpSym = kind === 'lower' ? '<' : '≤';
  const nonCmp = kind === 'lower' ? '≥' : '>';
  const invText = kind === 'lower' ? (en ? 'lo ≤ hi and a[lo−1] < x ≤ a[hi]' : 'lo ≤ hi y a[lo−1] < x ≤ a[hi]') : (en ? 'lo ≤ hi and a[lo−1] ≤ x < a[hi]' : 'lo ≤ hi y a[lo−1] ≤ x < a[hi]');
  const lt = (idx: number) => idxText(idx);
  const invNumbers = kind === 'lower'
    ? `a[${st.lo - 1}] = ${lt(st.lo - 1)} < ${x} ≤ a[${st.hi}] = ${lt(st.hi)}`
    : `a[${st.lo - 1}] = ${lt(st.lo - 1)} ≤ ${x} < a[${st.hi}] = ${lt(st.hi)}`;

  let stepText = '';
  if (stp) {
    const asg = stp.goRight ? (v.right === 'mid1' ? `lo = ${stp.mid} + 1 = ${stp.mid + 1}` : `lo = ${stp.mid}`) : v.left === 'mid' ? `hi = ${stp.mid}` : `hi = ${stp.mid} − 1 = ${stp.mid - 1}`;
    stepText = `mid = ${stp.mid}, a[${stp.mid}] = ${stp.value} ${stp.goRight ? cmpSym : nonCmp} ${x}, ${en ? 'then' : 'luego'} ${asg}`;
  }
  let endText = '';
  if (isLast) {
    if (run.end === 'oob') endText = en ? `Reads a[${run.badMid}] outside the array: the program fails.` : `Lee a[${run.badMid}], fuera del array: el programa falla.`;
    else if (run.end === 'loop' || run.end === 'cap') endText = en ? `State (lo, hi) = (${st.lo}, ${st.hi}) repeats: the loop does not terminate.` : `El estado (lo, hi) = (${st.lo}, ${st.hi}) se repite: el bucle no termina.`;
    else endText = en ? `The loop ends with lo = ${st.lo}. ${run.result === expected ? 'It is' : 'But'} ${kind === 'lower' ? 'lower_bound' : 'upper_bound'}(${x}) = ${expected}.` : `El bucle termina con lo = ${st.lo}. ${run.result === expected ? `Es ${kind === 'lower' ? 'lower_bound' : 'upper_bound'}(${x}) = ${expected}.` : `Pero ${kind === 'lower' ? 'lower_bound' : 'upper_bound'}(${x}) = ${expected}.`}`;
  }
  const maxIter = Math.floor(Math.log2(N)) + 1;

  const boxTone = !inv.ok ? COL_BAD : COL_OK;
  const arrowPoly = (xc: number, y: number, up: boolean) =>
    up ? `${r2(xc - 7)},${r2(y + 9)} ${r2(xc + 7)},${r2(y + 9)} ${r2(xc)},${r2(y - 1)}` : `${r2(xc - 7)},${r2(y - 9)} ${r2(xc + 7)},${r2(y - 9)} ${r2(xc)},${r2(y + 1)}`;

  return (
    <Widget
      layout="side"
      ariaLabel={en ? "Binary search with an invariant" : "Búsqueda binaria con invariante"}
      hint={en ? "Drag the lo and hi arrows to change the initial state, and choose other loop variants: the strip below shows which $x$ values break each one." : "Arrastra las flechas lo y hi para cambiar el estado inicial, y elige otras variantes del bucle: la tira de abajo dice qué valores de $x$ rompen cada una."}
      onReset={reset}
      controls={
        <>
          <Slider label={en ? "Search value $x$" : "Valor buscado $x$"} value={x} min={0} max={X_MAX} step={1} onChange={setX} format={(q) => String(q)} />
          <Segmented
            label={en ? "Search" : "Búsqueda"}
            value={kind}
            onChange={(q) => setKind(q as BsKind)}
            options={[
              { value: 'lower', label: 'lower_bound' },
              { value: 'upper', label: 'upper_bound' },
            ]}
          />
          <ControlGroup title={en ? "Loop variants" : "Variantes del bucle"}>
            <Segmented label={en ? "Midpoint" : "Punto medio"} value={v.mid} onChange={(q) => setV({ ...v, mid: q as BsVariant['mid'] })} options={[{ value: 'floor', label: en ? 'floor' : 'suelo' }, { value: 'ceil', label: en ? 'ceiling' : 'techo' }]} />
            <Segmented label={en ? "While" : "Mientras"} value={v.cond} onChange={(q) => setV({ ...v, cond: q as BsVariant['cond'] })} options={[{ value: 'lt', label: '`lo < hi`' }, { value: 'le', label: '`lo <= hi`' }]} />
            <Segmented label={en ? "If moving right" : "Si va a la derecha"} value={v.right} onChange={(q) => setV({ ...v, right: q as BsVariant['right'] })} options={[{ value: 'mid1', label: '`lo = mid + 1`' }, { value: 'mid', label: '`lo = mid`' }]} />
            <Segmented label={en ? "Otherwise" : "Si no"} value={v.left} onChange={(q) => setV({ ...v, left: q as BsVariant['left'] })} options={[{ value: 'mid', label: '`hi = mid`' }, { value: 'midm1', label: '`hi = mid - 1`' }]} />
          </ControlGroup>
          <ControlGroup title={en ? "Famous variants" : "Variantes famosas"}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {PRESETS.map((p, i) => (
                <Button key={p.label} variant={sameVariant(p.v, v) ? 'primary' : 'default'} onClick={() => setV(p.v)}>
                  {en ? ['Correct', 'Infinite loop', 'Skips the answer', 'Ceiling midpoint', 'Condition ≤'][i] : p.label}
                </Button>
              ))}
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "State" : "Estado"} value={`lo = ${st.lo}, hi = ${st.hi}`} emphasis />
          <Readout label={en ? "Iterations" : "Iteraciones"} value={`${run.steps.length} (${en ? 'maximum' : 'máximo'} ${maxIter})`} />
          <Readout label={en ? "Returns" : "Devuelve"} value={run.end === 'done' ? String(run.result) : run.end === 'oob' ? 'error' : (en ? 'does not terminate' : 'no termina')} color={VERDICT_COLOR[verdict]} />
          <Readout label={en ? "Expected" : "Esperado"} value={String(expected)} />
          <Readout label={en ? "Failing $x$ values" : "Valores de $x$ que fallan"} value={`${nBad} ${en ? 'of' : 'de'} ${X_MAX + 1}`} color={nBad ? COL_BAD : COL_OK} />
        </>
      }
    >
      <div ref={boxRef} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${H}`}
          width="100%"
          height={H}
          style={{ display: 'block', touchAction: drag ? 'none' : 'pan-y', userSelect: 'none' }}
          onPointerMove={onMove}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
          role="img"
          aria-label={en ? `Sorted array with lo = ${st.lo} and hi = ${st.hi}` : `Array ordenado con lo = ${st.lo} y hi = ${st.hi}`}
        >
          {/* celdas */}
          {Array.from({ length: cols }, (_, c) => c - 1).map((i) => {
            const { tint, sentinel } = cell(i);
            const isInvL = i === st.lo - 1;
            const isInvR = i === st.hi;
            const isMid = stp && i === stp.mid;
            return (
              <g key={i}>
                <rect
                  x={cellX(i) + 1}
                  y={yTop}
                  width={r2(cw - 2)}
                  height={ch}
                  rx={4}
                  fill={tint ? `color-mix(in srgb, ${tint} 24%, var(--surface-2))` : 'var(--surface)'}
                  stroke={tint ? `color-mix(in srgb, ${tint} 55%, transparent)` : 'var(--line-strong)'}
                  strokeWidth={1}
                  strokeDasharray={sentinel ? '3 2' : undefined}
                />
                <text x={cx(i)} y={yTop + ch / 2 + fs * 0.35} textAnchor="middle" fontSize={fs} fontFamily="var(--font-mono)" fill={sentinel ? 'var(--ink-3)' : 'var(--ink)'} fontWeight={sentinel ? 400 : 600}>
                  {minus(idxText(i))}
                </text>
                <text x={cx(i)} y={yTop + ch + 11} textAnchor="middle" fontSize={cw < 24 ? 8 : 9.5} fontFamily="var(--font-mono)" fill="var(--ink-3)">
                  {i < 0 || i >= N ? '' : i}
                </text>
                {(isInvL || isInvR) && (
                  <rect
                    x={cellX(i) - 0.5}
                    y={yTop - 1.5}
                    width={r2(cw + 1)}
                    height={ch + 3}
                    rx={5}
                    fill="none"
                    stroke={(isInvL ? inv.leftOk : inv.rightOk) ? COL_OK : COL_BAD}
                    strokeWidth={2.4}
                  />
                )}
                {isMid && <rect x={cellX(i) + 3} y={yTop + 3} width={r2(cw - 6)} height={ch - 6} rx={3} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="4 2" />}
              </g>
            );
          })}
          <text x={pad} y={11} fontSize={10.5} fill="var(--ink-3)">
            {kind === 'lower' ? (en ? 'green: a[lo−1] < x and x ≤ a[hi]' : 'verde: a[lo−1] < x y x ≤ a[hi]') : (en ? 'green: a[lo−1] ≤ x and x < a[hi]' : 'verde: a[lo−1] ≤ x y x < a[hi]')}
          </text>

          {/* hi: arriba */}
          <g
            role="slider"
            tabIndex={0}
            aria-label="hi"
            aria-valuemin={0}
            aria-valuemax={N}
            aria-valuenow={st.hi}
            onKeyDown={keyMove('hi')}
            onPointerDown={(e) => {
              svgRef.current?.setPointerCapture(e.pointerId);
              setDrag('hi');
            }}
            style={{ cursor: 'ew-resize', outline: 'none' }}
          >
            <rect x={cx(st.hi) - 18} y={yTop - 26} width={36} height={25} fill="transparent" />
            <polygon points={arrowPoly(cx(st.hi), yTop - 3, false)} fill={COL_RIGHT} stroke="var(--surface)" strokeWidth={1} />
            <text x={cx(st.hi)} y={yTop - 22} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={COL_RIGHT} stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
              hi
            </text>
          </g>
          {/* lo: abajo */}
          <g
            role="slider"
            tabIndex={0}
            aria-label="lo"
            aria-valuemin={0}
            aria-valuemax={N}
            aria-valuenow={st.lo}
            onKeyDown={keyMove('lo')}
            onPointerDown={(e) => {
              svgRef.current?.setPointerCapture(e.pointerId);
              setDrag('lo');
            }}
            style={{ cursor: 'ew-resize', outline: 'none' }}
          >
            <rect x={cx(st.lo) - 18} y={yBot + 14} width={36} height={26} fill="transparent" />
            <polygon points={arrowPoly(cx(st.lo), yBot + 26, true)} fill={COL_LEFT} stroke="var(--surface)" strokeWidth={1} />
            <text x={cx(st.lo)} y={yBot + 46} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={COL_LEFT} stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
              lo
            </text>
          </g>
          {/* mid */}
          {stp && (
            <g>
              <text x={cx(stp.mid)} y={yBot + 46} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="var(--accent)" dy={stp.mid === st.lo ? 0 : 0} transform={stp.mid === st.lo ? `translate(0 12)` : undefined} stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
                mid
              </text>
            </g>
          )}
        </svg>

        {/* panel del invariante */}
        <div
          style={{
            margin: '0.15rem 0 0.55rem',
            padding: '0.5rem 0.7rem',
            borderRadius: 8,
            border: `1.5px solid color-mix(in srgb, ${boxTone} 60%, transparent)`,
            background: `color-mix(in srgb, ${boxTone} 12%, var(--surface-2))`,
            fontSize: 'var(--text-sm)',
            lineHeight: 1.45,
            transition: 'background var(--dur-2), border-color var(--dur-2)',
          }}
        >
          <div style={{ fontWeight: 650, color: inv.ok ? 'var(--success-ink)' : 'var(--danger-ink)' }}>
            {inv.ok ? (en ? 'Invariant: ' : 'Invariante: ') : (en ? 'Invariant violated: ' : 'Invariante violado: ')}
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{invText}</span>
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>{minus(invNumbers)}</div>
          {stp && <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>{minus(stepText)}</div>}
          {isLast && <div style={{ marginTop: 2, fontWeight: 600, color: verdict === 'ok' ? 'var(--success-ink)' : 'var(--danger-ink)' }}>{endText}</div>}
        </div>

        <Player stepper={stepper} label={(q) => `${q} / ${run.states.length - 1}`} />

        {/* tira de veredictos */}
        <div style={{ marginTop: '0.7rem' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 4 }}>
            <RichText text={en ? `Verdict of this variant for each $x$ (select one to try it): ${nBad === 0 ? 'correct for all' : `${nBad} of ${X_MAX + 1} fail`}` : `Veredicto de esta variante para cada $x$ (toca uno para probarlo): ${nBad === 0 ? 'correcta con todos' : `${nBad} de ${X_MAX + 1} fallan`}`} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${X_MAX + 1}, minmax(0, 1fr))`, gap: 2 }}>
            {verdicts.map((q, xx) => (
              <button
                key={xx}
                type="button"
                onClick={() => setX(xx)}
                aria-label={`x = ${xx}: ${en ? verdictEn[q] : VERDICT_TEXT[q]}`}
                title={`x = ${xx}: ${en ? verdictEn[q] : VERDICT_TEXT[q]}`}
                style={{
                  minWidth: 0,
                  height: 24,
                  padding: 0,
                  border: xx === x ? '2px solid var(--ink)' : '1px solid transparent',
                  borderRadius: 4,
                  cursor: 'pointer',
                  background: `color-mix(in srgb, ${VERDICT_COLOR[q]} 70%, var(--surface))`,
                  color: 'var(--ink-inverse)',
                  fontSize: 11,
                  fontWeight: 700,
                  lineHeight: 1,
                }}
              >
                {cw > 22 ? VERDICT_MARK[q] : ''}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${X_MAX + 1}, minmax(0, 1fr))`, gap: 2, marginTop: 2 }}>
            {verdicts.map((_, xx) => (
              <span key={xx} style={{ fontSize: 8.5, textAlign: 'center', color: xx === x ? 'var(--ink)' : 'var(--ink-3)', fontFamily: 'var(--font-mono)', fontWeight: xx === x ? 700 : 400 }}>
                {xx % 5 === 0 || xx === x ? xx : ''}
              </span>
            ))}
          </div>
          <Legend
            items={[
              { label: en ? 'correct' : 'correcto', color: COL_OK, kind: 'dot' },
              { label: en ? 'wrong index' : 'índice erróneo', color: COL_BAD, kind: 'dot' },
              { label: en ? 'infinite loop' : 'bucle infinito', color: COL_LOOP, kind: 'dot' },
              { label: en ? 'outside array' : 'fuera del array', color: COL_OOB, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
