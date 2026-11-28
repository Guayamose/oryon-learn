import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Select, Readout, Callout, RichText, Player, useStepper, rng, Legend } from '@/widgets/kit';
import { TensorGrid, gridSize, type CellLook } from './TensorGrid';
import {
  parseEinsum,
  parseShape,
  operandFlat,
  operandName,
  unravel,
  prod,
  shapeStr,
  signed,
  intFmt,
  inputStyle,
  labelStyle,
  useMounted,
  useElementWidth,
  type EinsumOk,
} from './lib';

/*
  Visualizador de einsum.
  Pregunta: ¿qué hace exactamente una cadena como 'bhqd,bhkd->bhqk'?
  Una cadena einsum es un anidamiento de bucles: un bucle por letra, las letras de la salida por fuera
  (sobreviven) y las demás por dentro (se suman). El lector escribe la cadena y las formas; la animación
  recorre el bucle, ilumina las celdas que se multiplican en cada iteración y va llenando la salida.
  Los errores de forma se explican en lenguaje natural.
*/

interface Preset {
  label: string;
  spec: string;
  shapes: string[];
  note: string;
}

const PRESETS: Record<string, Preset> = {
  matmul: { label: 'Producto de matrices', spec: 'ij,jk->ik', shapes: ['2, 3', '3, 2'], note: '$R_{ik} = \\sum_j A_{ij}B_{jk}$: la $j$ aparece en los dos operandos y no en la salida, así que se suma. Cada celda de la salida es el producto escalar de una fila de $A$ por una columna de $B$.' },
  trace: { label: 'Traza', spec: 'ii->', shapes: ['3, 3'], note: 'La letra repetida dentro de un mismo operando recorre la diagonal; como no está en la salida, se suma: $\\sum_i A_{ii} = \\tr A$.' },
  diag: { label: 'Diagonal', spec: 'ii->i', shapes: ['3, 3'], note: 'Lo mismo que la traza pero la $i$ sobrevive: la salida es el vector de la diagonal, sin sumar nada.' },
  outer: { label: 'Producto exterior', spec: 'i,j->ij', shapes: ['3', '2'], note: 'No hay letras compartidas ni sumas: cada celda de la salida es un único producto $a_i b_j$. Es $\\vb{a}\\vb{b}\\T = \\vb{a}\\otimes\\vb{b}$, una matriz de rango uno.' },
  transpose: { label: 'Traspuesta', spec: 'ij->ji', shapes: ['2, 3'], note: 'Ninguna suma: solo se reordenan los ejes. Cualquier permutación de ejes se escribe igual, por ejemplo bthd->bhtd.' },
  colsum: { label: 'Suma por columnas', spec: 'ij->j', shapes: ['3, 2'], note: 'La $i$ desaparece de la salida: se suma. Equivale a A.sum(axis=0).' },
  bilinear: { label: 'Forma bilineal', spec: 'i,ij,j->', shapes: ['2', '2, 3', '3'], note: 'Tres operandos y salida escalar: $\\vb{x}\\T\\mat{A}\\vb{y} = \\sum_{i,j} x_i A_{ij} y_j$. En cada iteración se multiplican tres números.' },
  bmm: { label: 'Producto por lotes', spec: 'bij,bjk->bik', shapes: ['2, 2, 3', '2, 3, 2'], note: 'La $b$ está en todas partes: sobrevive y no mezcla lotes. Para cada $b$ se hace un producto de matrices independiente (torch.bmm).' },
  attn: { label: 'Puntuaciones de atención', spec: 'bhqd,bhkd->bhqk', shapes: ['1, 2, 3, 2', '1, 2, 3, 2'], note: 'Lote $b$ y cabeza $h$ sobreviven, $q$ y $k$ recorren los tokens y $d$ se suma: es $\\mat{Q}\\mat{K}\\T$ para cada lote y cabeza a la vez, sin trasponer nada a mano.' },
  error: { label: 'Error de forma', spec: 'ij,jk->ik', shapes: ['2, 3', '4, 2'], note: 'Corrige la forma de $B$ para que la $j$ mida lo mismo en los dos operandos.' },
  implicit: { label: 'Modo implícito (sin flecha)', spec: 'ba', shapes: ['2, 3'], note: 'Sin flecha, la salida son las letras que aparecen una vez **en orden alfabético**: ba se lee como ba->ab, una traspuesta. Una fuente clásica de sorpresas; escribe siempre la flecha.' },
};
const PRESETS_EN: Record<string, {label: string; note: string}> = {
  "matmul": {
    "label": "Matrix multiplication",
    "note": "$R_{ik} = \\sum_j A_{ij}B_{jk}$: $j$ appears in both operands and not in the output, so it is summed. Each output cell is the dot product of a row of $A$ and a column of $B$."
  },
  "trace": {
    "label": "Trace",
    "note": "A letter repeated within one operand traverses its diagonal; since it is absent from the output, it is summed: $\\sum_i A_{ii} = \\tr A$."
  },
  "diag": {
    "label": "Diagonal",
    "note": "As in the trace, but $i$ survives: the output is the diagonal vector, with no sum."
  },
  "outer": {
    "label": "Outer product",
    "note": "There are no shared letters or sums: each output cell is a single product $a_i b_j$. It is $\\vb{a}\\vb{b}\\T = \\vb{a}\\otimes\\vb{b}$, a rank-one matrix."
  },
  "transpose": {
    "label": "Transpose",
    "note": "No sum: only axes are reordered. Any axis permutation can be written this way, for example bthd->bhtd."
  },
  "colsum": {
    "label": "Column sum",
    "note": "The $i$ disappears from the output: it is summed. Equivalent to A.sum(axis=0)."
  },
  "bilinear": {
    "label": "Bilinear form",
    "note": "Three operands and scalar output: $\\vb{x}\\T\\mat{A}\\vb{y} = \\sum_{i,j} x_i A_{ij} y_j$. Each iteration multiplies three numbers."
  },
  "bmm": {
    "label": "Batch multiplication",
    "note": "The $b$ appears everywhere: it survives and batches do not mix. Each $b$ has an independent matrix multiplication (torch.bmm)."
  },
  "attn": {
    "label": "Attention scores",
    "note": "Batch $b$ and head $h$ survive, $q$ and $k$ traverse tokens, and $d$ is summed: it is $\\mat{Q}\\mat{K}\\T$ for every batch and head at once, without manually transposing."
  },
  "error": {
    "label": "Shape error",
    "note": "Correct the shape of $B$ so $j$ has the same size in both operands."
  },
  "implicit": {
    "label": "Implicit mode (no arrow)",
    "note": "Without an arrow, output letters appear once **in alphabetical order**: ba is read as ba->ab, a transpose. This often causes surprises; always write the arrow."
  }
};
type PresetKey = keyof typeof PRESETS;

const FREE = 'var(--viz-1)';
const SUM = 'var(--viz-2)';
const OUT = 'var(--viz-5)';
const mix = (c: string, p: number) => `color-mix(in oklab, ${c} ${p}%, var(--viz-surface))`;

const MAX_DIM = 6;
const MAX_ELEMS = 72;
const MAX_STEPS = 2000;

function makeData(shape: number[], k: number): number[] {
  const r = rng(101 + 37 * k + shape.reduce((a, d, i) => a + d * (i + 3) * 11, 0));
  return Array.from({ length: prod(shape) }, () => r.int(-2, 3));
}

export default function EinsumVisualizer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 620 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('attn');
  const [spec, setSpec] = useState(PRESETS.attn.spec);
  const [shapeText, setShapeText] = useState<string[]>(PRESETS.attn.shapes);
  const [ref, width] = useElementWidth<HTMLDivElement>(620);

  const nOps = Math.min(4, Math.max(1, spec.replace(/\s+/g, '').split('->')[0].split(',').length));
  const texts = Array.from({ length: nOps }, (_, k) => shapeText[k] ?? '2, 2');
  const shapes = texts.map(parseShape);
  const parsed = useMemo(() => parseEinsum(spec, shapes, locale), [spec, JSON.stringify(shapes), locale]);

  const applyPreset = (k: PresetKey) => {
    setPreset(k);
    setSpec(PRESETS[k].spec);
    setShapeText(PRESETS[k].shapes);
  };

  const p = parsed.ok ? parsed : null;
  const shp = shapes as number[][];
  const drawable = !!p && shp.every((s) => s.every((d) => d <= MAX_DIM) && prod(s) <= MAX_ELEMS) && prod(p.free.map((c) => p.sizes[c])) <= MAX_ELEMS;
  const loopShape = p ? p.loop.map((c) => p.sizes[c]) : [1];
  const totalSteps = p ? prod(loopShape) : 1;
  const animate = drawable && totalSteps <= MAX_STEPS;
  const stepper = useStepper(animate ? totalSteps : 1, { interval: 700 });

  const data = useMemo(() => (p ? shp.map((s, k) => makeData(s, k)) : []), [p ? JSON.stringify(shp) : '', !!p]);

  const controls = (
    <>
      <Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={Object.entries(PRESETS).map(([value, v]) => ({ value: value as PresetKey, label: en ? PRESETS_EN[value].label : v.label }))} onChange={applyPreset} />
      <div>
        <label style={labelStyle} htmlFor="einsum-spec">
          {en ? 'Einsum specification' : 'Cadena einsum'}
        </label>
        <input
          id="einsum-spec"
          style={{ ...inputStyle, borderColor: !parsed.ok && parsed.where === -1 ? 'var(--status-critical)' : undefined }}
          value={spec}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            stepper.reset();
            setSpec(e.target.value);
          }}
        />
      </div>
      {texts.map((t, k) => (
        <div key={k}>
          <label style={labelStyle} htmlFor={`einsum-shape-${k}`}>
            {en ? 'Shape of' : 'Forma de'} {operandName(k)}
          </label>
          <input
            id={`einsum-shape-${k}`}
            style={{ ...inputStyle, borderColor: !parsed.ok && parsed.where === k ? 'var(--status-critical)' : undefined }}
            value={t}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => {
              stepper.reset();
              const next = texts.slice();
              next[k] = e.target.value;
              setShapeText(next);
            }}
          />
        </div>
      ))}
    </>
  );

  const readouts = p ? (
    <>
      <Readout label={en ? 'output shape' : 'forma de la salida'} value={shapeStr(p.free.map((c) => p.sizes[c]))} emphasis />
      <Readout label={en ? 'surviving indices' : 'índices que sobreviven'} value={p.free.length ? p.free.join(' ') : (en ? 'none (scalar)' : 'ninguno (escalar)')} color={FREE} />
      <Readout label={en ? 'summed indices' : 'índices que se suman'} value={p.summed.length ? p.summed.join(' ') : (en ? 'none' : 'ninguno')} color={SUM} />
      <Readout label={en ? 'loop iterations' : 'iteraciones del bucle'} value={intFmt(totalSteps)} />
      <Readout label={en ? 'scalar multiplications' : 'multiplicaciones escalares'} value={intFmt(totalSteps * (p.inputs.length - 1))} />
    </>
  ) : null;

  return (
    <Widget
      locale={locale}
      controls={controls}
      readouts={readouts}
      onReset={() => {
        stepper.reset();
        applyPreset('attn');
      }}
      hint={en ? 'Choose an example or enter a specification and shapes. Play the loop or click a cell of output $R$ to jump to it.' : 'Elige un ejemplo o escribe tu cadena y tus formas. Reproduce el bucle o pulsa una celda de la salida $R$ para saltar a ella.'}
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        {!parsed.ok && (
          <Callout tone="warn">
            <RichText text={`${en ? '**Invalid.**' : '**No es válido.**'} ${parsed.error}`} />
          </Callout>
        )}
        {p && <Body locale={locale} p={p} shapes={shp} data={data} width={width} stepper={stepper} drawable={drawable} animate={animate} note={spec === PRESETS[preset].spec ? (en ? PRESETS_EN[preset].note : PRESETS[preset].note) : null} />}
        {!p && <IndexTable locale={locale} spec={spec} shapes={shapes} />}
        {!p && PRESETS[preset].spec === spec && preset === 'error' && (
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? PRESETS_EN.error.note : PRESETS.error.note} />
          </div>
        )}
      </div>
    </Widget>
  );
}

/** Tabla letra × operando con el tamaño que cada operando asigna a cada letra (para explicar los errores). */
function IndexTable({ spec, shapes, locale }: { spec: string; shapes: (number[] | null)[]; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const lhs = spec.replace(/\s+/g, '').split('->')[0];
  const terms = lhs.split(',');
  if (terms.length !== shapes.length || terms.some((t, k) => !/^[a-zA-Z]*$/.test(t) || !shapes[k] || shapes[k]!.length !== t.length)) return null;
  const letters: string[] = [];
  for (const t of terms) for (const c of t) if (!letters.includes(c)) letters.push(c);
  if (letters.length === 0) return null;
  const cellStyle = { padding: '4px 10px', borderBottom: '1px solid var(--line)', textAlign: 'center' as const, fontFamily: 'var(--font-mono)' };
  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? 'Size each operand assigns to each letter:' : 'Tamaño que cada operando da a cada letra:'}</div>
      <table style={{ borderCollapse: 'collapse', fontSize: '0.84rem' }}>
        <thead>
          <tr>
            <th style={{ ...cellStyle, fontFamily: 'var(--font-sans)', color: 'var(--ink-2)', fontWeight: 600 }}>{en ? 'letter' : 'letra'}</th>
            {terms.map((t, k) => (
              <th key={k} style={{ ...cellStyle, fontWeight: 700 }}>
                {operandName(k)} <span style={{ fontWeight: 400, color: 'var(--ink-2)' }}>{t}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {letters.map((c) => {
            const vals = terms.map((t, k) => {
              const pos = t.split('').map((x, a) => (x === c ? shapes[k]![a] : null)).filter((x) => x !== null) as number[];
              return pos;
            });
            const all = vals.flat().filter((v) => v !== 1);
            const bad = new Set(all).size > 1;
            return (
              <tr key={c}>
                <td style={{ ...cellStyle, fontWeight: 700 }}>{c}</td>
                {vals.map((v, k) => (
                  <td
                    key={k}
                    style={{
                      ...cellStyle,
                      color: v.length === 0 ? 'var(--ink-3)' : bad ? 'var(--danger-ink)' : 'var(--ink)',
                      fontWeight: bad && v.length ? 700 : 400,
                      background: bad && v.length ? 'color-mix(in oklab, var(--status-critical) 10%, transparent)' : undefined,
                    }}
                  >
                    {v.length === 0 ? '·' : v.join(en ? ' and ' : ' y ')}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Body({
  locale,
  p,
  shapes,
  data,
  width,
  stepper,
  drawable,
  animate,
  note,
}: {
  locale: 'es' | 'en';
  p: EinsumOk;
  shapes: number[][];
  data: number[][];
  width: number;
  stepper: ReturnType<typeof useStepper>;
  drawable: boolean;
  animate: boolean;
  note: string | null;
}) {
  const en = locale === 'en';
  const loopShape = p.loop.map((c) => p.sizes[c]);
  const outShape = p.free.map((c) => p.sizes[c]);
  const nFree = p.free.length;
  const S = prod(p.summed.map((c) => p.sizes[c]));
  const step = animate ? stepper.step : 0;
  const tuple = unravel(step, loopShape);
  const assign: Record<string, number> = {};
  p.loop.forEach((c, i) => (assign[c] = tuple[i]));
  const outFlat = Math.floor(step / S);
  const rCur = step % S;

  // términos de la celda de salida actual
  const termAt = (o: number, r: number) => {
    const t = unravel(o * S + r, loopShape);
    const as: Record<string, number> = {};
    p.loop.forEach((c, i) => (as[c] = t[i]));
    const factors = p.inputs.map((term, k) => data[k][operandFlat(term, shapes[k], as)]);
    return { as, factors, value: factors.reduce((a, x) => a * x, 1) };
  };
  const outFinal = useMemo(() => {
    const out = new Array(prod(outShape)).fill(0);
    if (!drawable) return out;
    for (let o = 0; o < out.length; o++) for (let r = 0; r < S; r++) out[o] += termAt(o, r).value;
    return out;
  }, [p, shapes, data, drawable]);
  let partial = 0;
  for (let r = 0; r <= rCur; r++) partial += termAt(outFlat, r).value;

  // celdas implicadas
  const curCells = p.inputs.map((term, k) => operandFlat(term, shapes[k], assign));
  const cellSets = p.inputs.map(() => new Set<number>());
  for (let r = 0; r < S; r++) {
    const t = termAt(outFlat, r);
    p.inputs.forEach((term, k) => cellSets[k].add(operandFlat(term, shapes[k], t.as)));
  }

  // tamaño de celda que quepa
  const nT = p.inputs.length + 1;
  const pick = [30, 26, 22, 19, 17].find((c) => {
    const tot = shapes.reduce((a, s) => a + gridSize(s, c).w, 0) + gridSize(outShape, c).w + 28 * nT;
    return tot <= width;
  });
  // si no caben en una fila, los tensores se apilan: basta con que quepa el más ancho (con su flecha)
  const widest = (c: number) => Math.max(...shapes.map((s) => gridSize(s, c).w), gridSize(outShape, c).w) + 28;
  const cell = pick ?? [30, 26, 22, 19, 17].find((c) => widest(c) <= width) ?? 17;

  const opLook =
    (k: number) =>
    (flat: number): CellLook => {
      const isCur = flat === curCells[k];
      const inSet = cellSets[k].has(flat);
      return {
        fill: isCur ? mix(SUM, 42) : inSet ? mix(SUM, 13) : 'var(--surface)',
        stroke: isCur ? SUM : inSet ? mix(SUM, 55) : 'var(--line-strong)',
        strokeWidth: isCur ? 2 : 1,
        text: signed(data[k][flat]),
        bold: isCur,
        title: `${operandName(k)}: ${signed(data[k][flat])}`,
      };
    };
  const outLook = (flat: number): CellLook => {
    if (flat < outFlat)
      return { fill: mix(OUT, 10), stroke: mix(OUT, 45), text: signed(outFinal[flat]), title: `R = ${signed(outFinal[flat])}` };
    if (flat === outFlat)
      return { fill: mix(OUT, 26), stroke: OUT, strokeWidth: 2, text: signed(partial), bold: true, title: `${en ? 'accumulated' : 'acumulado'}: ${signed(partial)}` };
    return { fill: 'transparent', stroke: 'var(--line)', dashed: true, text: '·', textColor: 'var(--ink-3)', title: en ? 'pending: click to jump here' : 'pendiente: pulsa para saltar aquí' };
  };

  const idxStr = (term: string, as: Record<string, number>) => `[${term.split('').map((c) => as[c]).join(',')}]`;

  // ecuación de la celda actual
  const eqTerms: ReactNode[] = [];
  const maxShow = 6;
  for (let r = 0; r < Math.min(S, maxShow); r++) {
    const t = termAt(outFlat, r);
    const state = r < rCur ? 'done' : r === rCur ? 'cur' : 'todo';
    eqTerms.push(
      <span
        key={r}
        style={{
          padding: '1px 4px',
          borderRadius: 4,
          background: state === 'cur' ? mix(SUM, 30) : 'transparent',
          color: state === 'todo' ? 'var(--ink-3)' : 'var(--ink)',
          whiteSpace: 'nowrap',
        }}
      >
        {t.factors.map((f) => (f < 0 ? `(${signed(f)})` : String(f))).join('·')}
      </span>,
    );
    if (r < Math.min(S, maxShow) - 1) eqTerms.push(<span key={`p${r}`}> + </span>);
  }
  if (S > maxShow) eqTerms.push(<span key="more" style={{ color: 'var(--ink-3)' }}> + … ({S - maxShow} {en ? 'more' : 'más'})</span>);

  const indent = (d: number) => (width < 420 ? ' ' : '  ').repeat(d);

  return (
    <>
      <Legend
        items={[
          { label: en ? 'surviving index (outer loop)' : 'índice que sobrevive (bucle exterior)', color: FREE, kind: 'dot' },
          { label: en ? 'summed index (inner loop)' : 'índice que se suma (bucle interior)', color: SUM, kind: 'dot' },
          { label: en ? 'output cell being built' : 'celda de la salida en construcción', color: OUT, kind: 'area' },
        ]}
      />
      {/* fichas de índices */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {p.loop.map((c) => {
          const isFree = p.free.includes(c);
          const inOps = p.inputs.map((t, k) => (t.includes(c) ? operandName(k) : null)).filter(Boolean);
          return (
            <div
              key={c}
              style={{
                display: 'flex',
                alignItems: 'baseline',
                gap: 6,
                padding: '3px 8px',
                borderRadius: 6,
                border: '1px solid var(--line)',
                borderLeft: `4px solid ${isFree ? FREE : SUM}`,
                background: 'var(--surface)',
                fontSize: '0.78rem',
              }}
            >
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.92rem' }}>{c}</span>
              <span style={{ color: 'var(--ink-2)' }}>
                {animate ? `= ${assign[c]} ` : ''}{en ? 'of' : 'de'} {p.sizes[c]}
              </span>
              <span style={{ color: 'var(--ink-3)' }}>
                {isFree ? (en ? 'survives' : 'sobrevive') : (en ? 'summed' : 'se suma')} · {en ? 'in' : 'en'} {inOps.join(', ')}
                {isFree ? ', R' : ''}
              </span>
            </div>
          );
        })}
      </div>
      {/* bucle */}
      <div
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: width < 420 ? '0.72rem' : '0.8rem',
          fontVariantLigatures: 'none',
          lineHeight: 1.6,
          background: 'var(--surface-sunken)',
          border: '1px solid var(--line)',
          borderRadius: 8,
          padding: '8px 10px',
          overflowX: 'auto',
        }}
      >
        {p.loop.map((c, d) => {
          const isFree = p.free.includes(c);
          return (
            <div key={c} style={{ whiteSpace: 'pre', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span>
                {indent(d)}
                <span style={{ color: 'var(--syn-keyword, var(--ink-2))' }}>for</span>{' '}
                <span style={{ fontWeight: 700, color: 'var(--ink)', borderBottom: `2px solid ${isFree ? FREE : SUM}` }}>{c}</span> in range({p.sizes[c]}):
              </span>
              {animate && <span style={{ color: 'var(--ink-3)' }}>{`${c} = ${assign[c]}`}</span>}
            </div>
          );
        })}
        <div style={{ whiteSpace: 'pre' }}>
          {indent(p.loop.length)}R{p.output ? `[${p.output.split('').join(',')}]` : ''} += {p.inputs.map((t, k) => `${operandName(k)}${t ? `[${t.split('').join(',')}]` : ''}`).join(' * ')}
        </div>
      </div>
      {p.notes.length > 0 && (
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {p.notes.map((n, i) => (
            <RichText key={i} text={n} />
          ))}
        </div>
      )}
      {drawable ? (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '10px 16px' }}>
            {p.inputs.map((term, k) => (
              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <TensorGrid
                  shape={shapes[k]}
                  axes={term.split('')}
                  cell={cell}
                  look={opLook(k)}
                  title={
                    <span>
                      <b style={{ color: 'var(--ink)' }}>{operandName(k)}</b> <span style={{ fontFamily: 'var(--font-mono)' }}>{term || '·'}</span> {shapeStr(shapes[k])}
                    </span>
                  }
                  ariaLabel={en ? `Operand ${operandName(k)} with shape ${shapeStr(shapes[k])}` : `Operando ${operandName(k)} de forma ${shapeStr(shapes[k])}`}
                />
                <span style={{ color: 'var(--ink-3)', fontSize: '1.1rem' }}>{k < p.inputs.length - 1 ? '×' : '→'}</span>
              </div>
            ))}
            <TensorGrid
              shape={outShape}
              axes={p.output.split('')}
              cell={cell}
              look={outLook}
              onCell={
                animate
                  ? (flat) => {
                      stepper.setPlaying(false);
                      stepper.setStep(flat * S);
                    }
                  : undefined
              }
              title={
                <span>
                  <b style={{ color: 'var(--ink)' }}>R</b> <span style={{ fontFamily: 'var(--font-mono)' }}>{p.output || '·'}</span> {shapeStr(outShape)}
                </span>
              }
              ariaLabel={en ? `Output R with shape ${shapeStr(outShape)}` : `Salida R de forma ${shapeStr(outShape)}`}
            />
          </div>
          {animate && (
            <div style={{ fontSize: '0.84rem', lineHeight: 1.7, color: 'var(--ink)', fontFamily: 'var(--font-mono)', overflowWrap: 'anywhere' }}>
              <span style={{ fontWeight: 700 }}>R{idxStr(p.output, assign)}</span> = {eqTerms}{' '}
              <span style={{ color: 'var(--ink-2)' }}>
                → {rCur === S - 1 ? '' : (en ? 'so far ' : 'por ahora ')}
                <b style={{ color: 'var(--ink)' }}>{signed(partial)}</b>
              </span>
            </div>
          )}
          {animate && (
            <Player
              stepper={stepper}
              locale={locale}
              label={(s) => {
                const o = Math.floor(s / S);
                return `${en ? 'cell' : 'celda'} ${o + 1}/${prod(outShape)} · ${en ? 'term' : 'término'} ${(s % S) + 1}/${S}`;
              }}
            />
          )}
          {!animate && <Callout tone="info">{en ? 'The loop has too many iterations to animate step by step; the index analysis remains valid.' : 'El bucle tiene demasiadas iteraciones para animarlo paso a paso; el análisis de índices sigue siendo válido.'}</Callout>}
        </>
      ) : (
        <Callout tone="info">
          <RichText text={en ? `Shapes are too large to draw cell by cell (maximum ${MAX_DIM} per axis and ${MAX_ELEMS} elements per tensor). The index analysis and operation count remain valid.` : `Formas demasiado grandes para dibujar celda a celda (máximo ${MAX_DIM} por eje y ${MAX_ELEMS} elementos por tensor). El análisis de índices y el recuento de operaciones siguen siendo válidos.`} />
        </Callout>
      )}
      {note && (
        <div style={{ fontSize: '0.84rem', color: 'var(--ink-2)', lineHeight: 1.5 }}>
          <RichText text={note} />
        </div>
      )}
    </>
  );
}
