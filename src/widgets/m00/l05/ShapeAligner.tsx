import type { Locale } from '@/lib/i18n';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Select, Toggle, Readout, Callout, RichText } from '@/widgets/kit';
import { parseShape, padLeft, broadcastPair, broadcastMany, numpyError, broadcastStrides, cStrides, shapeStr, prod, fmtInt, type Shape } from './lib';

/*
  El alineador de formas.
  Pregunta: ¿cuándo se pueden operar dos arrays de formas distintas y qué forma sale?
  El lector escribe dos o tres formas; la tabla las alinea por la derecha, rellena con unos por la izquierda
  (en gris discontinuo), colorea cada eje (igual, se estira, incompatible) y da la forma resultante o el
  mensaje exacto de NumPy. Con «Strides» se ven los strides de la vista difundida: 0 en cada eje estirado.
  El mapa de celdas enseña los dos últimos ejes con valores reales: las celdas discontinuas no existen en
  memoria; al pasar el puntero por una celda del resultado se ilumina la celda de la que lee cada operando.
*/

const OP = [
  { name: 'A', color: 'var(--viz-1)', digit: 1 },
  { name: 'B', color: 'var(--viz-7)', digit: 10 },
  { name: 'C', color: 'var(--viz-3)', digit: 100 },
];
const RES = 'var(--viz-5)';
const BAD = 'var(--viz-8)';

type PresetKey = 'doc' | 'tabla' | 'canal-mal' | 'canal-bien' | 'perdida' | 'escalar' | 'vacio' | 'tres-mal' | 'tres-bien' | 'custom';

const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; labelEn: string; shapes: string[] }> = {
  tabla: { label: 'Columna más fila', labelEn: 'Column plus row', shapes: ['(3, 1)', '(4,)'] },
  doc: { label: 'El ejemplo de la documentación', labelEn: 'Documentation example', shapes: ['(8, 1, 6, 1)', '(7, 1, 5)'] },
  'canal-mal': { label: 'Media por canal, sin keepdims', labelEn: 'Channel mean without keepdims', shapes: ['(2, 3, 4, 5)', '(3,)'] },
  'canal-bien': { label: 'Media por canal, con keepdims', labelEn: 'Channel mean with keepdims', shapes: ['(2, 3, 4, 5)', '(1, 3, 1, 1)'] },
  perdida: { label: 'Predicción (n, 1) menos objetivo (n,)', labelEn: 'Prediction (n, 1) minus target (n,)', shapes: ['(5, 1)', '(5,)'] },
  escalar: { label: 'Un escalar', labelEn: 'A scalar', shapes: ['()', '(3, 4)'] },
  vacio: { label: 'Un eje de tamaño 0', labelEn: 'A size-0 axis', shapes: ['(0, 1)', '(1, 4)'] },
  'tres-bien': { label: 'Tres operandos compatibles', labelEn: 'Three compatible operands', shapes: ['(2, 1, 1)', '(3, 1)', '(4,)'] },
  'tres-mal': { label: 'Tres operandos: error intermedio', labelEn: 'Three operands: intermediate error', shapes: ['(3, 1)', '(1, 4)', '(5,)'] },
};
const INITIAL: Exclude<PresetKey, 'custom'> = 'tabla';

/** «a y b», «a, b y c». */
const listaY = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

const mono: CSSProperties = { fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' };

function ShapeField({ label, color, value, onChange, valid, locale }: { label: string; color: string; value: string; onChange: (v: string) => void; valid: boolean; locale: Locale }) {
  return (
    <label style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', alignItems: 'center', gap: '0.5rem' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--ink-2)' }}>
        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
        {label}
      </span>
      <input
        type="text"
        inputMode="text"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={`${locale === 'en' ? 'shape of' : 'forma de'} ${label}`}
        aria-invalid={!valid}
        style={{
          ...mono,
          minWidth: 0,
          width: '100%',
          padding: '0.35rem 0.5rem',
          borderRadius: 'var(--r-sm)',
          border: `1px solid ${valid ? 'var(--line-strong)' : BAD}`,
          background: 'var(--surface)',
          color: 'var(--ink)',
          fontSize: 'var(--text-sm)',
          userSelect: 'text',
        }}
      />
    </label>
  );
}

/** Caja de una dimensión en la tabla de alineación. */
function DimBox({ children, color, kind, title }: { children: ReactNode; color: string; kind: 'real' | 'pad' | 'stretch' | 'bad' | 'res' | 'resbad'; title?: string }) {
  const base: CSSProperties = {
    ...mono,
    minWidth: 0,
    height: 34,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 'var(--r-sm)',
    fontSize: 'var(--text-sm)',
    fontWeight: 600,
    position: 'relative',
  };
  const styles: Record<typeof kind, CSSProperties> = {
    real: { border: `1.5px solid ${color}`, background: `color-mix(in srgb, ${color} 14%, transparent)`, color: 'var(--ink)' },
    pad: { border: '1.5px dashed var(--ink-3)', color: 'var(--ink-3)', background: 'transparent', fontWeight: 500 },
    stretch: { border: `1.5px dashed ${color}`, background: `repeating-linear-gradient(90deg, color-mix(in srgb, ${color} 16%, transparent) 0 6px, transparent 6px 10px)`, color: 'var(--ink)' },
    bad: { border: `2px solid ${BAD}`, background: `color-mix(in srgb, ${BAD} 16%, transparent)`, color: 'var(--ink)' },
    res: { border: `1.5px solid ${RES}`, background: `color-mix(in srgb, ${RES} 16%, transparent)`, color: 'var(--ink)' },
    resbad: { border: `2px dashed ${BAD}`, color: BAD, background: 'transparent' },
  };
  return (
    <div style={{ ...base, ...styles[kind] }} title={title}>
      {children}
    </div>
  );
}

export default function ShapeAligner({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [texts, setTexts] = useState<string[]>([...PRESETS[INITIAL].shapes, '(4,)'].slice(0, 3));
  const [three, setThree] = useState(false);
  const list = en ? (items: string[]) => new Intl.ListFormat('en').format(items) : listaY;
  const [preset, setPreset] = useState<PresetKey>(INITIAL);
  const [showStrides, setShowStrides] = useState(true);
  const [hover, setHover] = useState<[number, number] | null>(null);

  const active = three ? 3 : 2;
  const parsed = texts.slice(0, active).map((t) => parseShape(t));
  const allValid = parsed.every((p) => p !== null);
  const shapes = parsed.map((p) => p ?? []) as Shape[];
  const n = Math.max(1, ...shapes.map((s) => s.length));
  const padded = shapes.map((s) => padLeft(s, n));
  const bc = broadcastMany(shapes);
  const err = allValid ? numpyError(shapes) : null;
  // con tres operandos NumPy evalúa (a + b) + c: el error puede aparecer en el paso intermedio
  const ok = allValid && err === null;
  const res = ok ? (bc.shape as number[]) : null;
  const resSize = res ? prod(res) : 0;
  const sizes = shapes.map((s) => prod(s));
  // aviso de broadcasting silencioso: operandos del mismo tamaño y un resultado mayor
  const silent = ok && active === 2 && sizes[0] === sizes[1] && sizes[0] > 1 && resSize > sizes[0];

  const setText = (i: number, v: string) => {
    const t = [...texts];
    t[i] = v;
    setTexts(t);
    setPreset('custom');
    setHover(null);
  };
  const applyPreset = (k: PresetKey) => {
    if (k === 'custom') return;
    const p = PRESETS[k];
    const t = [...texts];
    p.shapes.forEach((s, i) => (t[i] = s));
    setTexts(t);
    setThree(p.shapes.length === 3);
    setPreset(k);
    setHover(null);
  };

  // estado de cada eje para cada operando
  const cellKind = (op: number, k: number): 'real' | 'pad' | 'stretch' | 'bad' => {
    const s = shapes[op];
    const isPad = k < n - s.length;
    if (bc.status[k] === 'error' && !isPad && padded[op][k] !== 1) return 'bad';
    if (isPad) return 'pad';
    if (padded[op][k] === 1 && bc.shape[k] !== null && bc.shape[k] !== 1) return 'stretch';
    return 'real';
  };

  const colTemplate = `3.2rem repeat(${n}, minmax(0, 4.75rem))`;
  const axisNote = (k: number): { text: string; color: string } => {
    if (!allValid) return { text: '', color: 'var(--ink-3)' };
    const vals = padded.map((p) => p[k]);
    if (bc.status[k] === 'error') return { text: `${[...new Set(vals.filter((v) => v !== 1))].join(' ≠ ')}`, color: BAD };
    if (bc.status[k] === 'estira') return { text: `1 → ${bc.shape[k]}`, color: 'var(--ink-2)' };
    return { text: '=', color: 'var(--ink-3)' };
  };

  // mapa de celdas: los dos últimos ejes del resultado (corte con los ejes iniciales a 0)
  const R = res && res.length >= 2 ? res[res.length - 2] : 1;
  const Ccols = res && res.length >= 1 ? res[res.length - 1] : 1;
  const RMAX = 5;
  const CMAX = 8;
  const rShow = Math.min(R, RMAX);
  const cShow = Math.min(Ccols, CMAX);
  const src = (op: number, i: number, j: number): [number, number] => {
    const p = padded[op];
    const rowsIs1 = n >= 2 ? p[n - 2] === 1 : true;
    const colsIs1 = p[n - 1] === 1;
    return [rowsIs1 ? 0 : i, colsIs1 ? 0 : j];
  };
  const value = (op: number, i: number, j: number) => {
    const [a, b] = src(op, i, j);
    const p = padded[op];
    const ncols = p[n - 1];
    return ((a * ncols + b) % 10) * OP[op].digit;
  };

  const grid = (op: number | 'res') => {
    const color = op === 'res' ? RES : OP[op].color;
    const rows = Array.from({ length: rShow }, (_, i) => i);
    const cols = Array.from({ length: cShow }, (_, j) => j);
    return (
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: color }} />
          <span style={mono}>{op === 'res' ? (en ? "result" : "resultado") : OP[op].name}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cShow}, minmax(0, 1fr))`, gap: 2, maxWidth: cShow * 34 }} role={op === 'res' ? 'grid' : undefined}>
          {rows.map((i) =>
            cols.map((j) => {
              const isHover = hover !== null && hover[0] === i && hover[1] === j;
              if (op === 'res') {
                const v = OP.slice(0, active).reduce((acc, _, o) => acc + value(o, i, j), 0);
                return (
                  <button
                    key={`${i}-${j}`}
                    type="button"
                    onPointerEnter={() => setHover([i, j])}
                    onFocus={() => setHover([i, j])}
                    onClick={() => setHover([i, j])}
                    aria-label={en ? `Result cell ${i}, ${j}` : `celda ${i}, ${j} del resultado`}
                    style={{
                      ...mono,
                      minWidth: 0,
                      aspectRatio: '1',
                      fontSize: 11,
                      padding: 0,
                      borderRadius: 3,
                      cursor: 'pointer',
                      border: `1.5px solid ${isHover ? 'var(--ink)' : RES}`,
                      background: `color-mix(in srgb, ${RES} ${isHover ? 34 : 14}%, transparent)`,
                      color: 'var(--ink)',
                    }}
                  >
                    {v}
                  </button>
                );
              }
              const [a, b] = src(op, i, j);
              const real = a === i && b === j;
              const isSource = hover !== null && src(op, hover[0], hover[1])[0] === i && src(op, hover[0], hover[1])[1] === j;
              return (
                <div
                  key={`${i}-${j}`}
                  style={{
                    ...mono,
                    minWidth: 0,
                    aspectRatio: '1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    borderRadius: 3,
                    border: real ? `1.5px solid ${isSource ? 'var(--ink)' : color}` : `1.5px dashed ${isHover ? 'var(--ink-2)' : `color-mix(in srgb, ${color} 55%, transparent)`}`,
                    background: real ? `color-mix(in srgb, ${color} ${isSource ? 40 : 18}%, transparent)` : isHover ? `color-mix(in srgb, ${color} 10%, transparent)` : 'transparent',
                    color: real ? 'var(--ink)' : 'var(--ink-3)',
                    boxShadow: isSource ? `0 0 0 2px color-mix(in srgb, ${color} 45%, transparent)` : undefined,
                  }}
                >
                  {value(op, i, j)}
                </div>
              );
            }),
          )}
        </div>
      </div>
    );
  };

  const hoverText = (() => {
    if (!res || !hover) return null;
    const [i, j] = hover;
    const lead = res.length > 2 ? '0, '.repeat(res.length - 2) : '';
    const idx = (ij: [number, number]) => (res.length >= 2 ? `${lead}${ij[0]}, ${ij[1]}` : `${ij[1]}`);
    const parts = OP.slice(0, active).map((o, op) => {
      const s = shapes[op];
      if (s.length === 0) return `${o.name}`;
      const [a, b] = src(op, i, j);
      // índices en la forma propia del operando (sin los ejes añadidos)
      const full = res.length >= 2 ? [...Array(res.length - 2).fill(0), a, b] : [b];
      const own = full.slice(full.length - s.length);
      return `${o.name}[${own.join(', ')}]`;
    });
    return `${en ? 'result' : 'resultado'}[${idx([i, j])}] = ${parts.join(' + ')}`;
  })();

  return (
    <Widget locale={locale}
      hint={en ? "Enter shapes such as 8, 1, 6, 1 or choose an example. Hover over a result cell to see the source cell in each operand." : "Escribe formas (por ejemplo «8, 1, 6, 1») o elige un ejemplo. Pasa el puntero por una celda del resultado para ver de dónde lee cada operando."}
      onReset={() => {
        setTexts([...PRESETS[INITIAL].shapes, '(4,)']);
        setThree(false);
        setPreset(INITIAL);
        setShowStrides(true);
        setHover(null);
      }}
      controls={
        <>
          <Select
            label={en ? "Examples" : "Ejemplos"}
            value={preset}
            onChange={(k) => applyPreset(k)}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom' as PresetKey, label: (en ? "Custom" : "Personalizado") }] : []),
              ...(Object.keys(PRESETS) as Exclude<PresetKey, 'custom'>[]).map((k) => ({ value: k as PresetKey, label: en ? PRESETS[k].labelEn : PRESETS[k].label })),
            ]}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {OP.slice(0, active).map((o, i) => (
              <ShapeField key={o.name} locale={locale} label={o.name} color={o.color} value={texts[i]} onChange={(v) => setText(i, v)} valid={parsed[i] !== null} />
            ))}
          </div>
          <Toggle
            label={en ? "Third operand" : "Tercer operando"}
            checked={three}
            onChange={(v) => {
              setThree(v);
              setPreset('custom');
              setHover(null);
            }}
            color={OP[2].color}
          />
          <Toggle label={en ? "Strides (float64, in bytes)" : "Strides (float64, en bytes)"} checked={showStrides} onChange={setShowStrides} color="var(--ink-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Result shape" : "Forma del resultado"} value={!allValid ? (en ? "invalid shape" : "forma no válida") : res ? shapeStr(res) : 'error'} emphasis color={res ? RES : BAD} />
          {res && <Readout label={en ? "Result elements" : "Elementos del resultado"} value={fmtInt(resSize)} />}
          {res && (
            <Readout
              label={`${en ? 'Elements stored in' : 'Elementos guardados en'} ${list(OP.slice(0, active).map((o) => o.name))}`}
              value={list(sizes.map(fmtInt))}
            />
          )}
          {silent && (
            <Callout tone="warn">
              <RichText text={(en ? `The operation runs with ${sizes[0]} elements in each operand and ${resSize} in the result. If you intended elementwise subtraction, this is a silent error.` : `Sin error, pero los dos operandos tienen ${sizes[0]} elementos y el resultado ${resSize}. Si querías restar elemento a elemento, esto es un fallo silencioso.`)} />
            </Callout>
          )}
          {ok && res && res.includes(0) && (
            <Callout tone="info">
              <RichText text={en ? "A size-0 axis broadcasts with a size-1 axis to produce size 0. The resulting size comes from the axis whose size differs from 1." : "Un eje de tamaño 0 se combina con uno de tamaño 1 y da 0: el tamaño resultante no es el máximo, es «el que no vale 1»."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', padding: '0.25rem 0.25rem 0.5rem' }}>
        {/* tabla de alineación */}
        <div role="table" aria-label={en ? "Right-aligned shapes" : "Formas alineadas por la derecha"} style={{ display: 'grid', gridTemplateColumns: colTemplate, gap: '6px 6px', alignItems: 'center' }}>
          <div />
          {Array.from({ length: n }, (_, k) => (
            <div key={`h${k}`} style={{ ...mono, fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center' }}>
              {en ? 'axis' : 'eje'} {k - n}
            </div>
          ))}
          {OP.slice(0, active).map((o, op) => (
            <Row key={o.name} label={o.name} color={o.color}>
              {padded[op].map((v, k) => {
                const kind = parsed[op] === null ? 'pad' : cellKind(op, k);
                return (
                  <DimBox key={k} color={o.color} kind={kind} title={kind === 'pad' ? (en ? "axis padded on the left" : "eje añadido por la izquierda") : kind === 'stretch' ? (en ? "size-1 axis that broadcasts" : "eje de tamaño 1 que se estira") : undefined}>
                    {parsed[op] === null ? '?' : v}
                  </DimBox>
                );
              })}
            </Row>
          ))}
          <div />
          {Array.from({ length: n }, (_, k) => {
            const note = axisNote(k);
            return (
              <div key={`n${k}`} style={{ ...mono, fontSize: 'var(--text-xs)', color: note.color, textAlign: 'center', fontWeight: bc.status[k] === 'error' ? 700 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {note.text}
              </div>
            );
          })}
          <Row label="=" color={RES}>
            {Array.from({ length: n }, (_, k) =>
              allValid && bc.shape[k] !== null ? (
                <DimBox key={k} color={RES} kind={ok ? 'res' : 'resbad'}>
                  {bc.shape[k]}
                </DimBox>
              ) : (
                <DimBox key={k} color={RES} kind="resbad">
                  ✗
                </DimBox>
              ),
            )}
          </Row>
        </div>
        {showStrides && allValid && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: -2 }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
              {res ? (en ? "Strides (bytes) for each operand as viewed in the result shape with np.broadcast_to:" : "Strides (bytes) de cada operando visto con la forma del resultado, np.broadcast_to:") : (en ? "Strides (bytes) for each operand, C-contiguous:" : "Strides (bytes) de cada operando, contiguo en orden C:")}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: colTemplate, gap: '6px 6px', alignItems: 'center' }}>
              {OP.slice(0, active).map((o, op) => {
                const st = res ? broadcastStrides(shapes[op], res) : padLeft(cStrides(shapes[op]), n).map((v, k) => (k < n - shapes[op].length ? NaN : v));
                return (
                  <Row key={`s${o.name}`} label={o.name} color={o.color} small>
                    {st.map((v, k) => (
                      <div
                        key={k}
                        style={{
                          ...mono,
                          minWidth: 0,
                          textAlign: 'center',
                          fontSize: 'var(--text-xs)',
                          padding: '3px 0',
                          borderRadius: 3,
                          color: Number.isNaN(v) ? 'var(--ink-3)' : v === 0 && res ? 'var(--ink)' : 'var(--ink-2)',
                          fontWeight: v === 0 && res ? 700 : 400,
                          background: v === 0 && res ? `color-mix(in srgb, ${o.color} 18%, transparent)` : 'var(--surface-2)',
                        }}
                      >
                        {Number.isNaN(v) ? '·' : v}
                      </div>
                    ))}
                  </Row>
                );
              })}
            </div>
          </div>
        )}

        {/* resultado o error */}
        {!allValid ? (
          <Callout tone="warn">
            <RichText text={en ? "Enter each shape as nonnegative integers separated by commas or spaces, for example 8, 1, 6, 1. Use () for a scalar." : "Escribe cada forma como enteros no negativos separados por comas o espacios, por ejemplo 8, 1, 6, 1 o () para un escalar."} />
          </Callout>
        ) : err ? (
          <div style={{ ...mono, fontSize: 'var(--text-xs)', lineHeight: 1.5, padding: '0.55rem 0.7rem', borderRadius: 'var(--r-md)', border: `1px solid color-mix(in srgb, ${BAD} 50%, transparent)`, background: `color-mix(in srgb, ${BAD} 8%, transparent)`, color: 'var(--ink)', overflowWrap: 'anywhere' }}>
            <div style={{ color: 'var(--ink-3)' }}>{`>>> ${OP.slice(0, active).map((o) => o.name.toLowerCase()).join(' + ')}`}</div>
            {err}
            {active === 3 && !broadcastPair(shapes[0], shapes[1]).ok ? null : active === 3 ? (
              <div style={{ color: 'var(--ink-2)', marginTop: 4, fontFamily: 'var(--font-sans)' }}>
                {(en ? `NumPy first computes a + b with shape ${shapeStr(broadcastPair(shapes[0], shapes[1]).shape as number[])}, then finds that intermediate result incompatible with c.` : `NumPy calcula primero a + b, de forma ${shapeStr(broadcastPair(shapes[0], shapes[1]).shape as number[])}, y es ese resultado intermedio el que choca con c.`)}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* mapa de celdas */}
        {res && res.length >= 1 && resSize > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
              {res.length > 2 ? (en ? `Slice [${'0, '.repeat(res.length - 2)}:, :] of the last two axes` : `Corte [${'0, '.repeat(res.length - 2)}:, :] de los dos últimos ejes`) : res.length === 2 ? (en ? "Both axes" : "Los dos ejes") : (en ? "The only axis" : "El único eje")}
              {R > RMAX || Ccols > CMAX ? (en ? ` (showing ${rShow} × ${cShow} cells)` : ` (se muestran ${rShow} × ${cShow} celdas)`) : ''}. {en ? 'Dashed cells refer to the solid cell in their row or column and occupy no separate memory.' : 'Discontinuas: celdas que no existen en memoria, se leen de la celda sólida de su fila o columna.'}
            </div>
            <div onPointerLeave={() => setHover(null)} style={{ display: 'grid', gridTemplateColumns: `repeat(${active + 1}, minmax(0, 1fr))`, gap: 10, alignItems: 'start' }}>
              {OP.slice(0, active).map((_, op) => (
                <div key={op}>{grid(op)}</div>
              ))}
              {grid('res')}
            </div>
            <div style={{ ...mono, fontSize: 'var(--text-xs)', minHeight: '1.4em', color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>
              {hoverText ?? (en ? "Values: A contributes units, B contributes tens" : "Valores: A aporta las unidades, B las decenas") + (active === 3 ? (en ? " and C contributes hundreds." : " y C las centenas.") : '.')}
            </div>
          </div>
        )}
      </div>
    </Widget>
  );
}

function Row({ label, color, children, small }: { label: string; color: string; children: ReactNode; small?: boolean }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontFamily: 'var(--font-mono)', fontSize: small ? 'var(--text-xs)' : 'var(--text-sm)', fontWeight: 600, color: 'var(--ink-2)' }}>
        <span aria-hidden="true" style={{ width: small ? 6 : 9, height: small ? 6 : 9, borderRadius: 2, background: color }} />
        {label}
      </div>
      {children}
    </>
  );
}
