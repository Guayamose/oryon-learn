import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Segmented, Slider, Readout, LiveTex, Callout, RichText, ControlGroup, Tex, useWidth, VIZ } from '@/widgets/kit';
import { seqOf, msetOf, psetOf, enumerate, big, num, px, type Series, type Piece } from './lib';

/*
  Interactivo 1 de m01-l13: construir una función generatriz por piezas.
  Pregunta: ¿cómo se traduce «qué piezas hay y cómo se combinan» en una función generatriz, y por qué sus
  coeficientes cuentan exactamente los objetos?
  El lector elige las piezas (tallas 1..8, con 0 a 3 variantes de color por talla, o una familia infinita: todas,
  impares, pares) y el constructor que las combina (sucesión, multiconjunto o conjunto). Ve la fórmula A(x) de las
  piezas, la de la clase C(x), la sucesión de coeficientes y, para la talla n elegida, todos los objetos dibujados como
  tiras de n casillas. El recuento por fuerza bruta coincide siempre con [x^n] C(x).
*/

type Cons = 'SEQ' | 'MSET' | 'SET';
type Pattern = 'custom' | 'all' | 'odd' | 'even';
const MAXK = 8;
const NCOEF = 24;
const NMAX = 12;

interface Preset {
  label: string;
  cons: Cons;
  pattern: Pattern;
  kinds?: number[];
  n: number;
}
const K = (m: Record<number, number>) => Array.from({ length: MAXK + 1 }, (_, k) => m[k] ?? 0);
const PRESETS: Record<string, Preset> = {
  fib: { label: 'Fibonacci: casillas y dominós en fila', cons: 'SEQ', pattern: 'custom', kinds: K({ 1: 1, 2: 1 }), n: 5 },
  trib: { label: 'Piezas de 1, 2 y 3 en fila', cons: 'SEQ', pattern: 'custom', kinds: K({ 1: 1, 2: 1, 3: 1 }), n: 5 },
  words: { label: 'Palabras binarias', cons: 'SEQ', pattern: 'custom', kinds: K({ 1: 2 }), n: 4 },
  comp: { label: 'Composiciones de n', cons: 'SEQ', pattern: 'all', n: 5 },
  coins: { label: 'Cambio con monedas de 1, 2 y 5', cons: 'MSET', pattern: 'custom', kinds: K({ 1: 1, 2: 1, 5: 1 }), n: 8 },
  part: { label: 'Particiones de n', cons: 'MSET', pattern: 'all', n: 6 },
  dist: { label: 'Particiones en partes distintas', cons: 'SET', pattern: 'all', n: 8 },
  odd: { label: 'Particiones en partes impares', cons: 'MSET', pattern: 'odd', n: 8 },
};
type PresetKey = keyof typeof PRESETS;

const CONS_LABEL: Record<Cons, string> = { SEQ: 'Sucesión', MSET: 'Multiconjunto', SET: 'Conjunto' };
const LETTERS = ['a', 'b', 'c'];

function kindsFor(pattern: Pattern, custom: number[], N: number): number[] {
  return Array.from({ length: N + 1 }, (_, k) => {
    if (k === 0) return 0;
    if (pattern === 'all') return 1;
    if (pattern === 'odd') return k % 2 === 1 ? 1 : 0;
    if (pattern === 'even') return k % 2 === 0 ? 1 : 0;
    return k <= MAXK ? custom[k] : 0;
  });
}

const xk = (k: number) => (k === 1 ? 'x' : `x^{${k}}`);

function texA(pattern: Pattern, kinds: number[]): string {
  if (pattern === 'all') return String.raw`\frac{x}{1-x} = x + x^2 + x^3 + \cdots`;
  if (pattern === 'odd') return String.raw`\frac{x}{1-x^2} = x + x^3 + x^5 + \cdots`;
  if (pattern === 'even') return String.raw`\frac{x^2}{1-x^2} = x^2 + x^4 + \cdots`;
  const terms = kinds.map((a, k) => (k > 0 && a > 0 ? `${a > 1 ? a : ''}${xk(k)}` : '')).filter(Boolean);
  return terms.length ? terms.join(' + ') : '0';
}

function texC(cons: Cons, pattern: Pattern, kinds: number[]): string {
  if (pattern !== 'custom') {
    const fam = pattern === 'all' ? 'k' : pattern === 'odd' ? '2k-1' : '2k';
    if (cons === 'SEQ') {
      if (pattern === 'all') return String.raw`\frac{1}{1 - \frac{x}{1-x}} = \frac{1-x}{1-2x}`;
      if (pattern === 'odd') return String.raw`\frac{1}{1 - \frac{x}{1-x^2}} = \frac{1-x^2}{1-x-x^2}`;
      return String.raw`\frac{1}{1 - \frac{x^2}{1-x^2}} = \frac{1-x^2}{1-2x^2}`;
    }
    if (cons === 'MSET') return String.raw`\prod_{k\ge 1} \frac{1}{1 - x^{${fam}}}`;
    return String.raw`\prod_{k\ge 1} \left(1 + x^{${fam}}\right)`;
  }
  const used = kinds.map((a, k) => ({ a, k })).filter(({ a, k }) => k > 0 && a > 0);
  if (!used.length) return '1';
  if (cons === 'SEQ') return String.raw`\frac{1}{1 - ${used.map(({ a, k }) => `${a > 1 ? a : ''}${xk(k)}`).join(' - ')}}`;
  if (cons === 'MSET') return String.raw`\frac{1}{${used.map(({ a, k }) => `(1 - ${xk(k)})${a > 1 ? `^{${a}}` : ''}`).join('')}}`;
  return used.map(({ a, k }) => `(1 + ${xk(k)})${a > 1 ? `^{${a}}` : ''}`).join('');
}

/** A(x) en un real 0 < x < 1 (para buscar la raíz de A(ρ) = 1). */
function evalA(pattern: Pattern, kinds: number[], x: number): number {
  if (pattern === 'all') return x / (1 - x);
  if (pattern === 'odd') return x / (1 - x * x);
  if (pattern === 'even') return (x * x) / (1 - x * x);
  return kinds.reduce((s, a, k) => s + a * x ** k, 0);
}

/** Sucesiones conocidas para nombrar lo que el lector ha construido. */
function recognize(c: Series): string | null {
  const v = c.slice(0, 16).map(Number);
  const eq = (f: (n: number) => number) => v.every((x, n) => x === f(n));
  const fib = [1, 1];
  for (let i = 2; i < 16; i++) fib.push(fib[i - 1] + fib[i - 2]);
  const p = [1, 1, 2, 3, 5, 7, 11, 15, 22, 30, 42, 56, 77, 101, 135, 176];
  const q = [1, 1, 1, 2, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 27];
  if (eq((n) => fib[n])) return 'Fibonacci: $c_n = F_{n+1}$';
  if (eq((n) => (n === 0 ? 1 : 2 ** (n - 1)))) return 'Potencias de 2: $c_n = 2^{n-1}$ para $n \\ge 1$.';
  for (let m = 2; m <= 6; m++) if (eq((n) => m ** n)) return `Potencias: $c_n = ${m}^n$, las palabras de longitud $n$ sobre ${m} letras.`;
  if (eq((n) => p[n])) return 'Particiones de enteros: $c_n = p(n)$';
  if (eq((n) => q[n])) return 'Particiones en partes distintas, que coinciden con las de partes impares (teorema de Euler).';
  if (eq((n) => n + 1)) return 'Sucesión $n + 1$.';
  return null;
}

export default function GfBuilder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('fib');
  const [cons, setCons] = useState<Cons>('SEQ');
  const [pattern, setPattern] = useState<Pattern>('custom');
  const [custom, setCustom] = useState<number[]>(PRESETS.fib.kinds!);
  const [n, setN] = useState(5);
  const [ref, width] = useWidth<HTMLDivElement>(560, 240);

  const apply = (k: PresetKey) => {
    const p = PRESETS[k];
    setPreset(k);
    setCons(p.cons);
    setPattern(p.pattern);
    if (p.kinds) setCustom(p.kinds);
    setN(p.n);
  };

  const kinds = useMemo(() => kindsFor(pattern, custom, NCOEF), [pattern, custom]);
  const coeffs = useMemo(() => {
    const a: Series = kinds.map((x) => BigInt(x));
    return cons === 'SEQ' ? seqOf(a, NCOEF) : cons === 'MSET' ? msetOf(a, NCOEF) : psetOf(a, NCOEF);
  }, [kinds, cons]);
  const LIMIT = 400;
  const objs = useMemo(() => enumerate(cons, kinds.slice(0, n + 1), n, LIMIT), [cons, kinds, n]);
  const cn = coeffs[n];
  const enumOk = objs.length < LIMIT ? BigInt(objs.length) === cn : true;
  const emptyPieces = kinds.every((a) => a === 0);

  // crecimiento: cociente de coeficientes y, para SEQ, 1/ρ con A(ρ) = 1
  const ratio = coeffs[NCOEF - 1] > 0n ? Number(coeffs[NCOEF]) / Number(coeffs[NCOEF - 1]) : NaN;
  const rho = useMemo(() => {
    if (cons !== 'SEQ' || emptyPieces) return null;
    let lo = 0;
    let hi = 0.999999;
    if (evalA(pattern, custom, hi) < 1) return null;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      if (evalA(pattern, custom, mid) < 1) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }, [cons, pattern, custom, emptyPieces]);

  const recurrence = useMemo(() => {
    if (cons !== 'SEQ' || pattern !== 'custom' || emptyPieces) return null;
    const terms = custom.map((a, k) => (k > 0 && a > 0 ? `${a > 1 ? a : ''}c_{n-${k}}` : '')).filter(Boolean);
    return `c_n = ${terms.join(' + ')}`;
  }, [cons, pattern, custom, emptyPieces]);

  const knownEs = recognize(coeffs);
  const known = en && knownEs ? knownEs.replace('Potencias de 2:', 'Powers of 2:').replace('Potencias:', 'Powers:').replace(' para ', ' for ').replace('las palabras de longitud $n$ sobre', 'the words of length $n$ over').replace(' letras.', ' letters.').replace('Particiones de enteros:', 'Integer partitions:').replace('Particiones en partes distintas, que coinciden con las de partes impares (teorema de Euler).', 'Partitions into distinct parts, equinumerous with partitions into odd parts (Euler’s theorem).').replace('Sucesión', 'Sequence') : knownEs;

  // geometría de las tiras
  const SHOW = 60;
  const shown = objs.slice(0, SHOW);
  const cell = Math.max(12, Math.min(34, Math.floor((width - 8) / Math.max(4, n + 1))));
  const stripW = Math.max(1, n) * cell;
  const gapX = 14;
  const cols = Math.max(1, Math.floor((width + gapX) / (stripW + gapX)));
  const rowH = cell + 8;
  const rows = Math.ceil(shown.length / cols);
  const svgH = Math.max(rowH, rows * rowH);
  const svgW = Math.min(width, cols * (stripW + gapX) - gapX);

  const cycleKind = (k: number) => {
    // si estaba elegida una familia (todas, impares, pares), se parte de lo que se ve en los botones
    const base = pattern === 'custom' ? custom : kinds.slice(0, MAXK + 1);
    setPattern('custom');
    setCustom(base.map((a, i) => (i === k ? (a + 1) % 4 : a)));
  };

  const pieceFill = (p: Piece) => VIZ(Math.min(8, p.size));

  return (
    <Widget
      locale={locale}
      onReset={() => apply(preset)}
      hint={en ? 'Choose the pieces and how they combine; select a size to change its number of variants. Each strip is an object of size $n$.' : 'Elige las piezas y cómo se combinan; pulsa una talla para cambiar cuántas variantes tiene. Cada tira es un objeto de talla $n$.'}
      controls={
        <>
          <Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ fib: 'Fibonacci: squares and dominoes in a row', trib: 'Pieces of 1, 2 and 3 in a row', words: 'Binary words', comp: 'Compositions of n', coins: 'Change with coins of 1, 2 and 5', part: 'Partitions of n', dist: 'Partitions into distinct parts', odd: 'Partitions into odd parts' } as Record<string, string>)[k] ?? PRESETS[k].label : PRESETS[k].label }))} onChange={apply} />
          <Segmented
            label="Constructor"
            value={cons}
            options={(['SEQ', 'MSET', 'SET'] as Cons[]).map((c) => ({ value: c, label: en ? ({ SEQ: 'Sequence', MSET: 'Multiset', SET: 'Set' } as const)[c] : CONS_LABEL[c] }))}
            onChange={setCons}
          />
          <Segmented
            label={en ? 'Pieces' : 'Piezas'}
            value={pattern}
            options={[
              { value: 'custom', label: en ? 'Custom' : 'A medida' },
              { value: 'all', label: en ? 'All' : 'Todas' },
              { value: 'odd', label: en ? 'Odd' : 'Impares' },
              { value: 'even', label: en ? 'Even' : 'Pares' },
            ]}
            onChange={(p: Pattern) => setPattern(p)}
          />
          <ControlGroup title={en ? 'Variants per size (select to change)' : 'Variantes por talla (pulsa para cambiar)'}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.3rem' }}>
              {Array.from({ length: MAXK }, (_, i) => i + 1).map((k) => {
                const a = pattern === 'custom' ? custom[k] : kinds[k];
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => cycleKind(k)}
                    aria-label={`${en ? 'size' : 'talla'} ${k}: ${a} ${en ? 'variants' : 'variantes'}`}
                    style={{
                      minWidth: 0,
                      padding: '0.25rem 0.1rem',
                      borderRadius: 6,
                      border: `1.5px solid ${a > 0 ? VIZ(k) : 'var(--line)'}`,
                      background: a > 0 ? `color-mix(in srgb, ${VIZ(k)} 16%, transparent)` : 'transparent',
                      color: a > 0 ? 'var(--ink)' : 'var(--ink-3)',
                      font: '600 0.78rem var(--font-sans)',
                      cursor: 'pointer',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {k}
                    <span style={{ fontWeight: 400, opacity: 0.85 }}>{` ×${a}`}</span>
                  </button>
                );
              })}
            </div>
          </ControlGroup>
          <Slider label={en ? 'Listed size $n$' : 'Talla $n$ que se lista'} value={n} min={0} max={NMAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`A(x) = ${texA(pattern, kinds)}`} caption={en ? 'pieces, counted by size' : 'las piezas, contadas por talla'} />
          <LiveTex tex={`C(x) = ${texC(cons, pattern, kinds)}`} caption={en ? `${({ SEQ: 'sequence', MSET: 'multiset', SET: 'set' } as const)[cons]} of pieces` : `${CONS_LABEL[cons].toLowerCase()} de piezas`} />
          {recurrence && <Readout label={en ? 'Recurrence' : 'Recurrencia'} value={recurrence} tex />}
          <Readout label={`$[x^{${n}}]\\,C(x)$`} value={big(cn)} emphasis />
          <Readout label={en ? 'Enumerated objects' : 'Objetos enumerados'} value={objs.length >= LIMIT ? `${LIMIT}+ (${en ? 'list truncated' : 'se corta la lista'})` : `${objs.length} ${enumOk ? '✓' : '✗'}`} />
          <Readout label={`$c_{${NCOEF}}/c_{${NCOEF - 1}}$`} value={Number.isFinite(ratio) ? num(ratio, 4) : en ? 'n/a' : 'n/d'} />
          {rho !== null && <Readout label={en ? '$1/\\rho$, with $A(\\rho) = 1$' : '$1/\\rho$, con $A(\\rho) = 1$'} value={num(1 / rho, 4)} />}
          {known && (
            <Callout tone="good">
              <RichText text={known} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.4rem 0.1rem' }}>
        <RichText text={en ? `The ${big(cn)} objects of size $n = ${n}$${objs.length > SHOW ? ` (showing ${SHOW})` : ''}` : `Los ${big(cn)} objetos de talla $n = ${n}$${objs.length > SHOW ? ` (se muestran ${SHOW})` : ''}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, minHeight: 60 }}>
        {emptyPieces ? (
          <div style={{ color: 'var(--ink-3)', font: '0.85rem var(--font-sans)', padding: '0.5rem 0' }}>{en ? 'Without pieces only the empty object, of size 0, exists.' : 'Sin piezas solo existe el objeto vacío, de talla 0.'}</div>
        ) : n === 0 ? (
          <div style={{ color: 'var(--ink-2)', font: '0.85rem var(--font-sans)', padding: '0.5rem 0' }}>
            <RichText text={en ? 'Size 0: the only object is the empty one (no pieces), so $c_0 = 1$.' : 'Talla 0: el único objeto es el vacío (ninguna pieza), y por eso $c_0 = 1$.'} />
          </div>
        ) : (
          <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label={en ? `Objects of size ${n}` : `Objetos de talla ${n}`} style={{ display: 'block', maxWidth: '100%' }}>
            {shown.map((obj, idx) => {
              const r = Math.floor(idx / cols);
              const c = idx % cols;
              const x0 = c * (stripW + gapX);
              const y0 = r * rowH + 2;
              let pos = 0;
              return (
                <g key={idx}>
                  {obj.map((p, j) => {
                    const x = x0 + pos * cell;
                    pos += p.size;
                    const multi = kinds[p.size] > 1;
                    const solid = p.color === 0;
                    const fill = pieceFill(p);
                    return (
                      <g key={j}>
                        <rect
                          x={px(x + 1)}
                          y={px(y0)}
                          width={px(p.size * cell - 2)}
                          height={px(cell - 2)}
                          rx={3}
                          fill={fill}
                          fillOpacity={solid ? 0.88 : p.color === 1 ? 0.3 : 0.08}
                          stroke={fill}
                          strokeWidth={solid ? 0 : 1.5}
                          strokeDasharray={p.color === 2 ? '3 2' : undefined}
                        />
                        {cell >= 15 && (
                          <text
                            x={px(x + (p.size * cell) / 2)}
                            y={px(y0 + cell / 2)}
                            textAnchor="middle"
                            dominantBaseline="central"
                            style={{ font: `600 ${Math.min(12, cell * 0.5)}px var(--font-sans)`, fill: solid ? 'var(--viz-surface)' : 'var(--ink)', pointerEvents: 'none' }}
                          >
                            {`${p.size}${multi ? LETTERS[p.color] : ''}`}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <div style={{ marginTop: '0.75rem' }}>
        <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.1rem' }}>
          <RichText text={en ? 'Coefficients $c_n = [x^n]\\,C(x)$ (select one to list its objects)' : 'Coeficientes $c_n = [x^n]\\,C(x)$ (pulsa uno para listar sus objetos)'} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(3.4rem, 1fr))', gap: '0.25rem' }}>
          {coeffs.slice(0, 16).map((c, k) => {
            const active = k === n;
            const clickable = k <= NMAX;
            return (
              <button
                key={k}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && setN(k)}
                style={{
                  minWidth: 0,
                  padding: '0.2rem 0.15rem',
                  borderRadius: 6,
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
                  background: active ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'var(--viz-surface)',
                  color: 'var(--ink)',
                  cursor: clickable ? 'pointer' : 'default',
                  textAlign: 'center',
                  font: '0.72rem var(--font-sans)',
                  fontVariantNumeric: 'tabular-nums',
                  overflow: 'hidden',
                }}
              >
                <span style={{ display: 'block', color: 'var(--ink-3)', fontSize: '0.66rem' }}>
                  <Tex>{`c_{${k}}`}</Tex>
                </span>
                <span style={{ fontWeight: 600 }}>{big(c)}</span>
              </button>
            );
          })}
        </div>
      </div>
      <GrowthChart coeffs={coeffs} n={n} rho={rho} width={width} locale={locale} />
    </Widget>
  );
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10 = (k: number) => (k === 0 ? '1' : k === 1 ? '10' : `10${String(k).split('').map((d) => SUP[d]).join('')}`);

/** log10 c_n frente a n: una recta es crecimiento exponencial; una curva que se dobla, subexponencial. */
function GrowthChart({ coeffs, n, rho, width, locale }: { coeffs: Series; n: number; rho: number | null; width: number; locale: Locale }) {
  const en = locale === 'en';
  const W = Math.max(240, width);
  const H = 132;
  const m = { l: 34, r: 8, t: 10, b: 20 };
  const N = coeffs.length - 1;
  const L = coeffs.map((c) => (c > 0n ? Math.log10(Number(c)) : null));
  const top = Math.max(1, ...L.map((v) => v ?? 0));
  const step = top > 12 ? 4 : top > 6 ? 2 : 1;
  const yMax = Math.ceil(top / step) * step;
  const bw = (W - m.l - m.r) / (N + 1);
  const X = (k: number) => m.l + (k + 0.5) * bw;
  const Y = (v: number) => m.t + (1 - v / yMax) * (H - m.t - m.b);
  const slope = rho ? Math.log10(1 / rho) : null;
  const anchor = L[N];
  return (
    <div style={{ marginTop: '0.75rem', minWidth: 0 }}>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.1rem' }}>
        <RichText text={en ? `Growth: $c_n$ on a logarithmic scale through $n = ${N}$${slope !== null ? '; the dashed line has slope $\\log_{10}(1/\\rho)$' : ''}` : `Crecimiento: $c_n$ en escala logarítmica hasta $n = ${N}$${slope !== null ? '; la recta discontinua tiene pendiente $\\log_{10}(1/\\rho)$' : ''}`} />
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Coefficients on a logarithmic scale' : 'Coeficientes en escala logarítmica'}>
        {Array.from({ length: yMax / step + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={px(Y(v))} y2={px(Y(v))} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={m.l - 6} y={px(Y(v))} textAnchor="end" dominantBaseline="central" style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text, var(--ink-3))' }}>
              {pow10(v)}
            </text>
          </g>
        ))}
        {L.map((v, k) =>
          v === null ? null : (
            <rect
              key={k}
              x={px(X(k) - bw * 0.36)}
              y={px(Y(v))}
              width={px(bw * 0.72)}
              height={px(Math.max(1, Y(0) - Y(v)))}
              rx={1.5}
              fill={k === n ? 'var(--accent)' : 'var(--viz-1)'}
              fillOpacity={k === n ? 0.95 : 0.4}
            />
          ),
        )}
        {slope !== null && anchor !== null && (
          <line
            x1={px(X(Math.max(0, N - anchor / slope)))}
            y1={px(Y(anchor - slope * (N - Math.max(0, N - anchor / slope))))}
            x2={px(X(N))}
            y2={px(Y(anchor))}
            stroke="var(--ink)"
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
        )}
        {[0, 6, 12, 18, 24].filter((k) => k <= N).map((k) => (
          <text key={`x${k}`} x={px(X(k))} y={H - 5} textAnchor="middle" style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text, var(--ink-3))' }}>
            {k}
          </text>
        ))}
      </svg>
    </div>
  );
}
