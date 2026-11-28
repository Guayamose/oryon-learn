import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth } from '@/widgets/kit';
import { OPS, blellochTrace, exclusiveRef, inputsFor, sameVal, px, txt, type OpKey, type Range, type ScanFrame, type Val } from './lib';

/*
  Interactivo 1 de m08-l26: «El scan de Blelloch».
  Pregunta: ¿cómo se calculan los n prefijos en 2 log₂ n rondas con solo 2(n − 1) operaciones, y qué exige al operador?
  Cada fila es el array tras una ronda: subida (reducción en árbol: la casilla derecha de cada bloque acumula el bloque),
  neutro en la raíz y bajada (cada nodo pasa su prefijo P al hijo izquierdo y P ⊕ L al derecho). La última fila es el
  scan exclusivo secuencial de referencia; se marcan coincidencias y diferencias. Con la vista de rangos se ve el
  invariante, que no depende del operador. Con la resta (no asociativa) el resultado falla; con funciones afines
  (asociativa, no conmutativa) funciona, salvo si se invierte el orden de la bajada.
*/

const C_UP = 'var(--viz-1)';
const C_DOWN = 'var(--viz-2)';
const C_COPY = 'var(--viz-3)';
const C_OK = 'var(--viz-3)';
const C_BAD = 'var(--viz-8)';
const soft = (c: string, p = 24) => `color-mix(in srgb, ${c} ${p}%, var(--viz-surface))`;

const showRange = (r: Range) => (r === null ? '∅' : r[0] === r[1] ? String(r[0]) : `${r[0]}..${r[1]}`);

function rowLabel(f: ScanFrame, en = false) {
  if (f.phase === 'input') return 'x';
  if (f.phase === 'up') return `↑ ${f.s}`;
  if (f.phase === 'clear') return en ? 'root' : 'raíz';
  return `↓ ${f.s}`;
}

function message(f: ScanFrame, last: boolean, mism: number, n: number, opKey: OpKey, swapped: boolean, witness: string, en = false): { tone: 'info' | 'good' | 'warn'; text: string } {
  if (en) {
    if (last) {
      if (mism === 0) return { tone: 'good', text: opKey === 'affine' ? `All ${n} cells match the sequential scan: affine composition is associative and the downsweep respects order (prefix on the left, $P \\oplus L$).` : `All ${n} cells match the sequential exclusive scan, with $2(n-1) = ${2 * (n - 1)}$ operations in $2\\log_2 n = ${2 * Math.log2(n)}$ rounds.` };
      if (opKey === 'sub') return { tone: 'warn', text: `${mism} of ${n} cells differ: subtraction is not associative${witness ? ` (${witness.replace('pero', 'but')})` : ''}, and the tree groups terms differently from the loop.` };
      return { tone: 'warn', text: swapped ? `${mism} of ${n} cells differ: for a noncommutative operator, $L \\oplus P$ is not $P \\oplus L$. The ranges are correct but in the wrong order.` : `${mism} of ${n} cells differ from the sequential scan.` };
    }
    if (f.phase === 'input') return { tone: 'info', text: 'Each cell stores its element. Subsequent rows show the array after each parallel round: all operations in a row are independent.' };
    if (f.phase === 'up') return { tone: 'info', text: `Upsweep, blocks of ${2 * f.s}: each block's right cell stores the block aggregate, $x_r \\leftarrow x_l \\oplus x_r$. This is tree reduction, and the last cell ends with the total.` };
    if (f.phase === 'clear') return { tone: 'info', text: 'The identity $e$ is placed at the root. Downsweep invariant: each node holds the aggregate of everything to the left of its subtree.' };
    return { tone: 'info', text: `Downsweep, blocks of ${2 * f.s}: the node passes its prefix $P$ to the left child and places $P \\oplus L$ in the right, where $L$ is the left subtree aggregate saved by the upsweep.` };
  }
  if (last) {
    if (mism === 0)
      return {
        tone: 'good',
        text:
          opKey === 'affine'
            ? `Las ${n} casillas coinciden con el scan secuencial: la composición de afines es asociativa, y la bajada respeta el orden (prefijo a la izquierda, $P \\oplus L$).`
            : `Las ${n} casillas coinciden con el scan exclusivo secuencial, con $2(n-1) = ${2 * (n - 1)}$ operaciones en $2\\log_2 n = ${2 * Math.log2(n)}$ rondas.`,
      };
    if (opKey === 'sub')
      return {
        tone: 'warn',
        text: `${mism} de ${n} casillas difieren: la resta no es asociativa${witness ? ` (${witness})` : ''}, y el árbol agrupa los términos de otra forma que el bucle.`,
      };
    return {
      tone: 'warn',
      text: swapped
        ? `${mism} de ${n} casillas difieren: con un operador no conmutativo, $L \\oplus P$ no es $P \\oplus L$. Los rangos son los correctos, pero en el orden equivocado.`
        : `${mism} de ${n} casillas difieren del scan secuencial.`,
    };
  }
  if (f.phase === 'input') return { tone: 'info', text: 'Cada casilla guarda su elemento. Las filas siguientes son el array tras cada ronda paralela: todas las operaciones de una fila son independientes.' };
  if (f.phase === 'up')
    return {
      tone: 'info',
      text: `Subida, bloques de ${2 * f.s}: la casilla derecha de cada bloque guarda el agregado del bloque, $x_r \\leftarrow x_l \\oplus x_r$. Es la reducción en árbol, y la última casilla acaba con el total.`,
    };
  if (f.phase === 'clear') return { tone: 'info', text: 'Se pone el neutro $e$ en la raíz. Invariante de la bajada: cada nodo guarda el agregado de todo lo que queda a la izquierda de su subárbol.' };
  return {
    tone: 'info',
    text: `Bajada, bloques de ${2 * f.s}: el nodo, con prefijo $P$, se lo pasa al hijo izquierdo y deja $P \\oplus L$ en el derecho, donde $L$ es el agregado del subárbol izquierdo que guardó la subida.`,
  };
}

export default function BlellochScan({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [opKey, setOpKey] = useState<OpKey>('sum');
  // sin elección explícita, 16 casillas en pantallas anchas y 8 en estrechas
  const [nPick, setN] = useState<8 | 16 | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const n: 8 | 16 = nPick ?? (W < 520 ? 8 : 16);
  const [view, setView] = useState<'vals' | 'ranges'>('vals');
  const [swapped, setSwapped] = useState(false);
  const [seed, setSeed] = useState(2);
  const op = OPS[opKey];
  const xs = useMemo(() => inputsFor(opKey, n, seed + (opKey === 'affine' ? 100 : 0)), [opKey, n, seed]);
  const frames = useMemo(() => blellochTrace(xs, op, swapped), [xs, op, swapped]);
  const ref = useMemo(() => exclusiveRef(xs, op), [xs, op]);
  const stepper = useStepper(frames.length, { interval: 1100, startAtEnd: true });
  const k = Math.min(stepper.step, frames.length - 1);
  const fr = frames[k];
  const last = k === frames.length - 1;
  const final = frames[frames.length - 1].vals;
  const match = final.map((v, i) => sameVal(v, ref[i]));
  const mism = match.filter((m) => !m).length;

  const labelW = 34;
  const cw = (W - labelW - 2) / n;
  const ch = 21;
  const gap = 11;
  const rowH = ch + gap;
  const rows = frames.length + 1;
  const H = rows * rowH + 6;
  const fs = cw < 24 ? 9 : cw < 30 ? 10 : 11.5;
  const show = (v: Val, r: Range) => (view === 'ranges' ? showRange(r) : op.show(v));

  // testigo de (no) asociatividad con tres elementos consecutivos del array
  let witness = '';
  for (let i = 0; i + 2 < n && !witness; i++) {
    const [a, b, c] = [xs[i], xs[i + 1], xs[i + 2]];
    const l = op.f(op.f(a, b), c);
    const r = op.f(a, op.f(b, c));
    if (!sameVal(l, r)) witness = `$(${op.show(a)} - ${op.show(b)}) - ${op.show(c)} = ${op.show(l)}$, pero $${op.show(a)} - (${op.show(b)} - ${op.show(c)}) = ${op.show(r)}$`.replace(/−/g, '-');
  }

  // recurrencia afín: x_n = F_n(0) por scan (exclusivo ⊕ último) y por bucle
  let rec: { scan: number; loop: number } | null = null;
  if (opKey === 'affine') {
    const incl = op.f(final[n - 1], xs[n - 1]);
    let x = 0;
    for (const f of xs) x = f[0] * x + f[1];
    rec = { scan: incl[1], loop: x };
  }

  const msg = message(fr, last, mism, n, opKey, swapped, witness, en);
  const rounds = fr.phase === 'input' ? 0 : fr.phase === 'up' ? Math.log2(fr.s) + 1 : fr.phase === 'clear' ? Math.log2(n) : Math.log2(n) + Math.log2(n / fr.s);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setOpKey('sum');
        setN(null);
        setView('vals');
        setSwapped(false);
        setSeed(2);
        stepper.setPlaying(false);
        stepper.setStep(frames.length - 1);
      }}
      hint={en ? 'Play from the start and change the operator. With “Ranges” you can see which part of the array each cell summarizes.' : 'Reproduce desde el principio y cambia de operador. Con «Rangos» verás qué trozo del array resume cada casilla.'}
      controls={
        <>
          <Segmented<OpKey>
            label={en ? 'Operator ⊕' : 'Operador ⊕'}
            value={opKey}
            options={[
              { value: 'sum', label: en ? 'Sum' : 'Suma' },
              { value: 'max', label: en ? 'Maximum' : 'Máximo' },
              { value: 'affine', label: en ? 'Affine' : 'Afín' },
              { value: 'sub', label: en ? 'Subtraction' : 'Resta' },
            ]}
            onChange={(v) => {
              setOpKey(v);
              stepper.setPlaying(false);
              stepper.setStep(100);
            }}
          />
          <Segmented<'vals' | 'ranges'>
            label={en ? 'Show' : 'Mostrar'}
            value={view}
            options={[
              { value: 'vals', label: en ? 'Values' : 'Valores' },
              { value: 'ranges', label: en ? 'Ranges' : 'Rangos' },
            ]}
            onChange={setView}
          />
          <Segmented<'8' | '16'>
            label={en ? 'Size n' : 'Tamaño n'}
            value={String(n) as '8' | '16'}
            options={[
              { value: '8', label: '8' },
              { value: '16', label: '16' },
            ]}
            onChange={(v) => {
              setN(Number(v) as 8 | 16);
              stepper.setStep(Number(v) === 8 ? 7 : 9);
            }}
          />
          <Toggle label={en ? 'Downsweep with reversed order, $L \\oplus P$' : 'Bajada con el orden invertido, $L \\oplus P$'} checked={swapped} onChange={setSwapped} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other data' : 'Otros datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Applications of $\\oplus$' : 'Aplicaciones de $\\oplus$'} value={`${fr.ops} ${en ? 'of' : 'de'} ${2 * (n - 1)}`} emphasis />
          <Readout label={en ? 'Parallel rounds' : 'Rondas paralelas'} value={`${rounds} ${en ? 'of' : 'de'} ${2 * Math.log2(n)}`} />
          <Readout label={en ? 'Matches with loop' : 'Coincidencias con el bucle'} value={`${n - mism} / ${n}`} color={mism ? C_BAD : C_OK} />
          <Readout label={en ? 'Associative operator' : 'Operador asociativo'} value={op.assoc ? (en ? 'yes' : 'sí') : 'no'} color={op.assoc ? C_OK : C_BAD} />
          <Readout label={en ? 'Commutative operator' : 'Operador conmutativo'} value={op.commut ? (en ? 'yes' : 'sí') : 'no'} />
          {rec && <Readout label={en ? '$x_n$ from $x_0 = 0$: scan / loop' : '$x_n$ desde $x_0 = 0$: scan / bucle'} value={`${rec.scan} / ${rec.loop}`.replace(/-/g, '−')} />}
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <Player locale={locale} stepper={stepper} label={(s) => en ? `row ${s} of ${frames.length - 1}` : `fila ${s} de ${frames.length - 1}`} />
        <svg width={W} height={H} role="img" aria-label={en ? 'Blelloch scan rounds over the array' : 'Rondas del scan de Blelloch sobre el array'} style={{ display: 'block', maxWidth: '100%', marginTop: 6 }}>
          {frames.map((f, ri) => {
            const y = ri * rowH + 4;
            const visible = ri <= k;
            const cur = ri === k && ri > 0;
            const written = new Map(f.writes.map((w) => [w.to, w.kind] as const));
            return (
              <g key={`r${ri}`} opacity={visible ? 1 : 0.16}>
                <text x={0} y={px(y + ch / 2 + 4)} style={{ ...txt, fontSize: 10.5, fontWeight: cur ? 700 : 500, fill: cur ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {rowLabel(f, en)}
                </text>
                {/* flechas desde la fila anterior */}
                {visible &&
                  ri > 0 &&
                  f.writes.flatMap((w, wi) =>
                    w.from
                      .filter((src) => src !== w.to)
                      .map((src) => (
                        <line
                          key={`a${wi}-${src}`}
                          x1={px(labelW + (src + 0.5) * cw)}
                          y1={px(y - gap + 1)}
                          x2={px(labelW + (w.to + 0.5) * cw)}
                          y2={px(y - 1)}
                          stroke={w.kind === 'copy' ? C_COPY : f.phase === 'up' ? C_UP : C_DOWN}
                          strokeWidth={cur ? 1.6 : 1}
                          opacity={cur ? 0.95 : 0.45}
                        />
                      )),
                  )}
                {f.vals.map((v, i) => {
                  const kind = written.get(i);
                  const col = kind === 'op' ? (f.phase === 'up' ? C_UP : C_DOWN) : kind === 'copy' ? C_COPY : kind === 'clear' ? 'var(--ink-3)' : null;
                  return (
                    <g key={i}>
                      <rect
                        x={px(labelW + i * cw + 1)}
                        y={y}
                        width={px(cw - 2)}
                        height={ch}
                        rx={3}
                        fill={col && visible ? soft(col, cur ? 34 : 18) : 'var(--viz-surface)'}
                        stroke={col && visible ? col : 'var(--line)'}
                        strokeWidth={col && cur ? 1.5 : 1}
                      />
                      {visible && (
                        <text x={px(labelW + (i + 0.5) * cw)} y={px(y + ch / 2 + fs / 2 - 1)} textAnchor="middle" style={{ ...txt, fontSize: fs, fill: 'var(--ink)', fontWeight: col ? 650 : 400 }}>
                          {show(v, f.ranges[i])}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {/* referencia secuencial */}
          {(() => {
            const y = frames.length * rowH + 4;
            return (
              <g>
                <line x1={labelW} x2={W} y1={px(y - gap / 2)} y2={px(y - gap / 2)} stroke="var(--line-strong)" strokeDasharray="3 3" />
                <text x={0} y={px(y + ch / 2 + 4)} style={{ ...txt, fontSize: 10.5, fontWeight: 600, fill: 'var(--ink-2)' }}>
                  {en ? 'loop' : 'bucle'}
                </text>
                {ref.map((v, i) => {
                  const st = last ? (match[i] ? C_OK : C_BAD) : 'var(--line)';
                  const exR: Range = i === 0 ? null : [0, i - 1];
                  return (
                    <g key={`ref${i}`}>
                      <rect x={px(labelW + i * cw + 1)} y={y} width={px(cw - 2)} height={ch} rx={3} fill={last && !match[i] ? soft(C_BAD, 20) : 'var(--surface-2)'} stroke={st} strokeWidth={last ? 1.6 : 1} />
                      <text x={px(labelW + (i + 0.5) * cw)} y={px(y + ch / 2 + fs / 2 - 1)} textAnchor="middle" style={{ ...txt, fontSize: fs, fill: 'var(--ink-2)' }}>
                        {view === 'ranges' ? showRange(exR) : op.show(v)}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })()}
        </svg>
        <Legend
          items={[
            { label: en ? 'upsweep: $x_r \\leftarrow x_l \\oplus x_r$' : 'subida: $x_r \\leftarrow x_l \\oplus x_r$', color: C_UP, kind: 'area' },
            { label: en ? 'downsweep: $x_r \\leftarrow P \\oplus L$' : 'bajada: $x_r \\leftarrow P \\oplus L$', color: C_DOWN, kind: 'area' },
            { label: en ? 'downsweep: $x_l \\leftarrow P$' : 'bajada: $x_l \\leftarrow P$', color: C_COPY, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
