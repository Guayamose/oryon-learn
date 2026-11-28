import { useMemo, useState, useEffect } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { FEN_N, FEN_START, bin, fenBuild, fenKthSteps, fenQuerySteps, fenUpdateSteps, log2floor, lowbit, px, sgn, type FenStep } from './lib';
import { englishRangeMessage } from './englishRangeMessage';

/*
  Interactivo 1 de m08-l10: los bits del árbol de Fenwick.
  Pregunta: ¿por qué basta con quitar o sumar el bit más bajo?
  Cada t[i] se dibuja como una franja que cubre (i − lowbit(i), i], en la fila de su lowbit. Una suma prefija recorre
  franjas que embaldosan (0, r] de derecha a izquierda; una actualización recorre exactamente las franjas que atraviesa la
  vertical de la posición p; la búsqueda del k-ésimo baja por potencias de dos. Debajo, la cadena de índices en binario.
*/

type Mode = 'query' | 'update' | 'kth';
const BITS = 5;
const MODE_COLOR: Record<Mode, string> = { query: 'var(--viz-1)', update: 'var(--viz-2)', kth: 'var(--viz-3)' };

export default function FenwickBits({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState<number[]>(FEN_START.slice());
  const [mode, setMode] = useState<Mode>('query');
  const [r, setR] = useState(13);
  const [p, setP] = useState(5);
  const [d, setD] = useState(2);
  const [k, setK] = useState(20);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const t = useMemo(() => fenBuild(a), [a]);
  const total = t[16];
  const kk = Math.min(k, total);
  const steps: FenStep[] = useMemo(() => {
    if (mode === 'query') return fenQuerySteps(t, r);
    if (mode === 'update') return fenUpdateSteps(t, p, d);
    return fenKthSteps(t, kk);
  }, [mode, t, r, p, d, kk]);
  const stepper = useStepper(steps.length, { interval: 1000, startAtEnd: true });
  // al cambiar los parámetros se muestra el resultado final; el reproductor permite repetirlo paso a paso
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(steps.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps]);
  const st = steps[Math.min(stepper.step, steps.length - 1)];
  const tt = st.t;
  const visitedSet = new Set(st.visited);
  const color = MODE_COLOR[mode];

  const reset = () => {
    setA(FEN_START.slice());
    setMode('query');
    setR(13);
    setP(5);
    setD(2);
    setK(20);
  };
  const commit = () => {
    const na = a.slice();
    na[p] += d;
    setA(na);
  };

  // ---------- geometría ----------
  const m = { l: 10, r: 10 };
  const plotW = w - m.l - m.r;
  const cw = plotW / FEN_N;
  const rowH = narrow ? 24 : 28;
  const top = 26;
  const barsBottom = top + 5 * rowH;
  const arrTop = barsBottom + 14;
  const cellH = narrow ? 26 : 30;
  const showBin = cw >= 36;
  const idxTop = arrTop + cellH + 4;
  const H = idxTop + (showBin ? 34 : 18);
  const colX = (j: number) => px(m.l + j * cw); // borde izquierdo de la columna j+1
  const rowY = (i: number) => px(top + (4 - log2floor(lowbit(i))) * rowH);
  const fs = narrow ? 10 : 12;

  // celdas del array resaltadas
  const covered = new Map<number, number>(); // posición -> orden del bloque que la cubre (consulta)
  if (mode === 'query') st.visited.forEach((i, ord) => {
    for (let j = i - lowbit(i) + 1; j <= i; j++) covered.set(j, ord);
  });
  const kthAns = mode === 'kth' ? st.pos + 1 : 0;
  const isLast = stepper.step === steps.length - 1;

  // lecturas
  const direct = a.slice(1, r + 1).reduce((x, y) => x + y, 0);
  const pop = r.toString(2).split('').filter((c) => c === '1').length;
  const lastStep = steps[steps.length - 1];

  // panel de bits del paso actual
  const cur = st.cur;
  const neg = cur ? ((1 << BITS) - cur) & ((1 << BITS) - 1) : 0;

  const chain = st.visited;
  const nextOf = (i: number) => (mode === 'query' ? i - lowbit(i) : i + lowbit(i));

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Choose the operation and its parameter; the player repeats it step by step. In “Update”, the vertical line marks the position: the bands it crosses are exactly those visited." : "Elige la operación y su parámetro; el reproductor la repite paso a paso. En «Actualizar», la vertical marca la posición: las franjas que atraviesa son justo las que se visitan."}
      controls={
        <>
          <Segmented
            label={en ? "Operation" : "Operación"}
            value={mode}
            options={[
              { value: 'query', label: en ? 'Prefix sum' : 'Suma prefija' },
              { value: 'update', label: en ? 'Update' : 'Actualizar' },
              { value: 'kth', label: en ? 'kth' : 'k-ésimo' },
            ]}
            onChange={setMode}
          />
          {mode === 'query' && <Slider label={en ? "Through index $r$" : "Hasta el índice $r$"} value={r} min={1} max={16} step={1} onChange={setR} format={(v) => String(v)} color={color} />}
          {mode === 'update' && (
            <>
              <Slider label={en ? "Position $p$" : "Posición $p$"} value={p} min={1} max={16} step={1} onChange={setP} format={(v) => String(v)} color={color} />
              <Slider label={en ? "Increment $\\delta$" : "Incremento $\\delta$"} value={d} min={-5} max={5} step={1} onChange={setD} format={sgn} color={color} />
              <Button variant="primary" onClick={commit} disabled={d === 0 || a[p] + d < 0} title={en ? "Commit the change to the array" : "Fija el cambio en el array"}>
                {en ? 'Apply to array' : 'Aplicar al array'}
              </Button>
            </>
          )}
          {mode === 'kth' && <Slider label={en ? "Target rank $k$" : "Rango $k$ buscado"} value={kk} min={1} max={total} step={1} onChange={setK} format={(v) => String(v)} color={color} />}
        </>
      }
      readouts={
        <>
          {mode === 'query' && (
            <>
              <Readout label={en ? "Accumulator" : "Acumulado"} value={String(st.acc)} color={color} emphasis />
              <Readout label={en ? "Direct sum $a_1 + \\dots + a_r$" : "Suma directa $a_1 + \\dots + a_r$"} value={String(direct)} />
              <Readout label={en ? "Accesses to $t$" : "Accesos a $t$"} value={String(lastStep.visited.length)} />
              <Readout label={en ? "Set bits in $r$" : "Bits a 1 de $r$"} value={`${pop}  (${bin(r, BITS)})`} />
            </>
          )}
          {mode === 'update' && (
            <>
              <Readout label={en ? "Accesses to $t$" : "Accesos a $t$"} value={String(lastStep.visited.length)} color={color} emphasis />
              <Readout label={en ? "Bands containing $p$" : "Franjas que contienen $p$"} value={String(Array.from({ length: FEN_N }, (_, j) => j + 1).filter((i) => i - lowbit(i) < p && p <= i).length)} />
              <Readout label={en ? "Bound $\\lfloor\\log_2 n\\rfloor + 1$" : "Cota $\\lfloor\\log_2 n\\rfloor + 1$"} value="5" />
            </>
          )}
          {mode === 'kth' && (
            <>
              <Readout label={en ? "Position / remainder" : "Posición / resto"} value={`${st.pos} / ${st.acc}`} color={color} />
              <Readout label={en ? "Answer" : "Respuesta"} value={isLast ? String(lastStep.pos + 1) : '…'} emphasis />
              <Readout label="Total $t[16]$" value={String(total)} />
              <Readout label={en ? "Accesses to $t$" : "Accesos a $t$"} value={String(lastStep.visited.length)} />
            </>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? "Responsibility bands of a Fenwick tree over a 16-element array" : "Franjas de responsabilidad del árbol de Fenwick sobre un array de 16 posiciones"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={m.l} y={14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {narrow ? 't[i] cubre (i − lowbit(i), i]' : 'Cada t[i] guarda la suma de su franja (i − lowbit(i), i]; la fila es su lowbit'}
          </text>
          {/* guías de fila: lowbit */}
          {[0, 1, 2, 3, 4].map((L) => (
            <g key={`row${L}`}>
              <line x1={m.l} x2={px(w - m.r)} y1={px(top + (4 - L) * rowH + rowH - 2)} y2={px(top + (4 - L) * rowH + rowH - 2)} stroke="var(--viz-grid)" strokeWidth={1} />
            </g>
          ))}
          {/* franjas */}
          {Array.from({ length: FEN_N }, (_, j) => j + 1).map((i) => {
            const x0 = colX(i - lowbit(i));
            const x1 = colX(i);
            const y = rowY(i);
            const vis = visitedSet.has(i);
            const isCur = i === cur;
            const rejected = mode === 'kth' && vis && st.visited.indexOf(i) >= 0 && (() => {
              // en el k-ésimo, un bloque probado y no tomado se dibuja con trazo discontinuo
              const idx = steps.findIndex((s) => s.cur === i);
              return idx >= 0 && idx <= stepper.step && steps[idx].taken === false;
            })();
            const fill = vis ? `color-mix(in srgb, ${color} ${isCur ? 60 : rejected ? 12 : 34}%, var(--viz-surface))` : 'var(--viz-surface)';
            return (
              <g key={`b${i}`}>
                <rect
                  x={px(x0 + 1.5)}
                  y={px(y + 2)}
                  width={px(x1 - x0 - 3)}
                  height={rowH - 6}
                  rx={4}
                  fill={fill}
                  stroke={isCur ? color : vis ? color : 'var(--ink-3)'}
                  strokeWidth={isCur ? 2.5 : vis ? 1.6 : 1}
                  strokeDasharray={rejected ? '4 3' : undefined}
                  opacity={vis || isCur ? 1 : 0.75}
                  style={{ transition: 'fill 0.3s' }}
                />
                <text x={px(x1 - 4)} y={px(y + rowH / 2)} textAnchor="end" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: fs, fontWeight: 600, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {tt[i]}
                </text>
                {x1 - x0 > 60 && (
                  <text x={px(x0 + 6)} y={px(y + rowH / 2)} dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: fs - 1, fill: 'var(--ink-3)' }}>
                    {`t[${i}]`}
                  </text>
                )}
              </g>
            );
          })}
          {/* vertical de la posición actualizada o borde derecho de la consulta */}
          {mode === 'update' && <line x1={px(colX(p - 1) + cw / 2)} x2={px(colX(p - 1) + cw / 2)} y1={top - 4} y2={arrTop + cellH} stroke={color} strokeWidth={2} strokeDasharray="5 3" />}
          {mode === 'query' && <line x1={colX(r)} x2={colX(r)} y1={top - 4} y2={arrTop + cellH} stroke={color} strokeWidth={1.5} strokeDasharray="3 3" />}
          {/* array */}
          {Array.from({ length: FEN_N }, (_, j) => j + 1).map((i) => {
            const ord = covered.get(i);
            let fill = 'var(--surface-sunken)';
            if (ord !== undefined) fill = `color-mix(in srgb, ${color} ${ord % 2 === 0 ? 30 : 14}%, var(--viz-surface))`;
            if (mode === 'update' && i === p) fill = `color-mix(in srgb, ${color} 40%, var(--viz-surface))`;
            if (mode === 'kth' && isLast && i === kthAns) fill = `color-mix(in srgb, ${color} 45%, var(--viz-surface))`;
            if (mode === 'kth' && i <= st.pos) fill = `color-mix(in srgb, ${color} 16%, var(--viz-surface))`;
            return (
              <g key={`a${i}`}>
                <rect x={px(colX(i - 1) + 1)} y={arrTop} width={px(cw - 2)} height={cellH} rx={4} fill={fill} stroke="var(--viz-grid)" />
                <text x={px(colX(i - 1) + cw / 2)} y={px(arrTop + cellH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: fs, fontWeight: 600, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {mode === 'update' && i === p && stepper.step > 0 ? a[i] + d : a[i]}
                </text>
                <text x={px(colX(i - 1) + cw / 2)} y={idxTop + 10} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10, fill: visitedSet.has(i) ? color : 'var(--ink-3)', fontWeight: visitedSet.has(i) ? 700 : 400, fontVariantNumeric: 'tabular-nums' }}>
                  {i}
                </text>
                {showBin && (
                  <text x={px(colX(i - 1) + cw / 2)} y={idxTop + 25} textAnchor="middle" style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fill: 'var(--ink-3)' }}>
                    {bin(i, BITS)}
                  </text>
                )}
              </g>
            );
          })}
          <text x={m.l} y={arrTop - 3} style={{ font: '500 0.68rem var(--font-sans)', fill: 'var(--ink-3)' }}>
            a[i]
          </text>
        </svg>

        {/* cadena de índices en binario */}
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '0.75rem', marginTop: '0.35rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>{en ? 'Index chain in binary' : 'Cadena de índices en binario'}</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', lineHeight: 1.6, minHeight: '4.8em' }}>
              {chain.length === 0 && <span style={{ color: 'var(--ink-3)' }}>{en ? 'none yet' : 'todavía ninguno'}</span>}
              {chain.map((i, ord) => {
                const b = bin(i, BITS);
                const lb = log2floor(lowbit(i));
                const nx = mode === 'kth' ? null : nextOf(i);
                return (
                  <div key={`c${ord}`} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <span style={{ display: 'inline-block', minWidth: '2.2em', textAlign: 'right', color: i === cur ? color : 'var(--ink)', fontWeight: 700 }}>{i}</span>
                    {' = '}
                    {b.split('').map((ch, j) => (
                      <span key={j} style={{ color: BITS - 1 - j === lb ? color : 'var(--ink-2)', fontWeight: BITS - 1 - j === lb ? 700 : 400, textDecoration: BITS - 1 - j === lb ? 'underline' : 'none' }}>
                        {ch}
                      </span>
                    ))}
                    {nx !== null && (
                      <span style={{ color: 'var(--ink-3)' }}>{`  ${mode === 'query' ? '−' : '+'} ${lowbit(i)} → ${nx}${mode === 'query' && nx === 0 ? (en ? ' (done)' : ' (fin)') : mode === 'update' && nx > FEN_N ? (en ? ' > 16 (done)' : ' > 16 (fin)') : ''}`}</span>
                    )}
                    {mode === 'kth' && <span style={{ color: 'var(--ink-3)' }}>{`  ${steps.find((s) => s.cur === i)?.taken ? (en ? 'taken' : 'se toma') : (en ? 'not taken' : 'no se toma')}`}</span>}
                  </div>
                );
              })}
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>{en ? 'Two’s complement at the current step' : 'Complemento a dos del paso actual'}</div>
            {cur ? (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', lineHeight: 1.6 }}>
                <div>{`   i = ${bin(cur, BITS)}   (${cur})`}</div>
                <div>{`  −i = ${bin(neg, BITS)}   (~i + 1)`}</div>
                <div style={{ color }}>{`i&−i = ${bin(lowbit(cur), BITS)}   (${lowbit(cur)})`}</div>
              </div>
            ) : (
              <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'Advance one step to see lowbit(i) calculated with 5 bits.' : 'Avanza un paso para ver el cálculo de lowbit(i) con 5 bits.'}</div>
            )}
          </div>
        </div>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: mode === 'query' ? (en ? 'band added' : 'franja sumada') : mode === 'update' ? (en ? 'band updated' : 'franja corregida') : (en ? 'block tested' : 'bloque probado'), color, kind: 'area' },
              { label: en ? 'band at current step' : 'franja del paso actual', color, kind: 'line' },
              ...(mode === 'kth' ? [{ label: en ? 'tested and not taken' : 'probado y no tomado', color, kind: 'dash' as const }] : []),
            ]}
          />
        </div>
        <div style={{ marginTop: '0.45rem' }}>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s} / ${steps.length - 1}`} />
        </div>
        <div style={{ marginTop: '0.4rem', minHeight: '2.9em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={en ? englishRangeMessage(st.msg) : st.msg} />
        </div>
      </div>
    </Widget>
  );
}
