import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper, Tex } from '@/widgets/kit';
import { useMounted, useElementWidth, divFill, r2 } from './lib';

/*
  Strassen como tensor de rango 7.
  Pregunta: ¿por qué «número mínimo de multiplicaciones» y «rango de un tensor» son la misma cosa?
  El tensor T del producto de matrices 2×2 tiene 64 casillas (entrada de A, entrada de B, entrada de C) y 8 unos: T[p,q,r] = 1
  si a_p b_q aparece en c_r. Cada multiplicación m = (Σ uₚaₚ)(Σ v_q b_q) que se suma a las c_r con coeficientes w_r es un tensor
  de rango uno u∘v∘w. El lector suma los términos uno a uno: con el algoritmo de la escuela cada término pone un 1; con
  Strassen, cada término ensucia varias casillas con ±1 y las sobras se cancelan al final. Las dos sumas dan exactamente T.
*/

type Term = { u: number[]; v: number[]; w: number[] };
type Algo = 'std' | 'strassen';

const IDX = ['11', '12', '21', '22'];

const STD: Term[] = [];
for (const [i, k] of [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
])
  for (const j of [0, 1]) {
    const u = [0, 0, 0, 0], v = [0, 0, 0, 0], w = [0, 0, 0, 0];
    u[2 * i + j] = 1;
    v[2 * j + k] = 1;
    w[2 * i + k] = 1;
    STD.push({ u, v, w });
  }

const STRASSEN: Term[] = [
  { u: [1, 0, 0, 1], v: [1, 0, 0, 1], w: [1, 0, 0, 1] },
  { u: [0, 0, 1, 1], v: [1, 0, 0, 0], w: [0, 0, 1, -1] },
  { u: [1, 0, 0, 0], v: [0, 1, 0, -1], w: [0, 1, 0, 1] },
  { u: [0, 0, 0, 1], v: [-1, 0, 1, 0], w: [1, 0, 1, 0] },
  { u: [1, 1, 0, 0], v: [0, 0, 0, 1], w: [-1, 1, 0, 0] },
  { u: [-1, 0, 1, 0], v: [1, 1, 0, 0], w: [0, 0, 0, 1] },
  { u: [0, 1, 0, -1], v: [0, 0, 1, 1], w: [1, 0, 0, 0] },
];

// tensor objetivo
const T: number[][][] = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => [0, 0, 0, 0]));
for (const t of STD) {
  const p = t.u.indexOf(1), q = t.v.indexOf(1), r = t.w.indexOf(1);
  T[p][q][r] = 1;
}

function lin(vec: number[], sym: string) {
  const parts = vec.map((x, i) => (x === 0 ? '' : `${x < 0 ? '-' : '+'} ${sym}_{${IDX[i]}}`)).filter(Boolean);
  let s = parts.join(' ');
  if (s.startsWith('+ ')) s = s.slice(2);
  return parts.length > 1 ? `(${s})` : s;
}
function dest(w: number[]) {
  return w
    .map((x, i) => (x === 0 ? '' : `${x < 0 ? '-' : '+'}c_{${IDX[i]}}`))
    .filter(Boolean)
    .join(',\\ ');
}

/** Interactivo de m02-l20: el tensor del producto 2×2 como suma de 8 (escuela) o 7 (Strassen) tensores de rango uno. */
export default function StrassenTensor({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner en={locale === 'en'} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ en }: { en: boolean }) {
  const [algo, setAlgo] = useState<Algo>('std');
  const terms = algo === 'std' ? STD : STRASSEN;
  const R = terms.length;
  const stepper = useStepper(R + 1, { interval: 1300, startAtEnd: true });
  const t = Math.min(stepper.step, R);
  const [hover, setHover] = useState<{ p: number; q: number; r: number } | null>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>(560);

  const S = useMemo(() => {
    const s = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => [0, 0, 0, 0]));
    for (let k = 0; k < t; k++) {
      const { u, v, w } = terms[k];
      for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) for (let r = 0; r < 4; r++) s[p][q][r] += u[p] * v[q] * w[r];
    }
    return s;
  }, [terms, t]);

  let wrong = 0, sq = 0;
  for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) for (let r = 0; r < 4; r++) {
    const d = S[p][q][r] - T[p][q][r];
    if (d !== 0) wrong++;
    sq += d * d;
  }
  const last = t > 0 ? terms[t - 1] : null;

  const twoRows = width < 520;
  const label = 34;
  const gapX = twoRows ? 16 : 12;
  const perRow = twoRows ? 2 : 4;
  const cell = Math.max(18, Math.min(40, Math.floor((width - label - gapX * (perRow - 1) - 4) / (4 * perRow))));
  const sliceW = 4 * cell;
  const head = 30;
  const rows = twoRows ? 2 : 1;
  const svgW = label + perRow * sliceW + (perRow - 1) * gapX + 2;
  const svgH = rows * (head + sliceW) + (rows - 1) * 14 + 2;

  const switchAlgo = (a: Algo) => {
    setAlgo(a);
    stepper.setStep(0);
    stepper.setPlaying(true);
  };

  // contribuciones a la casilla señalada
  const contrib = hover
    ? terms
        .slice(0, t)
        .map((tm, k) => ({ k, val: tm.u[hover.p] * tm.v[hover.q] * tm.w[hover.r] }))
        .filter((c) => c.val !== 0)
    : [];

  // fórmulas de C con los términos ya sumados
  const cForm = IDX.map((ix, r) => {
    const parts = terms
      .slice(0, t)
      .map((tm, k) => (tm.w[r] === 0 ? '' : `${tm.w[r] < 0 ? '-' : '+'} m_{${k + 1}}`))
      .filter(Boolean);
    let s = parts.join(' ');
    if (s.startsWith('+ ')) s = s.slice(2);
    return `c_{${ix}} &= ${s || '0'}`;
  });

  const done = t === R && wrong === 0;

  return (
    <Widget
      hint={en ? "Play or advance term by term. Point at a cell to see which products touch it; select a term to jump to it." : "Reproduce o avanza término a término. Señala una casilla para ver qué productos la tocan; pulsa un término para saltar a él."}
      onReset={() => {
        setAlgo('std');
        stepper.setPlaying(false);
        stepper.setStep(STD.length);
      }}
      controls={
        <>
          <Segmented
            label={en ? "Algorithm" : "Algoritmo"}
            value={algo}
            onChange={switchAlgo}
            options={[
              { value: 'std', label: en ? 'School method (8)' : 'Escuela (8)' },
              { value: 'strassen', label: 'Strassen (7)' },
            ]}
          />
          <Player stepper={stepper} label={(s) => (s === 0 ? (en ? 'Empty sum' : 'Suma vacía') : `${Math.min(s, R)} ${en ? 'of' : 'de'} ${R} ${en ? 'products' : 'productos'}`)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "scalar multiplications used" : "multiplicaciones escalares usadas"} value={`${t}`} emphasis />
          <Readout label={en ? "cells not yet matching $\\mat{\\mathcal{T}}$" : "casillas que aún no coinciden con $\\mat{\\mathcal{T}}$"} value={`${wrong} ${en ? 'of' : 'de'} 64`} />
          <Readout label="$\norm{\mat{\mathcal{T}} - \sum_{k \le t} \vb{u}_k\circ\vb{v}_k\circ\vb{w}_k}_F^2$" value={`${sq}`} />
          {hover && (
            <Readout
              label={`${en ? 'cell' : 'casilla'} $(a_{${IDX[hover.p]}}, b_{${IDX[hover.q]}}, c_{${IDX[hover.r]}})$`}
              value={contrib.length === 0 ? '0' : `${contrib.map((c) => `${c.val > 0 ? '+' : '−'}${Math.abs(c.val)} (m${c.k + 1})`).join(' ')} = ${S[hover.p][hover.q][hover.r]}`.replace('-', '−')}
            />
          )}
          <div style={{ fontSize: '0.86rem', overflowX: 'auto', minWidth: 0 }}>
            <Tex display>{`\\begin{aligned} ${cForm.join(' \\\\ ')} \\end{aligned}`}</Tex>
          </div>
          <Callout tone={done ? 'good' : 'info'}>
            <RichText
              text={
                en ? (done
                  ? algo === 'std'
                    ? 'Eight rank-one terms, each a $1$ in its place: $\\mat{\\mathcal{T}}$ has rank $\\le 8$. Try Strassen.'
                    : 'Seven terms sum to **exactly** $\\mat{\\mathcal{T}}$: rank $\\le 7$. All extra cells canceled.'
                  : algo === 'strassen' && t > 0
                    ? 'Each Strassen term fills several cells with $\\pm 1$; the extras cancel with later terms.'
                    : 'Outlines mark the $8$ ones of $\\mat{\\mathcal{T}}$: $a_p b_q$ appears in $c_r$.')
                : done
                  ? algo === 'std'
                    ? 'Ocho términos de rango uno, cada uno un $1$ en su sitio: $\\mat{\\mathcal{T}}$ tiene rango $\\le 8$. Prueba con Strassen.'
                    : 'Siete términos y la suma es **exactamente** $\\mat{\\mathcal{T}}$: rango $\\le 7$. Todas las casillas sobrantes se han cancelado.'
                  : algo === 'strassen' && t > 0
                    ? 'Cada término de Strassen ensucia varias casillas con $\\pm 1$; las que sobran se cancelarán con términos posteriores.'
                    : 'Los recuadros marcan los $8$ unos de $\\mat{\\mathcal{T}}$: $a_p b_q$ aparece en $c_r$.'
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ marginBottom: 6 }}>
          <Legend
            items={[
              { label: en ? 'value $+1$' : 'valor $+1$', color: 'var(--div-pos)', kind: 'area' },
              { label: en ? 'value $-1$' : 'valor $-1$', color: 'var(--div-neg)', kind: 'area' },
              { label: en ? 'one in $\\mat{\\mathcal{T}}$ (target)' : 'uno de $\\mat{\\mathcal{T}}$ (objetivo)', color: 'var(--ink)', kind: 'line' },
              { label: en ? 'touched by last term' : 'tocada por el último término', color: 'var(--viz-5)', kind: 'line' },
            ]}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <svg width={svgW} height={svgH} role="img" aria-label={en ? "slices of the matrix multiplication tensor" : "cortes del tensor del producto de matrices"} style={{ display: 'block', overflow: 'visible' }} onPointerLeave={() => setHover(null)}>
            {[0, 1, 2, 3].map((r) => {
              const row = twoRows ? Math.floor(r / 2) : 0;
              const col = twoRows ? r % 2 : r;
              const ox = label + col * (sliceW + gapX);
              const oy = row * (head + sliceW + 14);
              return (
                <g key={r} transform={`translate(${ox} ${oy})`}>
                  <foreignObject x={0} y={0} width={sliceW} height={18}>
                    <div style={{ textAlign: 'center', fontSize: 12.5, lineHeight: '18px', color: 'var(--ink)' }}>
                      <Tex>{`c_{${IDX[r]}}`}</Tex>
                    </div>
                  </foreignObject>
                  {IDX.map((b, q) => (
                    <text key={b} x={r2(q * cell + cell / 2)} y={head - 3} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)" fontFamily="var(--font-sans)">
                      {`b${b}`}
                    </text>
                  ))}
                  {(col === 0) &&
                    IDX.map((a, p) => (
                      <text key={a} x={-6} y={r2(head + p * cell + cell / 2 + 3.5)} textAnchor="end" fontSize={9.5} fill="var(--ink-3)" fontFamily="var(--font-sans)">
                        {`a${a}`}
                      </text>
                    ))}
                  <rect x={0} y={head} width={sliceW} height={sliceW} rx={4} fill="none" stroke="var(--line)" />
                  {[0, 1, 2, 3].map((p) =>
                    [0, 1, 2, 3].map((q) => {
                      const v = S[p][q][r];
                      const target = T[p][q][r] === 1;
                      const touched = last && last.u[p] * last.v[q] * last.w[r] !== 0;
                      const isH = hover && hover.p === p && hover.q === q && hover.r === r;
                      const x = q * cell, y = head + p * cell;
                      return (
                        <g key={`${p}-${q}`} onPointerEnter={() => setHover({ p, q, r })} style={{ cursor: 'crosshair' }}>
                          <rect x={x + 1.5} y={y + 1.5} width={cell - 3} height={cell - 3} rx={3} fill={v === 0 ? 'var(--surface-2)' : divFill(v, 1.25)} stroke={target ? 'var(--ink)' : isH ? 'var(--ink-3)' : 'none'} strokeWidth={target ? 1.75 : 1} />
                          {touched && <rect x={x + 0.25} y={y + 0.25} width={cell - 0.5} height={cell - 0.5} rx={4.5} fill="none" stroke="var(--viz-5)" strokeWidth={2.5} />}
                          {v !== 0 && (
                            <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 4)} textAnchor="middle" fontSize={cell >= 24 ? 11 : 9.5} fontWeight={600} fill={Math.abs(v) >= 1 ? 'white' : 'var(--ink)'} fontFamily="var(--font-sans)" style={{ pointerEvents: 'none' }}>
                              {v > 0 ? `${v}` : `−${-v}`}
                            </text>
                          )}
                        </g>
                      );
                    }),
                  )}
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12, justifyContent: 'center' }}>
          {terms.map((tm, k) => {
            const on = k < t;
            const cur = k === t - 1;
            return (
              <button
                key={k}
                type="button"
                onClick={() => {
                  stepper.setPlaying(false);
                  stepper.setStep(k + 1);
                }}
                aria-pressed={on}
                style={{
                  font: 'inherit',
                  fontSize: '0.8rem',
                  padding: '4px 8px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  border: `1.5px solid ${cur ? 'var(--accent)' : 'var(--line)'}`,
                  background: on ? 'var(--accent-soft)' : 'var(--surface)',
                  color: 'var(--ink)',
                  opacity: on ? 1 : 0.6,
                }}
              >
                <Tex>{`m_{${k + 1}} = ${lin(tm.u, 'a')}${lin(tm.v, 'b')} \\;\\to\\; ${dest(tm.w)}`}</Tex>
              </button>
            );
          })}
        </div>
      </div>
    </Widget>
  );
}
