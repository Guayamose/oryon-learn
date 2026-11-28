import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Button, Toggle, Readout, Callout, Legend, RichText, Player, useStepper, useWidth, VIZ, ROLE } from '@/widgets/kit';
import { partitions, conjugate, durfee, isDistinct, oddPart, halveEvens, px, prefersReducedMotion, useMounted } from './lib';

/*
  Interactivo 4 de m01-l13: diagramas de Ferrers y biyecciones.
  Pregunta: ¿qué se ve en un diagrama de Ferrers que no se ve en la lista de partes?
  Modo «Conjugada»: el diagrama de λ, editable (pulsa una esquina para quitar una casilla o un hueco punteado para
  añadirla), y la reflexión en la diagonal que da la partición conjugada λ'. El cuadrado de Durfee (azul) queda fijo;
  el brazo (naranja) y la pierna (aguamarina) se intercambian: por eso «a lo sumo k partes» y «partes ≤ k» se cuentan igual.
  Modo «Glaisher»: una partición en partes distintas se convierte, paso a paso, en una en partes impares partiendo cada
  parte par en dos mitades. El color de cada fila es su parte impar m (d = 2^e · m), que no cambia en todo el proceso.
  Hacia atrás, el mismo reproductor fusiona parejas iguales: la biyección inversa.
*/

type Mode = 'conj' | 'glaisher';
const DEFAULT_L = [6, 4, 3, 1, 1];
const DEFAULT_G = 15;
const DEFAULT_MU_IDX = partitions(DEFAULT_G).filter(isDistinct).findIndex((p) => p.join(',') === '6,5,4');
const MAXN = 24;

const oddColor = (m: number) => VIZ(Math.min(8, (m + 1) / 2));

export default function PartitionFerrers({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('conj');
  const [lam, setLam] = useState<number[]>(DEFAULT_L);
  const [reflected, setReflected] = useState(false);
  const [gn, setGn] = useState(DEFAULT_G);
  const [gIdx, setGIdx] = useState(DEFAULT_MU_IDX);
  const [ref, width] = useWidth<HTMLDivElement>(520, 240);

  /* ---------------- modo conjugada ---------------- */
  const n = lam.reduce((s, x) => s + x, 0);
  const conj = useMemo(() => conjugate(lam), [lam]);
  const d = durfee(lam);
  const all = useMemo(() => partitions(n), [n]);
  const idx = all.findIndex((p) => p.length === lam.length && p.every((x, i) => x === lam[i]));
  const selfConj = conj.length === lam.length && conj.every((x, i) => x === lam[i]);

  const dim = Math.max(lam[0] ?? 1, lam.length) + 1;
  const cell = Math.max(14, Math.min(40, Math.floor((Math.min(width, 560) - 40) / (dim + 1))));
  const off = 26; // margen para las etiquetas
  const svgSize = off + dim * cell + 8;

  const removable = (i: number) => lam[i] > (lam[i + 1] ?? 0);
  const addableRows = Array.from({ length: lam.length + 1 }, (_, i) => i).filter((i) => i === 0 || (lam[i - 1] ?? 0) > (lam[i] ?? 0));
  const removeAt = (i: number) => {
    if (!removable(i) || n <= 1) return;
    setLam((l) => l.map((x, k) => (k === i ? x - 1 : x)).filter((x) => x > 0));
  };
  const addAt = (i: number) => {
    if (n >= MAXN) return;
    setLam((l) => (i === l.length ? [...l, 1] : l.map((x, k) => (k === i ? x + 1 : x))));
  };
  const go = (k: number) => {
    const p = all[(k + all.length) % all.length];
    setLam(p);
  };
  const setN = (m: number) => {
    const ps = partitions(m);
    setLam(ps[Math.floor(ps.length / 3)]);
  };

  const region = (i: number, j: number) => (i < d && j < d ? 'durfee' : i < d ? 'arm' : 'leg');
  const regionColor = { durfee: ROLE.u, arm: ROLE.e1, leg: ROLE.e2 } as const;
  const mounted = useMounted();
  const anim = mounted && prefersReducedMotion() ? 'none' : 'transform 650ms cubic-bezier(.4,.1,.2,1)';

  /* ---------------- modo Glaisher ---------------- */
  const distinctList = useMemo(() => partitions(gn).filter(isDistinct), [gn]);
  const oddCount = useMemo(() => partitions(gn).filter((p) => p.every((x) => x % 2 === 1)).length, [gn]);
  const mu = distinctList[Math.min(gIdx, distinctList.length - 1)];
  const chain = useMemo(() => {
    const out = [mu];
    while (out[out.length - 1].some((x) => x % 2 === 0)) out.push(halveEvens(out[out.length - 1]));
    return out;
  }, [mu]);
  const stepper = useStepper(chain.length, { interval: 1100 });
  const cur = chain[Math.min(stepper.step, chain.length - 1)];
  const curStep = Math.min(stepper.step, chain.length - 1);
  // columnas: una por paso de la cadena, de anchura proporcional a su mayor parte
  const GAP = 26;
  const LABEL = 34;
  const sumMax = chain.reduce((acc, p) => acc + p[0], 0);
  const gCell = Math.max(7, Math.min(24, Math.floor((width - chain.length * LABEL - (chain.length - 1) * GAP - 8) / sumMax)));
  const rowGap = Math.max(2, Math.round(gCell * 0.18));
  const colW = chain.map((p) => p[0] * gCell + LABEL);
  const colX = colW.map((_, s) => 5 + colW.slice(0, s).reduce((a, b) => a + b + GAP, 0));
  const chainW = Math.min(width, colX[colX.length - 1] + colW[colW.length - 1] + 4);
  const chainH = 26 + Math.max(...chain.map((p) => p.length)) * (gCell + rowGap) + 6;

  const reset = () => {
    if (mode === 'conj') {
      setLam(DEFAULT_L);
      setReflected(false);
    } else {
      setGn(DEFAULT_G);
      setGIdx(DEFAULT_MU_IDX);
      stepper.reset();
    }
  };

  const fmtP = (p: number[]) => (p.length ? `(${p.join(', ')})` : '∅');
  // lecturas en TeX; con muchas partes, notación de multiplicidades (5, 3^2, 1^4) para que no se desborden
  const texP = (p: number[]) => {
    if (!p.length) return String.raw`\varnothing`;
    if (p.length <= 6) return `(${p.join(',\\ ')})`;
    const groups: string[] = [];
    for (let i = 0; i < p.length; ) {
      let j = i;
      while (j < p.length && p[j] === p[i]) j++;
      groups.push(j - i > 1 ? `${p[i]}^{${j - i}}` : String(p[i]));
      i = j;
    }
    return `(${groups.join(',\\ ')})`;
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={
        en ? (mode === 'conj' ? 'Select a corner (circle) to remove a cell or a dotted gap to add one. Enable reflection to see the conjugate.' : 'Play the steps: each even part splits into halves. Backwards, equal pairs merge.') : mode === 'conj'
          ? 'Pulsa una esquina (círculo) para quitar una casilla o un hueco punteado para añadirla. Activa la reflexión para ver la conjugada.'
          : 'Reproduce los pasos: cada parte par se parte en dos mitades. Hacia atrás, las parejas iguales se fusionan.'
      }
      controls={
        <>
          <Segmented
            label={en ? 'Mode' : 'Modo'}
            value={mode}
            options={[
              { value: 'conj', label: en ? 'Conjugate' : 'Conjugada' },
              { value: 'glaisher', label: 'Glaisher' },
            ]}
            onChange={(m: Mode) => setMode(m)}
          />
          {mode === 'conj' ? (
            <>
              <Slider label="$n$" value={n} min={1} max={MAXN} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <Button onClick={() => go(idx - 1)}>{en ? 'Previous' : 'Anterior'}</Button>
                <Button onClick={() => go(idx + 1)}>{en ? 'Next' : 'Siguiente'}</Button>
              </div>
              <Toggle label={en ? 'Reflect across the diagonal ($\\lambda \\mapsto \\lambda\'$)' : 'Reflejar en la diagonal ($\\lambda \\mapsto \\lambda\'$)'} checked={reflected} onChange={setReflected} />
            </>
          ) : (
            <>
              <Slider
                label="$n$"
                value={gn}
                min={1}
                max={15}
                step={1}
                onChange={(v) => {
                  setGn(Math.round(v));
                  setGIdx(0);
                  stepper.reset();
                }}
                format={(v) => String(Math.round(v))}
              />
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <Button
                  onClick={() => {
                    setGIdx((k) => (k - 1 + distinctList.length) % distinctList.length);
                    stepper.reset();
                  }}
                >
                  {en ? 'Previous' : 'Anterior'}
                </Button>
                <Button
                  onClick={() => {
                    setGIdx((k) => (k + 1) % distinctList.length);
                    stepper.reset();
                  }}
                >
                  {en ? 'Next' : 'Siguiente'}
                </Button>
              </div>
              <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s} ${en ? 'of' : 'de'} ${chain.length - 1}`} />
            </>
          )}
        </>
      }
      readouts={
        mode === 'conj' ? (
          <>
            <Readout label="$\lambda$" value={texP(lam)} tex emphasis />
            <Readout label={en ? "$\\lambda'$ (conjugate)" : "$\\lambda'$ (conjugada)"} value={texP(conj)} tex />
            <Readout label={en ? "Parts of $\\lambda$ = largest part of $\\lambda'$" : "Partes de $\\lambda$ = mayor parte de $\\lambda'$"} value={`${lam.length} = ${conj[0] ?? 0}`} />
            <Readout label={en ? 'Durfee square' : 'Cuadrado de Durfee'} value={`${d} × ${d}`} />
            <Readout label={`${en ? 'Position among' : 'Posición entre las'} $p(${n})$`} value={`${idx + 1} ${en ? 'of' : 'de'} ${all.length}`} />
            {selfConj && (
              <Callout tone="good">
                <RichText text={en ? "Self-conjugate: $\\lambda' = \\lambda$. Arm and leg are reflections of the same shape." : "Autoconjugada: $\\lambda' = \\lambda$. Brazo y pierna son la misma forma reflejada."} />
              </Callout>
            )}
          </>
        ) : (
          <>
            <Readout label={en ? 'Distinct parts $\\mu$' : 'Partes distintas $\\mu$'} value={texP(mu)} tex />
            <Readout label={en ? 'Current state' : 'Estado actual'} value={texP(cur)} tex emphasis />
            <Readout label={en ? 'Odd parts (final)' : 'Partes impares (final)'} value={texP(chain[chain.length - 1])} tex />
            <Readout label={`${en ? 'Distinct / odd parts' : 'Con partes distintas / impares'} (n = ${gn})`} value={`${distinctList.length} / ${oddCount}`} />
            <Readout label={en ? 'Selected partition' : 'Partición elegida'} value={`${Math.min(gIdx, distinctList.length - 1) + 1} ${en ? 'of' : 'de'} ${distinctList.length}`} />
          </>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        {mode === 'conj' ? (
          <>
            <svg width={svgSize} height={svgSize} viewBox={`0 0 ${svgSize} ${svgSize}`} style={{ display: 'block', maxWidth: '100%', margin: '0 auto' }} role="img" aria-label={en ? `Ferrers diagram of ${fmtP(lam)}` : `Diagrama de Ferrers de ${fmtP(lam)}`}>
              {/* diagonal de la reflexión */}
              <line x1={off} y1={off} x2={px(off + (dim - 0.5) * cell)} y2={px(off + (dim - 0.5) * cell)} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="4 4" />
              {/* etiquetas: longitudes de filas (a la izquierda) y de columnas (arriba) de lo que se ve */}
              {(reflected ? conj : lam).map((x, i) => (
                <text key={`r${i}`} x={off - 8} y={px(off + (i + 0.5) * cell)} textAnchor="end" dominantBaseline="central" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
                  {x}
                </text>
              ))}
              {(reflected ? lam : conj).map((x, j) => (
                <text key={`c${j}`} x={px(off + (j + 0.5) * cell)} y={off - 9} textAnchor="middle" style={{ font: '500 11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                  {x}
                </text>
              ))}
              {/* casillas */}
              {lam.flatMap((len, i) =>
                Array.from({ length: len }, (_, j) => {
                  const [r, c] = reflected ? [j, i] : [i, j];
                  const reg = region(i, j);
                  const corner = !reflected && j === len - 1 && removable(i) && n > 1;
                  return (
                    <g key={`${i}-${j}`} style={{ transform: `translate(${off + c * cell}px, ${off + r * cell}px)`, transition: anim }}>
                      <rect x={1} y={1} width={cell - 2} height={cell - 2} rx={3} fill={regionColor[reg]} fillOpacity={reg === 'durfee' ? 0.85 : 0.7} />
                      {corner && (
                        <g onClick={() => removeAt(i)} style={{ cursor: 'pointer' }}>
                          <title>{en ? 'Remove this cell' : 'Quitar esta casilla'}</title>
                          <rect x={0} y={0} width={cell} height={cell} fill="transparent" />
                          <circle cx={cell / 2} cy={cell / 2} r={Math.max(3, cell * 0.17)} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.5} />
                        </g>
                      )}
                    </g>
                  );
                }),
              )}
              {/* huecos donde se puede añadir */}
              {!reflected &&
                n < MAXN &&
                addableRows.map((i) => {
                  const j = lam[i] ?? 0;
                  if (j >= dim || i >= dim) return null;
                  return (
                    <g key={`a${i}`} onClick={() => addAt(i)} style={{ cursor: 'pointer' }}>
                      <title>{en ? 'Add a cell here' : 'Añadir una casilla aquí'}</title>
                      <rect x={px(off + j * cell + 1.5)} y={px(off + i * cell + 1.5)} width={cell - 3} height={cell - 3} rx={3} fill="transparent" stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="3 3" />
                    </g>
                  );
                })}
              {/* contorno del cuadrado de Durfee */}
              {d > 0 && <rect x={off} y={off} width={d * cell} height={d * cell} fill="none" stroke="var(--ink)" strokeWidth={2} rx={2} />}
            </svg>
            <div style={{ marginTop: '0.4rem' }}>
              <Legend
                items={[
                  { label: en ? 'Durfee square (fixed by reflection)' : 'cuadrado de Durfee (fijo al reflejar)', color: ROLE.u, kind: 'area' },
                  { label: en ? 'arm of $\\lambda$ (right of square)' : 'brazo de $\\lambda$ (a la derecha del cuadrado)', color: ROLE.e1, kind: 'area' },
                  { label: en ? 'leg of $\\lambda$ (below square)' : 'pierna de $\\lambda$ (debajo del cuadrado)', color: ROLE.e2, kind: 'area' },
                ]}
              />
            </div>
          </>
        ) : (
          <>
            <svg width={chainW} height={chainH} viewBox={`0 0 ${chainW} ${chainH}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? `Glaisher chain from ${fmtP(mu)} to ${fmtP(chain[chain.length - 1])}` : `Cadena de Glaisher de ${fmtP(mu)} a ${fmtP(chain[chain.length - 1])}`}>
              {chain.map((part, s) => {
                const x0 = colX[s];
                const active = s === curStep;
                const future = s > curStep;
                return (
                  <g key={s} opacity={future ? 0.28 : 1}>
                    <text x={px(x0)} y={10} style={{ font: `${active ? 700 : 500} 11px var(--font-sans)`, fill: active ? 'var(--ink)' : 'var(--ink-3)' }}>
                      {s === 0 ? (en ? 'distinct' : 'distintas') : s === chain.length - 1 ? `${en ? 'step' : 'paso'} ${s}: ${en ? 'odd' : 'impares'}` : `${en ? 'step' : 'paso'} ${s}`}
                    </text>
                    {active && <rect x={px(x0 - 5)} y={16} width={px(colW[s] + 4)} height={px(part.length * (gCell + rowGap) + 6)} rx={6} fill="none" stroke="var(--accent)" strokeWidth={1.75} />}
                    {part.map((x, i) => {
                      const { m, e } = oddPart(x);
                      const y = 20 + i * (gCell + rowGap);
                      return (
                        <g key={`${i}-${x}`}>
                          {Array.from({ length: x }, (_, j) => (
                            <rect key={j} x={px(x0 + j * gCell + 0.75)} y={px(y)} width={px(gCell - 1.5)} height={px(gCell - 1.5)} rx={2} fill={oddColor(m)} fillOpacity={0.85} />
                          ))}
                          {e > 0 &&
                            Array.from({ length: 2 ** e - 1 }, (_, b) => (
                              <line key={`s${b}`} x1={px(x0 + (b + 1) * m * gCell)} x2={px(x0 + (b + 1) * m * gCell)} y1={px(y - 1.5)} y2={px(y + gCell)} stroke="var(--ink)" strokeWidth={1.75} />
                            ))}
                          <text x={px(x0 + x * gCell + 5)} y={px(y + gCell / 2)} dominantBaseline="central" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
                            {e > 0 && active ? `${2 ** e}·${m}` : String(x)}
                          </text>
                        </g>
                      );
                    })}
                    {s < chain.length - 1 && (
                      <text x={px(x0 + colW[s] + GAP / 2)} y={px(20 + gCell / 2)} textAnchor="middle" dominantBaseline="central" style={{ font: '600 15px var(--font-sans)', fill: 'var(--ink-3)' }}>
                        →
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            <div style={{ marginTop: '0.5rem', font: '0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
              <RichText text={en ? 'A row’s color is its odd part $m$ (with $d = 2^e m$) and does not change. Vertical lines mark the $2^e$ blocks of length $m$ into which each row will split; at the active step the label writes it as $2^e \\cdot m$. In the readouts, $1^4$ abbreviates four parts equal to 1.' : 'El color de una fila es su parte impar $m$ (con $d = 2^e m$) y no cambia. Las líneas verticales marcan los $2^e$ bloques de longitud $m$ en que acabará partida cada fila, y en el paso activo la etiqueta lo escribe como $2^e \\cdot m$. En las lecturas, $1^4$ abrevia cuatro partes iguales a 1.'} />
            </div>
          </>
        )}
      </div>
    </Widget>
  );
}
