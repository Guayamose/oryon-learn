import { useState, type CSSProperties } from 'react';
import { Widget, Select, Segmented, Readout, Callout, RichText, Player, useStepper, Legend } from '@/widgets/kit';
import { broadcastAxes, parseShape, shapeStr, prod, rowMajorStrides, intFmt, signed, inputStyle, labelStyle, useMounted, useElementWidth } from './lib';

/*
  Alineador de broadcasting.
  Pregunta: ¿cuándo se pueden combinar dos tensores de formas distintas y qué forma sale?
  Las dos formas se alinean por la derecha, se rellenan con 1 por la izquierda y, eje a eje, un 1 se estira
  hasta el tamaño del otro; tamaños distintos y ninguno 1 es un error. En 2D se ven además las copias
  virtuales (stride 0) y el resultado. El caso trampa (n,) contra (n, 1) produce sin error una matriz (n, n).
*/

type Op = '+' | '−' | '×';
interface Preset {
  label: string;
  a: string;
  b: string;
  op: Op;
  note: string;
}
const PRESETS: Record<string, Preset> = {
  trap: { label: 'Trampa: (n,) − (n, 1)', a: '3', b: '3, 1', op: '−', note: 'Querías tres diferencias (la diagonal) y obtienes las nueve: cada elemento de $A$ menos cada elemento de $B$. Ningún error, ningún aviso; una media posterior lo esconde todo.' },
  fix: { label: 'Arreglo: (n, 1) − (n, 1)', a: '3, 1', b: '3, 1', op: '−', note: 'Con las dos formas iguales no hay nada que estirar: tres diferencias, elemento a elemento.' },
  bias: { label: 'Sesgo: (B, T, D) + (D,)', a: '2, 3, 4', b: '4', op: '+', note: 'El vector de sesgo se alinea con el último eje (características) y se reutiliza para cada lote y cada token sin copiarlo.' },
  bn: { label: 'Media por canal (N, C, H, W)', a: '8, 3, 32, 32', b: '1, 3, 1, 1', op: '−', note: 'Así se resta la media de cada canal en la normalización por lote: x.mean(axis=(0, 2, 3), keepdims=True) tiene forma (1, C, 1, 1).' },
  docs: { label: 'Los dos se estiran', a: '4, 1, 3', b: '5, 1', op: '+', note: 'B se rellena a (1, 5, 1) y cada eje de tamaño 1 se estira: A a lo largo del eje central, B a lo largo del primero y del último. Ninguno de los dos operandos tenía la forma del resultado.' },
  pairwise: { label: 'Distancias por pares', a: '4, 1, 2', b: '1, 3, 2', op: '−', note: 'Distancias por pares: el resultado (n, m, d) contiene la diferencia de cada punto de $A$ con cada punto de $B$. Aquí estirar los dos operandos es justo lo que se quiere.' },
  error: { label: 'Error: (3, 4) + (3,)', a: '3, 4', b: '3', op: '+', note: 'El (3,) se alinea con el último eje, que mide 4. Para sumar por filas hay que convertirlo en columna: b[:, None], de forma (3, 1).' },
};
type PresetKey = keyof typeof PRESETS;

const PRESETS_EN: Record<string, { label: string; note: string }> = {
 trap: { label: 'Trap: (n,) − (n, 1)', note: 'You wanted three differences (the diagonal) but got all nine: each element of $A$ minus each element of $B$. No error or warning; a later mean hides everything.' },
 fix: { label: 'Fix: (n, 1) − (n, 1)', note: 'With equal shapes there is nothing to stretch: three elementwise differences.' },
 bias: { label: 'Bias: (B, T, D) + (D,)', note: 'The bias vector aligns with the last (feature) axis and is reused for each batch and token without copying.' },
 bn: { label: 'Per-channel mean (N, C, H, W)', note: 'This subtracts each channel mean in batch normalization: x.mean(axis=(0, 2, 3), keepdims=True) has shape (1, C, 1, 1).' },
 docs: { label: 'Both stretch', note: 'B is padded to (1, 5, 1) and each size-1 axis stretches: A along the middle axis, B along the first and last. Neither operand had the result shape.' },
 pairwise: { label: 'Pairwise distances', note: 'Pairwise distances: the (n, m, d) result contains each $A$ point’s difference from each $B$ point. Here stretching both operands is exactly intended.' },
 error: { label: 'Error: (3, 4) + (3,)', note: 'The (3,) aligns with the last axis, of size 4. To add by row, convert it to a column: b[:, None], shape (3, 1).' },
};
const PHASES = ['Las formas tal cual', 'Alinear por la derecha', 'Rellenar con 1 por la izquierda', 'Estirar los ejes de tamaño 1'];
const A_COL = 'var(--viz-1)';
const B_COL = 'var(--viz-3)';
const STRETCH = 'var(--viz-2)';
const OUT = 'var(--viz-5)';
const mix = (c: string, p: number) => `color-mix(in oklab, ${c} ${p}%, var(--viz-surface))`;

export default function BroadcastAligner({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('trap');
  const [ta, setTa] = useState(PRESETS.trap.a);
  const [tb, setTb] = useState(PRESETS.trap.b);
  const [op, setOp] = useState<Op>(PRESETS.trap.op);
  const stepper = useStepper(4, { interval: 1100, startAtEnd: true });
  const [ref, width] = useElementWidth<HTMLDivElement>(600);
  const phase = stepper.step;

  const A = parseShape(ta);
  const B = parseShape(tb);
  const apply = (k: PresetKey) => {
    setPreset(k);
    setTa(PRESETS[k].a);
    setTb(PRESETS[k].b);
    setOp(PRESETS[k].op);
    stepper.setPlaying(false);
    stepper.setStep(3);
  };

  const valid = !!A && !!B && A.length <= 6 && B.length <= 6;
  const res = valid ? broadcastAxes(A!, B!) : null;
  const n = res ? res.axes.length : 0;
  const box = width < 420 ? 40 : 50;
  const gap = 6;
  const rowW = n * box + (n - 1) * gap;

  // strides (en elementos) de la vista difundida de X
  const bStrides = (X: number[], which: 'a' | 'b') => {
    if (!res || !res.ok) return null;
    const rm = rowMajorStrides(X);
    return res.axes.map((ax, k) => {
      const pad = which === 'a' ? ax.padA : ax.padB;
      const size = which === 'a' ? ax.a : ax.b;
      if (pad || (size === 1 && (ax.out as number) > 1)) return 0;
      return rm[k - (n - X.length)];
    });
  };
  const bothStretch = !!res && res.ok && res.axes.some((x) => x.verdict === 'stretchA') && res.axes.some((x) => x.verdict === 'stretchB');

  const controls = (
    <>
      <Select label={en ? "Example" : "Ejemplo"} value={preset} options={Object.entries(PRESETS).map(([value, v]) => ({ value: value as PresetKey, label: en ? PRESETS_EN[value].label : v.label }))} onChange={apply} />
      <div>
        <label style={labelStyle} htmlFor="bc-a">
          {en ? 'Shape of A' : 'Forma de A'}
        </label>
        <input id="bc-a" style={{ ...inputStyle, borderColor: !A ? 'var(--status-critical)' : undefined }} value={ta} spellCheck={false} autoComplete="off" onChange={(e) => setTa(e.target.value)} />
      </div>
      <div>
        <label style={labelStyle} htmlFor="bc-b">
          {en ? 'Shape of B' : 'Forma de B'}
        </label>
        <input id="bc-b" style={{ ...inputStyle, borderColor: !B ? 'var(--status-critical)' : undefined }} value={tb} spellCheck={false} autoComplete="off" onChange={(e) => setTb(e.target.value)} />
      </div>
      <Segmented
        label={en ? "Operation" : "Operación"}
        value={op}
        options={[
          { value: '+', label: 'A + B' },
          { value: '−', label: 'A − B' },
          { value: '×', label: 'A × B' },
        ]}
        onChange={(v) => setOp(v as Op)}
      />
    </>
  );

  const sA = bStrides(A ?? [], 'a');
  const sB = bStrides(B ?? [], 'b');
  const readouts =
    res && res.ok && res.shape ? (
      <>
        <Readout label={en ? "result shape" : "forma del resultado"} value={shapeStr(res.shape)} emphasis />
        <Readout label={en ? "result elements" : "elementos del resultado"} value={intFmt(prod(res.shape))} />
        <Readout label={en ? "stored elements of A and B" : "elementos guardados de A y de B"} value={`${intFmt(prod(A!))} ${en ? "and" : "y"} ${intFmt(prod(B!))}`} />
        <Readout label={en ? "broadcast A strides (elements)" : "strides de A difundido (elementos)"} value={`(${sA!.join(', ')})`} color={A_COL} />
        <Readout label={en ? "broadcast B strides (elements)" : "strides de B difundido (elementos)"} value={`(${sB!.join(', ')})`} color={B_COL} />
      </>
    ) : res ? (
      <Readout label={en ? "result shape" : "forma del resultado"} value="error" emphasis />
    ) : null;

  const boxStyle = (opts: { color: string; fill: string; dashed?: boolean; strong?: boolean }): CSSProperties => ({
    position: 'absolute',
    top: 0,
    width: box,
    height: 34,
    borderRadius: 6,
    border: `${opts.strong ? 2 : 1.5}px ${opts.dashed ? 'dashed' : 'solid'} ${opts.color}`,
    background: opts.fill,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'var(--font-mono)',
    fontSize: width < 420 ? '0.78rem' : '0.86rem',
    fontWeight: 600,
    color: 'var(--ink)',
    transition: 'left 480ms var(--ease-out), opacity 380ms var(--ease-out), background 380ms, border-color 380ms',
  });

  const shapeRow = (X: number[], which: 'a' | 'b') => {
    const col = which === 'a' ? A_COL : B_COL;
    const items = [];
    for (let k = 0; k < n; k++) {
      const ax = res!.axes[k];
      const pad = which === 'a' ? ax.padA : ax.padB;
      const size = which === 'a' ? ax.a : ax.b;
      const origPos = k - (n - X.length); // posición en la forma original
      const leftAligned = origPos * (box + gap);
      const rightAligned = k * (box + gap);
      if (pad) {
        items.push(
          <div
            key={k}
            style={{
              ...boxStyle(
                phase >= 3 && (ax.out as number) > 1
                  ? { color: STRETCH, fill: mix(STRETCH, 10), dashed: true }
                  : { color: 'var(--line-strong)', fill: 'transparent', dashed: true },
              ),
              left: rightAligned,
              opacity: phase >= 2 ? 1 : 0,
              color: 'var(--ink-2)',
            }}
          >
            {phase >= 3 && (ax.out as number) > 1 ? <span style={{ color: 'var(--ink)' }}>1→{ax.out}</span> : '1'}
          </div>,
        );
        continue;
      }
      const stretched = phase >= 3 && size === 1 && (ax.out as number) > 1;
      const bad = phase >= 3 && ax.verdict === 'error';
      items.push(
        <div
          key={k}
          style={{
            ...boxStyle({
              color: bad ? 'var(--status-critical)' : stretched ? STRETCH : col,
              fill: bad ? mix('var(--status-critical)', 14) : stretched ? mix(STRETCH, 16) : mix(col, 12),
              strong: stretched || bad,
            }),
            left: phase >= 1 ? rightAligned : leftAligned,
          }}
        >
          {stretched ? `1→${ax.out}` : size}
        </div>,
      );
    }
    return items;
  };

  const resultRow = () =>
    res!.axes.map((ax, k) => (
      <div
        key={k}
        style={{
          ...boxStyle({
            color: ax.verdict === 'error' ? 'var(--status-critical)' : OUT,
            fill: ax.verdict === 'error' ? mix('var(--status-critical)', 14) : mix(OUT, 14),
            strong: true,
          }),
          left: k * (box + gap),
          opacity: phase >= 3 ? 1 : 0,
        }}
      >
        {ax.verdict === 'error' ? '✗' : ax.out}
      </div>
    ));

  const verdictText = (k: number) => {
    const ax = res!.axes[k];
    if (ax.verdict === 'error') return `${ax.a} ≠ ${ax.b}`;
    if (ax.verdict === 'stretchA') return en ? 'stretch A' : 'estira A';
    if (ax.verdict === 'stretchB') return en ? 'stretch B' : 'estira B';
    return en ? 'equal' : 'iguales';
  };

  const rowLabel = (t: string, color: string) => (
    <div style={{ width: 70, flex: 'none', fontSize: '0.8rem', color: 'var(--ink-2)', display: 'flex', alignItems: 'center', gap: 6, height: 34 }}>
      <span style={{ width: 10, height: 10, borderRadius: 3, background: color, flex: 'none' }} />
      {t}
    </div>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      controls={controls}
      readouts={readouts}
      onReset={() => apply('trap')}
      hint={en ? "Play or jump between the rule’s four steps. Enter your own shapes, for example 5, 1, 4 and 3, 1." : "Reproduce los cuatro pasos de la regla o salta entre ellos. Escribe tus propias formas, por ejemplo 5, 1, 4 y 3, 1."}
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <Legend
          items={[
            { label: en ? 'A axis' : 'eje de A', color: A_COL, kind: 'area' },
            { label: en ? 'B axis' : 'eje de B', color: B_COL, kind: 'area' },
            { label: en ? 'size-1 axis being stretched' : 'eje de tamaño 1 que se estira', color: STRETCH, kind: 'area' },
            { label: en ? 'result' : 'resultado', color: OUT, kind: 'area' },
          ]}
        />
        {!valid && (
          <Callout tone="warn">
            <RichText text={en ? "Enter each shape as comma-separated positive integers (up to 6 axes), for example `8, 1, 6, 1`. An empty shape is a scalar." : "Escribe cada forma como enteros positivos separados por comas (hasta 6 ejes), por ejemplo `8, 1, 6, 1`. Una forma vacía es un escalar."} />
          </Callout>
        )}
        {res && (
          <>
            <ol style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.8rem', color: 'var(--ink-3)', display: 'grid', gap: 2 }}>
              {(en ? ['Shapes as given', 'Align from the right', 'Pad with 1s on the left', 'Stretch size-1 axes'] : PHASES).map((t, i) => (
                <li key={t} style={{ color: i === phase ? 'var(--ink)' : i < phase ? 'var(--ink-2)' : 'var(--ink-3)', fontWeight: i === phase ? 650 : 400 }}>
                  {t}
                </li>
              ))}
            </ol>
            <div style={{ overflowX: 'auto', paddingBottom: 2 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 70 + rowW + 4 }}>
                <div style={{ display: 'flex' }}>
                  {rowLabel(`A ${phase < 2 ? shapeStr(A!) : ''}`, A_COL)}
                  <div style={{ position: 'relative', width: rowW, height: 34 }}>{shapeRow(A!, 'a')}</div>
                </div>
                <div style={{ display: 'flex' }}>
                  {rowLabel(`B ${phase < 2 ? shapeStr(B!) : ''}`, B_COL)}
                  <div style={{ position: 'relative', width: rowW, height: 34 }}>{shapeRow(B!, 'b')}</div>
                </div>
                <div style={{ display: 'flex', borderTop: '1px solid var(--line)', paddingTop: 8 }}>
                  {rowLabel(`A ${op} B`, OUT)}
                  <div style={{ position: 'relative', width: rowW, height: 34 }}>{resultRow()}</div>
                </div>
                <div style={{ display: 'flex', opacity: phase >= 3 ? 1 : 0, transition: 'opacity 380ms' }}>
                  <div style={{ width: 70, flex: 'none' }} />
                  <div style={{ position: 'relative', width: rowW, height: 16 }}>
                    {res.axes.map((ax, k) => (
                      <div
                        key={k}
                        style={{
                          position: 'absolute',
                          left: k * (box + gap) - 6,
                          width: box + 12,
                          textAlign: 'center',
                          fontSize: '0.68rem',
                          color: ax.verdict === 'error' ? 'var(--danger-ink)' : 'var(--ink-3)',
                          fontWeight: ax.verdict === 'error' ? 650 : 400,
                        }}
                      >
                        {verdictText(k)}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <Player locale={locale} stepper={stepper} label={(s) => en ? `step ${s + 1} of 4` : `paso ${s + 1} de 4`} />
            <Concrete A={A!} B={B!} op={op} phase={phase} width={width} preset={preset} en={en} />
            {phase >= 3 &&
              (res.ok ? (
                bothStretch ? (
                  <Callout tone="warn">
                    <RichText text={en ? `**No error, but both operands stretch** (on different axes): result ${shapeStr(res.shape!)} combines each A element with every B element, like an outer product. This is intended for pairwise distances; it is a bug if you expected elementwise operations.` : `**Sin error, pero los dos operandos se estiran** (en ejes distintos): el resultado ${shapeStr(res.shape!)} combina cada elemento de A con cada elemento de B, como un producto exterior. Es lo que quieres en distancias por pares; es un bug si esperabas una operación elemento a elemento.`} />
                  </Callout>
                ) : (
                  <Callout tone="good">
                    <RichText text={en ? `**Compatible.** Result ${shapeStr(res.shape!)}. No data are copied: stretched axes have stride 0.` : `**Compatibles.** Resultado ${shapeStr(res.shape!)}. Ningún dato se copia: los ejes estirados tienen stride 0.`} />
                  </Callout>
                )
              ) : (
                <Callout tone="warn">
                  <RichText
                    text={`**Error.** ${res.axes
                      .map((ax, k) => (ax.verdict === 'error' ? en ? `On axis ${k - n} (from the right), A is ${ax.a} and B is ${ax.b}: they differ and neither is 1.` : `En el eje ${k - n} (contando desde la derecha) A mide ${ax.a} y B mide ${ax.b}: son distintos y ninguno es 1.` : ''))
                      .filter(Boolean)
                      .join(' ')}`}
                  />
                </Callout>
              ))}
            {(PRESETS[preset].a === ta && PRESETS[preset].b === tb) && (
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-2)', lineHeight: 1.5 }}>
                <RichText text={en ? PRESETS_EN[preset].note : PRESETS[preset].note} />
              </div>
            )}
          </>
        )}
      </div>
    </Widget>
  );
}

/** Vista concreta para formas de hasta 2 ejes: valores, copias virtuales y resultado. */
function Concrete({ A, B, op, phase, width, preset, en }: { A: number[]; B: number[]; op: Op; phase: number; width: number; preset: string; en: boolean }) {
  if (A.length > 2 || B.length > 2) return null;
  const res = broadcastAxes(A, B);
  const pad2 = (X: number[]) => (X.length === 2 ? X : X.length === 1 ? [1, X[0]] : [1, 1]);
  const a2 = pad2(A);
  const b2 = pad2(B);
  const outShape = res.ok ? pad2(res.shape!) : null;
  const R = outShape ? outShape[0] : Math.max(a2[0], b2[0]);
  const C = outShape ? outShape[1] : Math.max(a2[1], b2[1]);
  if (R > 6 || C > 6) return null;
  const valA = (i: number, j: number) => 10 * (i * a2[1] + j + 1);
  const valB = (i: number, j: number) => i * b2[1] + j + 1;
  const cell = width < 420 ? 26 : 30;
  const showStretch = phase >= 3 && res.ok;
  const f = (x: number, y: number) => (op === '+' ? x + y : op === '−' ? x - y : x * y);
  const trapDiag = preset === 'trap' && res.ok && R === C;

  const grid = (rows: number, cols: number, real: [number, number], val: (i: number, j: number) => number, color: string, title: string) => {
    const rr = showStretch ? rows : real[0];
    const cc = showStretch ? cols : real[1];
    const w = cc * cell;
    const h = rr * cell;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>{title}</div>
        <svg width={w + 2} height={h + 2} role="img" aria-label={title} style={{ display: 'block' }}>
          {Array.from({ length: rr }, (_, i) =>
            Array.from({ length: cc }, (_, j) => {
              const isReal = i < real[0] && j < real[1];
              const si = real[0] === 1 ? 0 : i;
              const sj = real[1] === 1 ? 0 : j;
              return (
                <g key={`${i}-${j}`} opacity={isReal ? 1 : 0.55}>
                  <rect
                    x={j * cell + 1.5}
                    y={i * cell + 1.5}
                    width={cell - 3}
                    height={cell - 3}
                    rx={3}
                    fill={isReal ? mix(color, 16) : mix(STRETCH, 8)}
                    stroke={isReal ? color : STRETCH}
                    strokeDasharray={isReal ? undefined : '3 2'}
                    strokeWidth={1.3}
                  />
                  <text x={j * cell + cell / 2 + 0.5} y={i * cell + cell / 2 + 4} textAnchor="middle" fontSize={10.5} fontFamily="var(--font-mono)" fill="var(--ink)">
                    {val(si, sj)}
                  </text>
                </g>
              );
            }),
          )}
        </svg>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '10px 14px', padding: '6px 0' }}>
      {grid(R, C, a2 as [number, number], valA, A_COL, phase >= 2 ? `A ${en ? "as" : "como"} ${shapeStr(a2)}` : `A ${shapeStr(A)}`)}
      <span style={{ color: 'var(--ink-3)', fontSize: '1.1rem' }}>{op}</span>
      {grid(R, C, b2 as [number, number], valB, B_COL, phase >= 2 ? `B ${en ? "as" : "como"} ${shapeStr(b2)}` : `B ${shapeStr(B)}`)}
      {showStretch && outShape && (
        <>
          <span style={{ color: 'var(--ink-3)', fontSize: '1.1rem' }}>=</span>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>{`${en ? "result" : "resultado"} ${shapeStr(res.shape!)}`}</div>
            <svg width={C * cell + 2} height={R * cell + 2} role="img" aria-label={en ? "result" : "resultado"} style={{ display: 'block' }}>
              {Array.from({ length: R }, (_, i) =>
                Array.from({ length: C }, (_, j) => {
                  const va = valA(a2[0] === 1 ? 0 : i, a2[1] === 1 ? 0 : j);
                  const vb = valB(b2[0] === 1 ? 0 : i, b2[1] === 1 ? 0 : j);
                  const diag = trapDiag && i === j;
                  return (
                    <g key={`${i}-${j}`}>
                      <rect
                        x={j * cell + 1.5}
                        y={i * cell + 1.5}
                        width={cell - 3}
                        height={cell - 3}
                        rx={3}
                        fill={mix(OUT, diag ? 30 : 12)}
                        stroke={diag ? 'var(--ink)' : OUT}
                        strokeWidth={diag ? 2 : 1.2}
                      />
                      <text x={j * cell + cell / 2 + 0.5} y={i * cell + cell / 2 + 4} textAnchor="middle" fontSize={10.5} fontFamily="var(--font-mono)" fill="var(--ink)">
                        {signed(f(va, vb))}
                      </text>
                    </g>
                  );
                }),
              )}
            </svg>
          </div>
        </>
      )}
      {trapDiag && showStretch && (
        <div style={{ flexBasis: '100%', textAlign: 'center', fontSize: '0.78rem', color: 'var(--ink-2)' }}>
          {en ? 'Thick outline: the three desired differences. Dashed: virtual copies (no memory used).' : 'Contorno grueso: las tres diferencias que querías. Discontinuas: copias virtuales (no ocupan memoria).'}
        </div>
      )}
      {!trapDiag && showStretch && res.axes.some((x) => x.verdict === 'stretchA' || x.verdict === 'stretchB') && (
        <div style={{ flexBasis: '100%', textAlign: 'center', fontSize: '0.78rem', color: 'var(--ink-2)' }}>
          {en ? 'Dashed cells: virtual copies of the stretched axis (stride 0, no memory used).' : 'Celdas discontinuas: copias virtuales del eje estirado (stride 0, no ocupan memoria).'}
        </div>
      )}
    </div>
  );
}
