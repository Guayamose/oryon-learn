import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { Widget, Button, Readout, Callout, RichText, ControlGroup, rng, useNarrow } from '@/widgets/kit';
import { H74_DATA, encode74, syndrome74 } from './lib';

/*
  Interactivo 2 de m07-l10: Hamming (7,4) en tres círculos.
  Pregunta: ¿cómo localiza un código lineal la posición de un error sin comparar con todas las palabras?
  Cada círculo es una comprobación de paridad (una fila de H) y debe contener un número par de unos. El lector elige
  los 4 bits de datos, la paridad se calcula sola, y pulsa cualquier bit del diagrama para invertirlo en el canal.
  Los círculos que fallan forman el síndrome, que en binario es exactamente la posición del bit erróneo (la columna de
  H que coincide). Con dos errores el síndrome señala una tercera posición y el decodificador corrige mal.
*/

// geometría del diagrama (unidades del viewBox)
const VBW = 360;
const VBH = 312;
const CIRCLES = [
  { cx: 140, cy: 128, label: 'círculo 1', s: 's₁', lx: 30, ly: 34, anchor: 'start' as const },
  { cx: 220, cy: 128, label: 'círculo 2', s: 's₂', lx: 330, ly: 34, anchor: 'end' as const },
  { cx: 180, cy: 197, label: 'círculo 3', s: 's₃', lx: 180, ly: 304, anchor: 'middle' as const },
];
const RC = 84;
const CCOL = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
/** posición (1..7) → coordenadas del bit en el diagrama */
const SPOT: Record<number, [number, number]> = {
  1: [96, 104],
  2: [264, 104],
  3: [180, 92],
  4: [180, 250],
  5: [134, 182],
  6: [226, 182],
  7: [180, 150],
};
const NAME: Record<number, string> = { 1: 'p₁', 2: 'p₂', 3: 'd₁', 4: 'p₃', 5: 'd₂', 6: 'd₃', 7: 'd₄' };
const POS = [1, 2, 3, 4, 5, 6, 7];
const D0 = [1, 0, 1, 1];
/** estado inicial: un error en la posición 5 (d₂), que hace fallar los círculos 1 y 3 */
const E0 = [0, 0, 0, 0, 1, 0, 0];

const mono: CSSProperties = { fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' };

function BitRow({ label, bits, mark, color, title }: { label: string; bits: number[]; mark?: (i: number) => 'err' | 'fix' | 'bad' | null; color?: string; title?: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '2.6rem repeat(7, minmax(0, 1fr))', alignItems: 'center', gap: 2 }} title={title}>
      <span style={{ font: '600 0.78rem var(--font-sans)', color: color ?? 'var(--ink-2)' }}>{label}</span>
      {bits.map((b, i) => {
        const m = mark?.(i) ?? null;
        const bg = m === 'err' ? 'color-mix(in srgb, var(--viz-8) 22%, transparent)' : m === 'fix' ? 'color-mix(in srgb, var(--viz-6) 22%, transparent)' : m === 'bad' ? 'color-mix(in srgb, var(--viz-8) 40%, transparent)' : 'var(--surface-2)';
        return (
          <span key={i} style={{ ...mono, textAlign: 'center', fontSize: '0.86rem', padding: '1px 0', borderRadius: 4, background: bg, color: 'var(--ink)' }}>
            {b}
          </span>
        );
      })}
    </div>
  );
}

export default function Hamming74Circles({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [d, setD] = useState<number[]>(D0);
  const [err, setErr] = useState<number[]>(E0);
  const g = useRef(rng(74));

  const c = useMemo(() => encode74(d), [d]);
  const r = c.map((b, i) => b ^ err[i]);
  const s = syndrome74(r);
  const pos = s[0] + 2 * s[1] + 4 * s[2];
  const corrected = r.map((b, i) => (pos === i + 1 ? b ^ 1 : b));
  const dHat = H74_DATA.map((p) => corrected[p - 1]);
  const nErr = err.reduce((a, b) => a + b, 0);
  const residual = corrected.map((b, i) => b ^ c[i]);
  const nResidual = residual.reduce((a, b) => a + b, 0);
  const dataWrong = dHat.filter((b, i) => b !== d[i]).length;

  const flip = (p: number) => setErr((e) => e.map((v, i) => (i === p - 1 ? v ^ 1 : v)));
  const randomErrors = (k: number) => {
    const idx = [0, 1, 2, 3, 4, 5, 6];
    for (let i = 6; i > 0; i--) {
      const j = Math.floor(g.current.uniform() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    const e = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < k; i++) e[idx[i]] = 1;
    setErr(e);
  };
  const reset = () => {
    setD(D0);
    setErr(E0);
    g.current = rng(74);
  };

  const status =
    nErr === 0
      ? { tone: 'good' as const, text: en ? 'No errors: all three circles have even parity and the syndrome is $000$. Select any diagram bit to flip it in the channel.' : 'Sin errores: los tres círculos tienen paridad par y el síndrome es $000$. Pulsa cualquier bit del diagrama para invertirlo en el canal.' }
      : nErr === 1
        ? { tone: 'good' as const, text: en ? `One error: the failing circles are exactly those containing position ${pos}, and the syndrome read in binary is that number. The decoder corrects it and recovers the data.` : `Un error: los círculos que fallan son exactamente los que contienen la posición ${pos}, y el síndrome, leído en binario, es ese número. El decodificador lo corrige y recupera los datos.` }
        : pos === 0
            ? { tone: 'warn' as const, text: en ? `${nErr} errors and syndrome $000$: the error pattern is a nonzero codeword and the receiver sees nothing. Undetected error: ${dataWrong} of 4 data bits are wrong.` : `${nErr} errores y síndrome $000$: el patrón de error es una palabra de código no nula y el receptor no ve nada. Error no detectado: ${dataWrong} de 4 bits de datos mal.` }
            : { tone: 'warn' as const, text: en ? `${nErr} errors: the syndrome points to position ${pos}, which ${err[pos - 1] ? 'was erroneous, but others remain' : 'was correct'}. After “correction” ${nResidual} bits remain wrong, including ${dataWrong} of 4 data bits: the decoder assumes the most likely error, a single-bit error.` : `${nErr} errores: el síndrome apunta a la posición ${pos}, que ${err[pos - 1] ? 'era una de las erróneas, pero quedan otras' : 'estaba bien'}. Tras «corregir» quedan ${nResidual} bits mal y ${dataWrong} de 4 bits de datos equivocados: el decodificador supone siempre el error más probable, el de un solo bit.` };

  const failed = [0, 1, 2].map((j) => s[j] === 1);
  const halo = { paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 } as const;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Choose data and select diagram bits to flip them. Circles with an odd number of ones form the syndrome." : "Elige los datos y pulsa los bits del diagrama para invertirlos. Los círculos con un número impar de unos forman el síndrome."}
      controls={
        <>
          <ControlGroup title={en ? "Data to send" : "Datos que se envían"}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {d.map((b, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setD((v) => v.map((x, j) => (j === i ? x ^ 1 : x)))}
                  aria-label={en ? `data bit d${i + 1}, value ${b}` : `bit de datos d${i + 1}, vale ${b}`}
                  style={{ ...mono, minWidth: 46, padding: '0.3rem 0.4rem', borderRadius: 8, border: '1.5px solid var(--viz-1)', background: b ? 'color-mix(in srgb, var(--viz-1) 18%, var(--surface))' : 'var(--surface)', color: 'var(--ink)', cursor: 'pointer', fontSize: '0.9rem' }}
                >
                  d{['₁', '₂', '₃', '₄'][i]} = {b}
                </button>
              ))}
            </div>
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => randomErrors(1)}>
              {en ? 'One random error' : 'Un error al azar'}
            </Button>
            <Button onClick={() => randomErrors(2)}>{en ? 'Two random errors' : 'Dos errores al azar'}</Button>
            <Button onClick={() => setErr([0, 0, 0, 0, 0, 0, 0])}>{en ? 'Clear errors' : 'Quitar errores'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Errors introduced" : "Errores introducidos"} value={String(nErr)} color={nErr ? 'var(--viz-8)' : undefined} />
          <Readout label={en ? "Syndrome $(s_3 s_2 s_1)$" : "Síndrome $(s_3 s_2 s_1)$"} value={`${s[2]}${s[1]}${s[0]}₂ = ${pos}`} emphasis />
          <Readout label={en ? "Position corrected" : "Posición que se corrige"} value={pos === 0 ? (en ? 'none' : 'ninguna') : `${pos} (${NAME[pos]})`} />
          <Readout label={en ? "Decoded data" : "Datos decodificados"} value={dHat.join(' ')} color={dataWrong ? 'var(--viz-8)' : 'var(--viz-6)'} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${VBW} ${VBH}`} style={{ display: 'block', width: '100%', maxWidth: 420, height: 'auto', margin: '0 auto' }} role="img" aria-label={en ? "Hamming (7,4) three-circle diagram with all seven bits" : "Diagrama de tres círculos de Hamming (7,4) con los siete bits"}>
            {CIRCLES.map((ci, j) => (
              <circle key={j} cx={ci.cx} cy={ci.cy} r={RC} fill={CCOL[j]} fillOpacity={failed[j] ? 0.2 : 0.04} stroke={CCOL[j]} strokeWidth={failed[j] ? 3.2 : 1.8} strokeDasharray={failed[j] ? '7 4' : undefined} />
            ))}
            {CIRCLES.map((ci, j) => (
              <text key={`t${j}`} x={ci.lx} y={ci.ly} textAnchor={ci.anchor} fontSize={12} fontWeight={700} fill={CCOL[j]} style={halo}>
                {ci.s}: {failed[j] ? (en ? 'odd ✗' : 'impar ✗') : (en ? 'even ✓' : 'par ✓')}
              </text>
            ))}
            {POS.map((p) => {
              const [x, y] = SPOT[p];
              const isData = H74_DATA.includes(p);
              const flipped = err[p - 1] === 1;
              const fixed = pos === p;
              return (
                <g
                  key={p}
                  role="button"
                  tabIndex={0}
                  aria-label={en ? `position ${p}, ${NAME[p]}, received ${r[p - 1]}${flipped ? ', flipped by channel' : ''}. Select to flip.` : `posición ${p}, ${NAME[p]}, recibido ${r[p - 1]}${flipped ? ', invertido por el canal' : ''}. Pulsa para invertir.`}
                  onClick={() => flip(p)}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      flip(p);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  {fixed && <circle cx={x} cy={y} r={23} fill="none" stroke="var(--viz-6)" strokeWidth={2.5} strokeDasharray="4 3" />}
                  <circle cx={x} cy={y} r={17} fill={flipped ? 'color-mix(in srgb, var(--viz-8) 30%, var(--viz-surface))' : 'var(--viz-surface)'} stroke={flipped ? 'var(--viz-8)' : isData ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={flipped ? 2.6 : 1.8} />
                  <text x={x} y={y + 5} textAnchor="middle" fontSize={16} fontWeight={700} fill="var(--ink)" style={mono}>
                    {r[p - 1]}
                  </text>
                  <text x={x} y={y - (fixed ? 27 : 22)} textAnchor="middle" fontSize={10.5} fill={isData ? 'var(--viz-1)' : 'var(--ink-2)'} fontWeight={600} style={halo}>
                    {NAME[p]} · {p}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: 4 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '2.6rem repeat(7, minmax(0, 1fr))', gap: 2 }}>
            <span />
            {POS.map((p) => (
              <span key={p} style={{ ...mono, textAlign: 'center', fontSize: '0.72rem', color: H74_DATA.includes(p) ? 'var(--viz-1)' : 'var(--ink-3)' }}>
                {p}
              </span>
            ))}
          </div>
          <BitRow label="c" bits={c} title={en ? "sent word" : "palabra enviada"} />
          <BitRow label="e" bits={err} mark={(i) => (err[i] ? 'err' : null)} color="var(--viz-8)" title={en ? "channel error pattern" : "patrón de error del canal"} />
          <BitRow label="r" bits={r} mark={(i) => (err[i] ? 'err' : null)} title={en ? "received word r = c ⊕ e" : "palabra recibida r = c ⊕ e"} />
          <BitRow label="ĉ" bits={corrected} mark={(i) => (residual[i] ? 'bad' : pos === i + 1 ? 'fix' : null)} title={en ? "corrected word" : "palabra corregida"} />
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.45rem 0 0.1rem' }}>{en ? 'Parity-check matrix H: column j is j in binary' : 'Matriz de comprobación H: la columna j es j en binario'}</div>
          {[0, 1, 2].map((j) => (
            <div key={j} style={{ display: 'grid', gridTemplateColumns: '2.6rem repeat(7, minmax(0, 1fr))', gap: 2, alignItems: 'center' }}>
              <span style={{ font: '600 0.78rem var(--font-sans)', color: CCOL[j] }}>
                {CIRCLES[j].s} = {s[j]}
              </span>
              {POS.map((p) => {
                const hl = pos === p;
                return (
                  <span key={p} style={{ ...mono, textAlign: 'center', fontSize: '0.86rem', borderRadius: 4, padding: '1px 0', background: hl ? 'color-mix(in srgb, var(--viz-6) 24%, transparent)' : 'transparent', color: (p >> j) & 1 ? 'var(--ink)' : 'var(--ink-3)', fontWeight: (p >> j) & 1 ? 700 : 400 }}>
                    {(p >> j) & 1}
                  </span>
                );
              })}
            </div>
          ))}
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginTop: '0.3rem', lineHeight: 1.4 }}>
            <RichText text={en ? "$\\vb{s} = \\mat{H}\\vb{r} = \\mat{H}\\vb{e} \\pmod 2$: the syndrome depends only on the error, never on the data." : "$\\vb{s} = \\mat{H}\\vb{r} = \\mat{H}\\vb{e} \\pmod 2$: el síndrome solo depende del error, nunca de los datos."} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
