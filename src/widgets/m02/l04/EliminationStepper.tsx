import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Select, Segmented, Slider, Readout, Player, Legend, RichText, Tex, useStepper } from '@/widgets/kit';
import { eliminationTrace, fmtCell, fmtSig, texCell, sci, sciTex, sciParts, frob, matmul, relErr, useElementWidth, type ElimFrame, type Mat, type Strategy } from './lib';

/*
  Eliminación gaussiana paso a paso con su matriz elemental.
  Pregunta: ¿qué es exactamente un paso de eliminación, dónde quedan los multiplicadores y por qué hace falta pivotar?
  Cada fotograma es una operación elemental: se ve la matriz E (o P) que la realiza, la matriz aumentada resultante,
  L rellenándose con los multiplicadores y la permutación acumulada. El invariante P·A = L·A⁽ˢ⁾ se mide en vivo.
  Con el preset de pivote diminuto, el usuario fuerza a₁₁ = 10⁻ᵖ y ve crecer las entradas y arruinarse la solución.
*/

type PresetId = 'tb' | 'cero' | 'diminuto' | 'wilkinson';

const X_TRUE = [1, -1, 2, 1];

const PRESETS: Record<PresetId, { label: string; A: (p: number) => Mat; note: string }> = {
  tb: {
    label: 'Trefethen y Bau',
    A: () => [
      [2, 1, 1, 0],
      [4, 3, 3, 1],
      [8, 7, 9, 5],
      [6, 7, 9, 8],
    ],
    note: 'Sin pivoteo, los multiplicadores son enteros y $\\mat{U}$ sale con pivotes $2, 1, 2, 2$. Con pivoteo parcial cambian las filas, los multiplicadores pasan a cumplir $\\abs{\\ell_{ik}} \\le 1$ y la factorización es otra: $\\mat{P}\\mat{A} = \\mat{L}\\mat{U}$.',
  },
  cero: {
    label: 'Pivote nulo en el paso 2',
    A: () => [
      [4, 2, 1, 1],
      [2, 1, 3, 1],
      [-2, 3, 1, 2],
      [1, 1, 2, 4],
    ],
    note: 'Ninguna entrada de la diagonal de $\\mat{A}$ es cero y $\\mat{A}$ es invertible ($\\det\\mat{A} = -125$), pero tras el primer paso la posición $(2, 2)$ vale exactamente $0$.',
  },
  diminuto: {
    label: 'Pivote diminuto',
    A: (p) => [
      [10 ** -p, 1, 2, 1],
      [1, 2, 1, 3],
      [2, 1, 3, 1],
      [1, 3, 1, 2],
    ],
    note: 'La matriz está bien condicionada para cualquier $p$ ($\\kappa_2(\\mat{A}) < 25$): todo lo que falle será culpa del algoritmo, no del problema.',
  },
  wilkinson: {
    label: 'Wilkinson',
    A: () => [
      [1, 0, 0, 1],
      [-1, 1, 0, 1],
      [-1, -1, 1, 1],
      [-1, -1, -1, 1],
    ],
    note: 'Aquí el pivoteo parcial no intercambia nada (empates: se queda con la primera fila) y la última columna se duplica en cada paso: $1, 2, 4, 8$. Con $n = 60$, $2^{59} \\approx 6 \\times 10^{17}$ y la solución se pierde.',
  },
};

/** Tinte de fondo de una celda: color con mezcla sobre la superficie. */
const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;
const C = {
  pivot: 'var(--viz-4)',
  row: 'var(--viz-1)',
  mult: 'var(--viz-5)',
  swap: 'var(--viz-7)',
  bad: 'var(--status-critical)',
};

interface CellStyle {
  bg?: string;
  ring?: string;
  muted?: boolean;
}

/** Número en texto con el exponente de 10 como superíndice tipográfico (1.0×10¹⁴ → 1.0×10<sup>14</sup>). */
function Num({ s }: { s: string }) {
  const p = sciParts(s);
  if (!p) return <>{s}</>;
  return (
    <>
      {p.mant}×10<sup style={{ fontSize: '0.72em', lineHeight: 0, verticalAlign: '0.5em', marginLeft: 1 }}>{p.exp}</sup>
    </>
  );
}

/** Matriz con corchetes, columnas de ancho fijo (para que no salte entre fotogramas) y barra de aumentada opcional. */
function MatrixView({ data, widths, styleOf, augmented = false, fontSize = 12.5, fractions = true }: { data: Mat; widths: number[]; styleOf: (i: number, j: number, v: number) => CellStyle; augmented?: boolean; fontSize?: number; fractions?: boolean }) {
  const cols = data[0].length;
  const bracket = (side: 'l' | 'r'): CSSProperties => ({
    width: 5,
    flex: 'none',
    border: '1.5px solid var(--ink-2)',
    [side === 'l' ? 'borderRight' : 'borderLeft']: 'none',
    borderRadius: side === 'l' ? '3px 0 0 3px' : '0 3px 3px 0',
  });
  return (
    <div style={{ display: 'inline-flex', alignItems: 'stretch', gap: 2 }}>
      <span style={bracket('l')} aria-hidden="true" />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: widths.map((w) => `${w + 1.1}ch`).join(' '),
          rowGap: 2,
          fontFamily: 'var(--font-mono)',
          fontSize,
          fontVariantNumeric: 'tabular-nums',
          padding: '2px 0',
        }}
      >
        {data.map((row, i) =>
          row.map((v, j) => {
            const s = styleOf(i, j, v);
            const isAug = augmented && j === cols - 1;
            return (
              <span
                key={`${i}-${j}`}
                style={{
                  textAlign: 'right',
                  padding: '2px 0.55ch',
                  marginLeft: isAug ? 6 : 0,
                  borderLeft: isAug ? '1px solid var(--line-strong)' : undefined,
                  borderRadius: 4,
                  background: s.bg,
                  boxShadow: s.ring ? `inset 0 0 0 1.5px ${s.ring}` : undefined,
                  color: s.muted ? 'var(--ink-muted)' : 'var(--ink)',
                  whiteSpace: 'nowrap',
                  transition: 'background var(--dur-2) var(--ease-out)',
                }}
              >
                <Num s={fmtCell(v, fractions)} />
              </span>
            );
          }),
        )}
      </div>
      <span style={bracket('r')} aria-hidden="true" />
    </div>
  );
}

function Block({ caption, sub, children }: { caption: string; sub?: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div style={{ fontSize: 14, minHeight: 22 }}>
        <RichText text={caption} />
      </div>
      {children}
      {sub && (
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center', maxWidth: '22ch', lineHeight: 1.35 }}>
          <RichText text={sub} />
        </div>
      )}
    </div>
  );
}

/** Ancho máximo (en caracteres) de cada columna a lo largo de toda la traza. */
function colWidths(mats: Mat[], fractions: boolean, uniform = false): number[] {
  const cols = mats[0][0].length;
  const w = new Array(cols).fill(1);
  for (const M of mats) for (const r of M) r.forEach((v, j) => (w[j] = Math.max(w[j], fmtCell(v, fractions).length)));
  if (!uniform) return w;
  const m = Math.max(...w);
  return w.map(() => m);
}

/**
 * Eliminación gaussiana paso a paso sobre una matriz aumentada 4×4: matriz elemental de cada paso,
 * L rellenándose con los multiplicadores, permutación acumulada e invariante P A = L A⁽ˢ⁾.
 */
export default function EliminationStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetId>('tb');
  const [strategy, setStrategy] = useState<Strategy>('none');
  const [p, setP] = useState(14);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(800);
  const narrow = width < 560;

  const A = useMemo(() => PRESETS[preset].A(p), [preset, p]);
  const b = useMemo(() => A.map((r) => r.reduce((s, a, j) => s + a * X_TRUE[j], 0)), [A]);
  const frames = useMemo(() => eliminationTrace(A, b, strategy), [A, b, strategy]);
  const stepper = useStepper(frames.length, { interval: 1300 });

  // si el lector estaba al final y cambia p, se queda al final (para ver la solución degradarse en vivo)
  const prevTotal = useRef(frames.length);
  useEffect(() => {
    if (stepper.step >= prevTotal.current - 1) stepper.setStep(frames.length - 1);
    prevTotal.current = frames.length;
  }, [frames]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = Math.min(stepper.step, frames.length - 1);
  const f: ElimFrame = frames[s];
  const n = A.length;
  const last = frames[frames.length - 1];

  // en el caso del pivote diminuto, las fracciones «bonitas» que salgan serían casualidad: mejor decimales
  const fractions = preset !== 'diminuto';
  const widths = useMemo(() => {
    const Es = frames.map((fr) => fr.E ?? fr.L.map((r) => r.map(() => 0)));
    return {
      M: colWidths(frames.map((fr) => fr.M), fractions),
      L: colWidths(frames.map((fr) => fr.L), fractions),
      E: colWidths(Es, fractions, !fractions ? false : true),
    };
  }, [frames, fractions]);

  // invariante: P A = L A^(s) (exacto en aritmética exacta; en coma flotante mide el error hacia atrás)
  const invariant = useMemo(() => {
    const PA = f.perm.map((r) => A[r]);
    const LA = matmul(f.L, f.M.map((r) => r.slice(0, n)));
    const D = PA.map((r, i) => r.map((v, j) => v - LA[i][j]));
    return frob(D) / frob(A);
  }, [f, A, n]);
  const err = f.kind === 'solve' && f.x ? relErr(f.x, X_TRUE) : null;

  const choosePreset = (v: PresetId) => {
    setPreset(v);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const chooseStrategy = (v: Strategy) => {
    setStrategy(v);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const reset = () => {
    setPreset('tb');
    setStrategy('none');
    setP(14);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };

  /* --------- estilos de celda según el fotograma --------- */
  const k = f.k;
  const mStyle = (i: number, j: number, v: number): CellStyle => {
    const base: CellStyle = { muted: v === 0 && j < n && i > j };
    if (f.kind === 'elim') {
      if (i === f.i && j === k) return { bg: tint(C.mult, 26), ring: C.mult };
      if (i === k && j === k) return { bg: tint(C.pivot, 34), ring: C.pivot };
      if (i === f.i && j >= k) return { ...base, bg: tint(C.row, 15) };
      if (i === k && j >= k) return { ...base, bg: tint(C.pivot, 10) };
    }
    if (f.kind === 'swap' && (i === f.i || i === f.r)) return { ...base, bg: tint(C.swap, 18) };
    if (f.kind === 'zero' && i === k && j === k) return { bg: tint(C.bad, 24), ring: C.bad };
    if (f.kind === 'solve' && i === j) return { ...base, bg: tint(C.pivot, 18) };
    return base;
  };
  const eStyle = (i: number, j: number, v: number): CellStyle => {
    if (!f.E) return { muted: true };
    if (f.kind === 'elim' && i === f.i && j === k) return { bg: tint(C.mult, 26), ring: C.mult };
    if (f.kind === 'swap' && (i === f.i || i === f.r)) return { bg: tint(C.swap, 18), muted: v === 0 };
    return { muted: v === 0 };
  };
  const lStyle = (i: number, j: number, v: number): CellStyle => {
    if (f.kind === 'elim' && i === f.i && j === k) return { bg: tint(C.mult, 26), ring: C.mult };
    if (f.kind === 'swap' && (i === f.i || i === f.r) && j < k) return { bg: tint(C.swap, 18) };
    if (i > j && v !== 0) return { bg: tint(C.mult, 9) };
    return { muted: v === 0 };
  };
  const P = f.perm.map((r) => Array.from({ length: n }, (_, j) => (j === r ? 1 : 0)));
  const pStyle = (i: number, _j: number, v: number): CellStyle => {
    if (f.kind === 'swap' && (i === f.i || i === f.r)) return { bg: tint(C.swap, 18), muted: v === 0 };
    return { muted: v === 0 };
  };

  /* --------- texto del paso --------- */
  const i1 = f.i + 1;
  const k1 = f.k + 1;
  let banner = '';
  if (f.kind === 'start')
    banner =
      strategy === 'none'
        ? 'Matriz aumentada $[\\mat{A} \\mid \\vb{b}]$. Cada paso multiplica por la izquierda por una matriz elemental $\\mat{E}$, y su multiplicador se guarda en $\\mat{L}$. Pulsa ▶ o avanza paso a paso.'
        : 'Matriz aumentada $[\\mat{A} \\mid \\vb{b}]$. Con pivoteo parcial, antes de eliminar cada columna se sube a la diagonal la entrada de mayor valor absoluto (de la diagonal hacia abajo). Pulsa ▶ o avanza paso a paso.';
  else if (f.kind === 'swap')
    banner = `**Intercambio** $R_{${k1}} \\leftrightarrow R_{${f.r + 1}}$: $${texCell(Math.abs(f.M[f.k][f.k]))}$ es el mayor valor absoluto de la columna ${k1} de la fila ${k1} hacia abajo. $\\mat{P}_{${k1}${f.r + 1}}$ es la identidad con esas dos filas intercambiadas, y los multiplicadores ya guardados en $\\mat{L}$ se intercambian con ellas.`;
  else if (f.kind === 'elim')
    banner = `$R_{${i1}} \\leftarrow R_{${i1}} - \\ell_{${i1}${k1}}\\,R_{${k1}}$, con $\\ell_{${i1}${k1}} = \\dfrac{${texCell(f.num)}}{${texCell(f.den)}} = ${texCell(f.ell)}$. La matriz elemental $\\mat{E}_{${i1}${k1}} = \\mat{I} - \\ell_{${i1}${k1}}\\,\\vb{e}_{${i1}}\\vb{e}_{${k1}}\\T$ anula la entrada $(${i1}, ${k1})$, y $\\ell_{${i1}${k1}}$ queda guardado en $\\mat{L}$ con su signo.`;
  else if (f.kind === 'zero')
    banner =
      preset === 'diminuto'
        ? `**Pivote nulo por redondeo** en la posición $(${k1}, ${k1})$. En aritmética exacta no es cero, pero con $a_{11} = 10^{-${p}}$ las filas actualizadas han perdido la información de $\\mat{A}$: al restarles enormes múltiplos de la fila 1 han quedado proporcionales a ella, y la eliminación se detiene.`
        : `**Pivote nulo** en la posición $(${k1}, ${k1})$. No se puede dividir por $0$, así que sin intercambiar filas la eliminación se detiene, aunque $\\mat{A}$ es invertible. Cambia a pivoteo parcial.`;
  else
    banner = `**Sustitución hacia atrás** sobre $[\\mat{U} \\mid \\vb{y}]$: primero $x_4 = y_4/u_{44}$, después $x_3$, $x_2$ y $x_1$. La última columna ya es $\\vb{y} = \\mat{L}\\inv\\mat{P}\\vb{b}$: eliminar sobre la matriz aumentada hace a la vez la sustitución hacia delante.${err !== null ? ` Error relativo de $\\hat{\\vb{x}}$: $${err === 0 ? '0' : sciTex(err, 2)}$.` : ''}`;


  if (en) {
    if (f.kind === 'start')
      banner = strategy === 'none'
        ? 'Augmented matrix $[\\mat{A} \\mid \\vb{b}]$. Each step left-multiplies by an elementary matrix $\\mat{E}$ and stores its multiplier in $\\mat{L}$. Press ▶ or advance step by step.'
        : 'Augmented matrix $[\\mat{A} \\mid \\vb{b}]$. With partial pivoting, before eliminating each column, move its largest absolute entry at or below the diagonal onto the diagonal. Press ▶ or advance step by step.';
    else if (f.kind === 'swap')
      banner = `**Swap** $R_{${k1}} \\leftrightarrow R_{${f.r + 1}}$: $${texCell(Math.abs(f.M[f.k][f.k]))}$ is the largest absolute value in column ${k1} from row ${k1} down. $\\mat{P}_{${k1}${f.r + 1}}$ is the identity with those rows swapped, and multipliers already stored in $\\mat{L}$ are swapped with them.`;
    else if (f.kind === 'elim')
      banner = `$R_{${i1}} \\leftarrow R_{${i1}} - \\ell_{${i1}${k1}}\\,R_{${k1}}$, with $\\ell_{${i1}${k1}} = \\dfrac{${texCell(f.num)}}{${texCell(f.den)}} = ${texCell(f.ell)}$. The elementary matrix $\\mat{E}_{${i1}${k1}} = \\mat{I} - \\ell_{${i1}${k1}}\\,\\vb{e}_{${i1}}\\vb{e}_{${k1}}\\T$ eliminates entry $(${i1}, ${k1})$, and $\\ell_{${i1}${k1}}$ is stored in $\\mat{L}$ with its sign.`;
    else if (f.kind === 'zero')
      banner = preset === 'diminuto'
        ? `**Zero pivot due to roundoff** at $(${k1}, ${k1})$. It is not zero in exact arithmetic, but with $a_{11} = 10^{-${p}}$ the updated rows lost the information in $\\mat{A}$: subtracting enormous multiples of row 1 made them proportional to it, stopping elimination.`
        : `**Zero pivot** at $(${k1}, ${k1})$. Division by $0$ is impossible, so elimination stops without a row swap, even though $\\mat{A}$ is invertible. Switch to partial pivoting.`;
    else
      banner = `**Back substitution** on $[\\mat{U} \\mid \\vb{y}]$: first $x_4 = y_4/u_{44}$, then $x_3$, $x_2$ and $x_1$. The last column is already $\\vb{y} = \\mat{L}\\inv\\mat{P}\\vb{b}$: elimination on the augmented matrix performs forward substitution at the same time.${err !== null ? ` Relative error of $\\hat{\\vb{x}}$: $${err === 0 ? '0' : sciTex(err, 2)}$.` : ''}`;
  }

  const opName = f.kind === 'elim' ? `$\\mat{E}_{${i1}${k1}}$` : f.kind === 'swap' ? `$\\mat{P}_{${k1}${f.r + 1}}$` : '$\\mat{E}$';
  const opSub = f.kind === 'elim' ? (en ? 'elementary matrix for the step' : 'matriz elemental del paso') : f.kind === 'swap' ? (en ? 'step permutation' : 'permutación del paso') : f.kind === 'zero' ? (en ? 'no step possible' : 'ningún paso posible') : (en ? 'no step yet' : 'ningún paso todavía');
  // con números en notación científica las matrices se ensanchan: letra algo menor y L sobre P
  const wideNums = Math.max(...widths.M) > 5;
  const fs = narrow ? (wideNums ? 11 : 12) : wideNums ? 12.5 : 14;

  const solutionBlock =
    f.kind === 'solve' && f.x ? (
      <Block caption={en ? "$\\hat{\\vb{x}}$ versus $\\vb{x}$" : "$\\hat{\\vb{x}}$ frente a $\\vb{x}$"} sub={en ? "computed, exact and relative error per component" : "calculada, exacta y error relativo por componente"}>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto auto auto', columnGap: 14, rowGap: 3, fontFamily: 'var(--font-mono)', fontSize: fs, fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: 11 }}>{en ? 'computed' : 'calculada'}</span>
          <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: 11, textAlign: 'right' }}>{en ? 'exact' : 'exacta'}</span>
          <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: 11, textAlign: 'right' }}>error</span>
          {f.x.map((v, i) => {
            const e = Math.abs(v - X_TRUE[i]) / Math.abs(X_TRUE[i]);
            const bad = e > 1e-6;
            return [
              <span key={`c${i}`} style={{ textAlign: 'right', padding: '1px 4px', borderRadius: 4, background: bad ? tint(C.bad, 16) : undefined }}>
                {fmtSig(v, 8)}
              </span>,
              <span key={`e${i}`} style={{ textAlign: 'right', color: 'var(--ink-2)' }}>
                {fmtSig(X_TRUE[i], 8)}
              </span>,
              <span key={`r${i}`} style={{ textAlign: 'right', color: bad ? 'var(--danger-ink)' : 'var(--ink-3)' }}>
                <Num s={e === 0 ? '0' : sci(e, 1)} />
              </span>,
            ];
          })}
        </div>
      </Block>
    ) : null;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Play with ▶ or advance step by step. Change the matrix and strategy; with Tiny pivot, move $p$ at the end of the trace." : "Avanza con ▶ o paso a paso. Cambia la matriz y la estrategia; con «Pivote diminuto», mueve $p$ al final de la traza."}
      onReset={reset}
      controls={
        <>
          <Select label={en ? "Matrix" : "Matriz"} value={preset} onChange={choosePreset} options={(Object.keys(PRESETS) as PresetId[]).map((id) => ({ value: id, label: en ? ({ tb: 'Trefethen and Bau', cero: 'Zero pivot at step 2', diminuto: 'Tiny pivot', wilkinson: 'Wilkinson' } as const)[id] : PRESETS[id].label }))} />
          <Segmented
            label={en ? "Strategy" : "Estrategia"}
            value={strategy}
            onChange={chooseStrategy}
            options={[
              { value: 'none', label: (en ? 'No pivoting' : 'Sin pivoteo') },
              { value: 'partial', label: (en ? 'Partial pivoting' : 'Pivoteo parcial') },
            ]}
          />
          {preset === 'diminuto' && <Slider label={en ? "Pivot $a_{11} = 10^{-p}$" : "Pivote $a_{11} = 10^{-p}$"} value={p} min={0} max={20} step={1} onChange={setP} format={(v) => `p = ${v}`} />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Step" : "Paso"} value={(en ? `${s} of ${frames.length - 1}` : `${s} de ${frames.length - 1}`)} />
          <Readout label={en ? "Growth $\\rho$" : "Crecimiento $\\rho$"} tex value={f.growth >= 1e4 ? sciTex(f.growth, 2) : String(Number(f.growth.toPrecision(3)))} />
          <Readout label={en ? "Invariant $\\lVert \\mat{P}\\mat{A} - \\mat{L}\\mat{A}^{(s)} \\rVert / \\lVert \\mat{A} \\rVert$" : "Invariante $\\lVert \\mat{P}\\mat{A} - \\mat{L}\\mat{A}^{(s)} \\rVert / \\lVert \\mat{A} \\rVert$"} tex value={invariant === 0 ? '0' : sciTex(invariant, 1)} />
          {err === null ? (
            <Readout label={en ? "Relative error of $\\hat{\\vb{x}}$" : "Error relativo de $\\hat{\\vb{x}}$"} value={last.kind === 'zero' && f.kind === 'zero' ? (en ? 'not computed' : 'no calculada') : (en ? 'at the end' : 'al final')} emphasis />
          ) : (
            <Readout label={en ? "Relative error of $\\hat{\\vb{x}}$" : "Error relativo de $\\hat{\\vb{x}}$"} tex value={err === 0 ? '0' : sciTex(err, 1)} emphasis />
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '2px 2px 4px' }}>
        <Player locale={locale} stepper={stepper} label={(st) => (en ? `step ${st} of ${frames.length - 1}` : `paso ${st} de ${frames.length - 1}`)} />
        <div style={{ minHeight: narrow ? '6.6em' : '4.4em', fontSize: 'var(--text-sm)', lineHeight: 1.55, color: 'var(--ink-2)', display: 'flex', alignItems: 'center' }}>
          <RichText text={banner} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: narrow ? '16px 18px' : '14px 26px', justifyContent: 'center', alignItems: 'flex-start' }}>
          {solutionBlock ?? (
            <Block caption={opName} sub={opSub}>
              <MatrixView data={f.E ?? f.L.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)))} widths={widths.E} styleOf={eStyle} fontSize={fs} fractions={fractions} />
            </Block>
          )}
          <Block caption={`$[\\mat{A}^{(${s})} \\mid \\vb{b}^{(${s})}]$`} sub={s === 0 ? (en ? 'the initial augmented matrix' : 'la matriz aumentada de partida') : (en ? `after ${s} ${s === 1 ? 'operation' : 'operations'}` : `tras ${s} ${s === 1 ? 'operación' : 'operaciones'}`)}>
            <MatrixView data={f.M} widths={widths.M} styleOf={mStyle} augmented fontSize={fs} fractions={fractions} />
          </Block>
          <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: narrow ? '16px 18px' : '14px 26px', justifyContent: 'center', alignItems: 'center' }}>
            <Block caption="$\mat{L}$" sub={en ? "stored multipliers" : "multiplicadores guardados"}>
              <MatrixView data={f.L} widths={widths.L} styleOf={lStyle} fontSize={fs} fractions={fractions} />
            </Block>
            <Block caption="$\mat{P}$" sub={strategy === 'none' ? (en ? 'without pivoting, always $\\mat{I}$' : 'sin pivoteo, siempre $\\mat{I}$') : (en ? 'rows of $\\mat{A}$ in their current order' : 'filas de $\\mat{A}$ en su orden actual')}>
              <MatrixView data={P} widths={[1, 1, 1, 1]} styleOf={pStyle} fontSize={fs} />
            </Block>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Legend
            items={[
              { label: (en ? 'pivot' : 'pivote'), color: C.pivot, kind: 'area' },
              { label: (en ? 'row being changed' : 'fila que cambia'), color: C.row, kind: 'area' },
              { label: (en ? 'multiplier $\\ell_{ik}$' : 'multiplicador $\\ell_{ik}$'), color: C.mult, kind: 'area' },
              { label: (en ? 'swap' : 'intercambio'), color: C.swap, kind: 'area' },
            ]}
          />
        </div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', lineHeight: 1.5 }}>
          <RichText text={en ? ({
  tb: 'Without pivoting, the multipliers are integers and $\\mat{U}$ has pivots $2, 1, 2, 2$. Partial pivoting changes the rows, the multipliers satisfy $\\abs{\\ell_{ik}} \\le 1$, and the factorization is different: $\\mat{P}\\mat{A} = \\mat{L}\\mat{U}$.',
  cero: 'No diagonal entry of $\\mat{A}$ is zero and $\\mat{A}$ is invertible ($\\det\\mat{A} = -125$), yet after the first step entry $(2, 2)$ is exactly $0$.',
  diminuto: 'The matrix is well conditioned for every $p$ ($\\kappa_2(\\mat{A}) < 25$): any failure comes from the algorithm, not the problem.',
  wilkinson: 'Partial pivoting swaps no rows here (ties retain the first row), and the last column doubles at each step: $1, 2, 4, 8$. With $n = 60$, $2^{59} \\approx 6 \\times 10^{17}$ and the solution is lost.',
})[preset] : PRESETS[preset].note} />
        </div>
      </div>
    </Widget>
  );
}
