import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Segmented, Slider, Readout, Player, Legend, RichText, LiveTex, Callout, useStepper } from '@/widgets/kit';
import { block, det, fmtCell, inverse, matmul, matsub, symEigvals, tint, useElementWidth, type Mat } from './lib';

/*
  Eliminación por bloques y complemento de Schur.
  Pregunta: ¿qué queda en la esquina cuando se elimina un bloque entero, qué se invierte en cada paso y cuánto cuesta?
  El lector elige el tamaño p del bloque pivote y con qué bloque elimina (A o D). La animación aplica las
  matrices de eliminación por bloques, deja el complemento de Schur en la esquina, llega a la forma diagonal
  por bloques (det M = det A · det S) y reparte el coste: 2p³/3 + 2p²q + 2pq² + 2q³/3 = 2n³/3, lo mismo que LU.
*/

const N = 6;
type PresetId = 'spd' | 'sing';
type Side = 'A' | 'D';

const PRESETS: Record<PresetId, { label: string; M: Mat }> = {
  spd: {
    label: 'Definida positiva',
    M: [
      [4, 1, 2, 0, 1, 0],
      [1, 5, 1, 2, 0, 1],
      [2, 1, 6, 1, 2, 0],
      [0, 2, 1, 5, 1, 2],
      [1, 0, 2, 1, 4, 1],
      [0, 1, 0, 2, 1, 5],
    ],
  },
  sing: {
    label: 'Con pivote singular',
    M: [
      [1, 2, 1, 0, 1, 0],
      [2, 4, 0, 1, 0, 1],
      [1, 0, 3, 1, 1, 0],
      [0, 1, 1, 4, 0, 1],
      [1, 0, 1, 0, 3, 1],
      [0, 1, 0, 1, 1, 3],
    ],
  },
};

const C = {
  A: 'var(--viz-1)',
  B: 'var(--viz-2)',
  C: 'var(--viz-3)',
  D: 'var(--viz-7)',
  S: 'var(--viz-5)',
};

type Region = 'A' | 'B' | 'C' | 'D';
interface Frame {
  M: Mat;
  /** bloques que ya son cero */
  zero: Region[];
  /** bloque que contiene el complemento de Schur */
  schur: Region | null;
  /** bloque destacado (el que se factoriza o se usa) */
  focus: Region | null;
  title: string;
  banner: string;
  op: string;
  /** cuántos tramos de coste están hechos (0 a 4) */
  costDone: number;
}

function assemble(A: Mat, B: Mat, Cm: Mat, D: Mat): Mat {
  return [...A.map((r, i) => [...r, ...B[i]]), ...Cm.map((r, i) => [...r, ...D[i]])];
}
const zeros = (r: number, c: number): Mat => Array.from({ length: r }, () => new Array(c).fill(0));

function buildFrames(M: Mat, p: number, side: Side, locale: 'es' | 'en'): { frames: Frame[]; singular: boolean; S: Mat | null; piv: Mat } {
  const en = locale === 'en';
  const q = N - p;
  const A = block(M, 0, p, 0, p);
  const B = block(M, 0, p, p, N);
  const Cm = block(M, p, N, 0, p);
  const D = block(M, p, N, p, N);
  const frames: Frame[] = [];
  const pivName = side === 'A' ? '\\mat{A}' : '\\mat{D}';
  frames.push({
    M,
    zero: [],
    schur: null,
    focus: null,
    title: (en ? "Partition" : "Partición"),
    banner:
      side === 'A'
        ? (en ? `We partition $\\mat{M}$ into blocks with $\\mat{A}$ of size $${p} \\times ${p}$ and $\\mat{D}$ of size $${q} \\times ${q}$. We eliminate the whole block $\\mat{C}$ at once, just as Gaussian elimination removes a number, using $\\mat{A}$ as the pivot.` : `Partimos $\\mat{M}$ en bloques con $\\mat{A}$ de $${p} \\times ${p}$ y $\\mat{D}$ de $${q} \\times ${q}$. Vamos a eliminar el bloque $\\mat{C}$ entero de una vez, igual que la eliminación gaussiana elimina un número, usando $\\mat{A}$ como pivote.`)
        : (en ? `We partition $\\mat{M}$ into blocks with $\\mat{A}$ of size $${p} \\times ${p}$ and $\\mat{D}$ of size $${q} \\times ${q}$. This time the pivot is $\\mat{D}$: we eliminate block $\\mat{B}$ from bottom to top.` : `Partimos $\\mat{M}$ en bloques con $\\mat{A}$ de $${p} \\times ${p}$ y $\\mat{D}$ de $${q} \\times ${q}$. Esta vez el pivote es $\\mat{D}$: eliminaremos el bloque $\\mat{B}$, de abajo arriba.`),
    op: '\\mat{M} = \\begin{bmatrix} \\mat{A} & \\mat{B} \\\\ \\mat{C} & \\mat{D} \\end{bmatrix}',
    costDone: 0,
  });
  const piv = side === 'A' ? A : D;
  const pinv = inverse(piv);
  if (!pinv) {
    frames.push({
      M,
      zero: [],
      schur: null,
      focus: side,
      title: `${en ? "Factor" : "Factorizar"} ${side}`,
      banner: (en ? `**The pivot block is singular**: $\\det ${pivName} = 0$, so $${pivName}^{-1}$ does not exist and block elimination stops here, even though $\\det\\mat{M} = ${fmtCell(det(M)).replace('−', '-')} \\neq 0$. Choose another size $p$, eliminate using the other block or swap rows.` : `**El bloque pivote es singular**: $\\det ${pivName} = 0$, así que no existe $${pivName}^{-1}$ y la eliminación por bloques se detiene aquí, aunque $\\det\\mat{M} = ${fmtCell(det(M)).replace('−', '-')} \\neq 0$. Elige otro tamaño $p$, elimina con el otro bloque o permuta filas.`),
      op: `\\det ${pivName} = 0`,
      costDone: 0,
    });
    return { frames, singular: true, S: null, piv };
  }
  if (side === 'A') {
    const AiB = matmul(pinv, B);
    const S = matsub(D, matmul(Cm, AiB));
    frames.push({
      M,
      zero: [],
      schur: null,
      focus: 'A',
      title: (en ? "Factor A" : "Factorizar A"),
      banner: (en ? `Factor the pivot $\\mat{A}$ (LU, $\\tfrac{2}{3}p^3$ operations; Cholesky takes half as many for a symmetric positive definite matrix) and use it to solve $\\mat{A}\\mat{X} = \\mat{B}$: $\\mat{X} = \\mat{A}^{-1}\\mat{B}$, ${q} systems at once ($2p^2q$). We never explicitly form $\\mat{A}^{-1}$.` : `Se factoriza el pivote $\\mat{A}$ (LU, $\\tfrac{2}{3}p^3$ operaciones; Cholesky hace la mitad si es simétrica definida positiva) y con él se resuelve $\\mat{A}\\mat{X} = \\mat{B}$: $\\mat{X} = \\mat{A}^{-1}\\mat{B}$, ${q} sistemas a la vez ($2p^2q$). Nunca se forma $\\mat{A}^{-1}$ explícitamente.`),
      op: '\\mat{X} = \\mat{A}^{-1}\\mat{B}',
      costDone: 2,
    });
    frames.push({
      M: assemble(A, B, zeros(q, p), S),
      zero: ['C'],
      schur: 'D',
      focus: null,
      title: (en ? "Eliminate C" : "Eliminar C"),
      banner: (en ? `Subtract $\\mat{C}\\mat{A}^{-1}$ times the upper block row from the lower one. $\\mat{C}$ disappears and the **Schur complement** $\\mat{S} = \\mat{D} - \\mat{C}\\mat{A}^{-1}\\mat{B}$ remains in the corner (the product $\\mat{C}\\mat{X}$ costs $2pq^2$). This is exactly what Gaussian elimination leaves after ${p} ${p === 1 ? 'column' : 'columns'}.` : `Restamos a la fila de bloques inferior $\\mat{C}\\mat{A}^{-1}$ veces la superior. $\\mat{C}$ desaparece y en la esquina queda el **complemento de Schur** $\\mat{S} = \\mat{D} - \\mat{C}\\mat{A}^{-1}\\mat{B}$ (el producto $\\mat{C}\\mat{X}$ cuesta $2pq^2$). Es exactamente lo que dejaría la eliminación gaussiana tras ${p} ${p === 1 ? 'columna' : 'columnas'}.`),
      op: '\\begin{bmatrix} \\mat{I} & \\mat{0} \\\\ -\\mat{C}\\mat{A}^{-1} & \\mat{I} \\end{bmatrix}\\mat{M} = \\begin{bmatrix} \\mat{A} & \\mat{B} \\\\ \\mat{0} & \\mat{S} \\end{bmatrix}',
      costDone: 3,
    });
    frames.push({
      M: assemble(A, zeros(p, q), zeros(q, p), S),
      zero: ['B', 'C'],
      schur: 'D',
      focus: null,
      title: (en ? "Eliminate B" : "Eliminar B"),
      banner: (en ? 'On the right, subtract $\\mat{A}^{-1}\\mat{B}$ times the left block column from the right one (already computed: no extra cost). The result is block diagonal, so $\\det\\mat{M} = \\det\\mat{A}\\cdot\\det\\mat{S}$.' : 'Por la derecha, restamos a la columna de bloques derecha $\\mat{A}^{-1}\\mat{B}$ veces la izquierda (ya la tenemos: no cuesta nada nuevo). Queda una matriz diagonal por bloques, así que $\\det\\mat{M} = \\det\\mat{A}\\cdot\\det\\mat{S}$.'),
      op: '\\begin{bmatrix} \\mat{I} & \\mat{0} \\\\ -\\mat{C}\\mat{A}^{-1} & \\mat{I} \\end{bmatrix}\\mat{M}\\begin{bmatrix} \\mat{I} & -\\mat{A}^{-1}\\mat{B} \\\\ \\mat{0} & \\mat{I} \\end{bmatrix} = \\begin{bmatrix} \\mat{A} & \\mat{0} \\\\ \\mat{0} & \\mat{S} \\end{bmatrix}',
      costDone: 3,
    });
    frames.push({
      M: assemble(A, zeros(p, q), zeros(q, p), S),
      zero: ['B', 'C'],
      schur: 'D',
      focus: 'D',
      title: (en ? "Factor S" : "Factorizar S"),
      banner: (en ? `To solve systems with $\\mat{M}$, factor $\\mat{S}$ ($\\tfrac{2}{3}q^3$). Add the four costs: $\\tfrac{2}{3}p^3 + 2p^2q + 2pq^2 + \\tfrac{2}{3}q^3 = \\tfrac{2}{3}(p+q)^3$. This is the cost of LU on $\\mat{M}$ for any $p$: block elimination reorganizes the same operations as matrix products.` : `Para resolver sistemas con $\\mat{M}$ falta factorizar $\\mat{S}$ ($\\tfrac{2}{3}q^3$). Suma los cuatro tramos: $\\tfrac{2}{3}p^3 + 2p^2q + 2pq^2 + \\tfrac{2}{3}q^3 = \\tfrac{2}{3}(p+q)^3$. Es el coste de LU sobre $\\mat{M}$, sea cual sea $p$: eliminar por bloques reorganiza las mismas operaciones en productos de matrices.`),
      op: '\\mat{M} = \\begin{bmatrix} \\mat{I} & \\mat{0} \\\\ \\mat{C}\\mat{A}^{-1} & \\mat{I} \\end{bmatrix}\\begin{bmatrix} \\mat{A} & \\mat{0} \\\\ \\mat{0} & \\mat{S} \\end{bmatrix}\\begin{bmatrix} \\mat{I} & \\mat{A}^{-1}\\mat{B} \\\\ \\mat{0} & \\mat{I} \\end{bmatrix}',
      costDone: 4,
    });
    return { frames, singular: false, S, piv };
  }
  // pivote D: complemento de D en la esquina superior izquierda
  const DiC = matmul(pinv, Cm);
  const S = matsub(A, matmul(B, DiC));
  frames.push({
    M,
    zero: [],
    schur: null,
    focus: 'D',
    title: (en ? "Factor D" : "Factorizar D"),
    banner: (en ? `Factor the pivot $\\mat{D}$ ($\\tfrac{2}{3}q^3$) and solve $\\mat{D}\\mat{Y} = \\mat{C}$: $\\mat{Y} = \\mat{D}^{-1}\\mat{C}$ ($2q^2p$).` : `Se factoriza el pivote $\\mat{D}$ ($\\tfrac{2}{3}q^3$) y se resuelve $\\mat{D}\\mat{Y} = \\mat{C}$: $\\mat{Y} = \\mat{D}^{-1}\\mat{C}$ ($2q^2p$).`),
    op: '\\mat{Y} = \\mat{D}^{-1}\\mat{C}',
    costDone: 2,
  });
  frames.push({
    M: assemble(S, zeros(p, q), Cm, D),
    zero: ['B'],
    schur: 'A',
    focus: null,
    title: (en ? "Eliminate B" : "Eliminar B"),
    banner: (en ? 'Subtract $\\mat{B}\\mat{D}^{-1}$ times the lower block row from the upper one. The complement is now **upper left**: $\\mat{M}/\\mat{D} = \\mat{A} - \\mat{B}\\mat{D}^{-1}\\mat{C}$, a different matrix from $\\mat{D} - \\mat{C}\\mat{A}^{-1}\\mat{B}$ (and of a different size if $p \\neq q$).' : 'Restamos a la fila de bloques superior $\\mat{B}\\mat{D}^{-1}$ veces la inferior. Ahora el complemento queda **arriba a la izquierda**: $\\mat{M}/\\mat{D} = \\mat{A} - \\mat{B}\\mat{D}^{-1}\\mat{C}$, una matriz distinta de $\\mat{D} - \\mat{C}\\mat{A}^{-1}\\mat{B}$ (y de otro tamaño si $p \\neq q$).'),
    op: '\\begin{bmatrix} \\mat{I} & -\\mat{B}\\mat{D}^{-1} \\\\ \\mat{0} & \\mat{I} \\end{bmatrix}\\mat{M} = \\begin{bmatrix} \\mat{M}/\\mat{D} & \\mat{0} \\\\ \\mat{C} & \\mat{D} \\end{bmatrix}',
    costDone: 3,
  });
  frames.push({
    M: assemble(S, zeros(p, q), zeros(q, p), D),
    zero: ['B', 'C'],
    schur: 'A',
    focus: null,
    title: (en ? "Eliminate C" : "Eliminar C"),
    banner: (en ? 'On the right, eliminate $\\mat{C}$ using the already computed $\\mat{D}^{-1}\\mat{C}$. Again the matrix is block diagonal: $\\det\\mat{M} = \\det(\\mat{M}/\\mat{D})\\cdot\\det\\mat{D}$.' : 'Por la derecha se elimina $\\mat{C}$ con $\\mat{D}^{-1}\\mat{C}$, ya calculado. Diagonal por bloques otra vez: $\\det\\mat{M} = \\det(\\mat{M}/\\mat{D})\\cdot\\det\\mat{D}$.'),
    op: '\\begin{bmatrix} \\mat{I} & -\\mat{B}\\mat{D}^{-1} \\\\ \\mat{0} & \\mat{I} \\end{bmatrix}\\mat{M}\\begin{bmatrix} \\mat{I} & \\mat{0} \\\\ -\\mat{D}^{-1}\\mat{C} & \\mat{I} \\end{bmatrix} = \\begin{bmatrix} \\mat{M}/\\mat{D} & \\mat{0} \\\\ \\mat{0} & \\mat{D} \\end{bmatrix}',
    costDone: 3,
  });
  frames.push({
    M: assemble(S, zeros(p, q), zeros(q, p), D),
    zero: ['B', 'C'],
    schur: 'A',
    focus: 'A',
    title: (en ? "Factor M/D" : "Factorizar M/D"),
    banner: (en ? 'The complement $\\mat{M}/\\mat{D}$ still needs factoring ($\\tfrac{2}{3}p^3$). The total is again $\\tfrac{2}{3}n^3$: elimination order changes what is inverted, not the work required.' : 'Falta factorizar el complemento $\\mat{M}/\\mat{D}$ ($\\tfrac{2}{3}p^3$). El total vuelve a ser $\\tfrac{2}{3}n^3$: el orden de eliminación cambia qué se invierte, no cuánto se trabaja.'),
    op: '\\mat{M} = \\begin{bmatrix} \\mat{I} & \\mat{B}\\mat{D}^{-1} \\\\ \\mat{0} & \\mat{I} \\end{bmatrix}\\begin{bmatrix} \\mat{M}/\\mat{D} & \\mat{0} \\\\ \\mat{0} & \\mat{D} \\end{bmatrix}\\begin{bmatrix} \\mat{I} & \\mat{0} \\\\ \\mat{D}^{-1}\\mat{C} & \\mat{I} \\end{bmatrix}',
    costDone: 4,
  });
  return { frames, singular: false, S, piv };
}

/** Matriz 6×6 con los cuatro bloques teñidos y separadores. */
function BlockMatrixView({ f, p, fs }: { f: Frame; p: number; fs: number }) {
  const regionOf = (i: number, j: number): Region => (i < p ? (j < p ? 'A' : 'B') : j < p ? 'C' : 'D');
  const bracket = (side: 'l' | 'r'): CSSProperties => ({
    width: 6,
    flex: 'none',
    border: '1.5px solid var(--ink-2)',
    [side === 'l' ? 'borderRight' : 'borderLeft']: 'none',
    borderRadius: side === 'l' ? '3px 0 0 3px' : '0 3px 3px 0',
  });
  return (
    <div style={{ display: 'inline-flex', alignItems: 'stretch', gap: 3 }}>
      <span style={bracket('l')} aria-hidden="true" />
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${N}, 5.6ch)`, fontFamily: 'var(--font-mono)', fontSize: fs, fontVariantNumeric: 'tabular-nums', padding: '2px 0' }}>
        {f.M.map((row, i) =>
          row.map((v, j) => {
            const r = regionOf(i, j);
            const isZero = f.zero.includes(r);
            const isS = f.schur === r;
            const color = isS ? C.S : C[r];
            const focus = f.focus === r;
            return (
              <span
                key={`${i}-${j}`}
                style={{
                  textAlign: 'right',
                  padding: '3px 0.6ch',
                  background: isZero ? 'transparent' : tint(color, focus ? 34 : isS ? 24 : 13),
                  color: isZero ? 'var(--ink-muted)' : 'var(--ink)',
                  borderRight: j === p - 1 ? '1.5px solid var(--line-strong)' : undefined,
                  borderBottom: i === p - 1 ? '1.5px solid var(--line-strong)' : undefined,
                  transition: 'background var(--dur-3) var(--ease-out)',
                  whiteSpace: 'nowrap',
                  fontWeight: isS ? 600 : 400,
                }}
              >
                {fmtCell(v)}
              </span>
            );
          }),
        )}
      </div>
      <span style={bracket('r')} aria-hidden="true" />
    </div>
  );
}

/** Barra apilada con los cuatro tramos de coste (fracción de 2n³/3). */
function CostBar({ p, side, done, locale }: { p: number; side: Side; done: number; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const q = N - p;
  const [a, bb] = side === 'A' ? [p, q] : [q, p];
  const parts = [
    { v: (2 / 3) * a ** 3, label: `${en ? "factor" : "factorizar"} ${side}`, color: side === 'A' ? C.A : C.D, tex: '\\tfrac{2}{3}' + (side === 'A' ? 'p^3' : 'q^3') },
    { v: 2 * a * a * bb, label: side === 'A' ? 'A⁻¹B' : 'D⁻¹C', color: side === 'A' ? C.B : C.C, tex: side === 'A' ? '2p^2q' : '2q^2p' },
    { v: 2 * a * bb * bb, label: side === 'A' ? 'C·(A⁻¹B)' : 'B·(D⁻¹C)', color: side === 'A' ? C.C : C.B, tex: side === 'A' ? '2pq^2' : '2qp^2' },
    { v: (2 / 3) * bb ** 3, label: side === 'A' ? (en ? "factor S" : "factorizar S") : (en ? "factor M/D" : "factorizar M/D"), color: C.S, tex: '\\tfrac{2}{3}' + (side === 'A' ? 'q^3' : 'p^3') },
  ];
  const total = (2 / 3) * N ** 3;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', height: 18, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--line)' }}>
        {parts.map((pt, i) => (
          <div
            key={i}
            title={pt.label}
            style={{
              width: `${(100 * pt.v) / total}%`,
              background: i < done ? tint(pt.color, 70) : tint(pt.color, 16),
              borderRight: i < 3 && pt.v > 0 ? '1px solid var(--viz-surface)' : undefined,
              transition: 'background var(--dur-3) var(--ease-out), width var(--dur-3) var(--ease-out)',
            }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
        {parts.map((pt, i) => (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, opacity: i < done ? 1 : 0.62 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: tint(pt.color, 70) }} />
            <RichText text={`${pt.label}: $${pt.tex}$ = ${Math.round((100 * pt.v) / total)} %`} />
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Eliminación por bloques animada sobre una matriz 6×6: complemento de Schur en la esquina, forma diagonal
 * por bloques, determinante por bloques y reparto del coste (que siempre suma 2n³/3).
 */
export default function BlockElimination({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetId>('spd');
  const [p, setP] = useState(3);
  const [side, setSide] = useState<Side>('A');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(720);
  const narrow = width < 560;

  const M = PRESETS[preset].M;
  const { frames, singular, S, piv } = useMemo(() => buildFrames(M, p, side, locale), [M, p, side, locale]);
  const stepper = useStepper(frames.length, { interval: 1500 });
  const s = Math.min(stepper.step, frames.length - 1);
  const f = frames[s];

  const restart = () => {
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const reset = () => {
    setPreset('spd');
    setP(3);
    setSide('A');
    restart();
  };

  const detM = det(M);
  const detPiv = det(piv);
  const detS = S ? det(S) : NaN;
  const minEigS = S && preset === 'spd' ? Math.min(...symEigvals(S)) : NaN;
  const fs = narrow ? 11.5 : 13.5;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press ▶ or advance step by step. Change the size $p$ of block $\\mat{A}$ and the block used for elimination." : "Pulsa ▶ o avanza paso a paso. Cambia el tamaño $p$ del bloque $\\mat{A}$ y el bloque con el que se elimina."}
      controls={
        <>
          <Select
            label={en ? "Matrix" : "Matriz"}
            value={preset}
            onChange={(v) => {
              setPreset(v);
              // en la matriz con pivote singular, el bloque 2×2 superior es singular: se muestra de entrada
              if (v === 'sing') {
                setP(2);
                setSide('A');
              }
              restart();
            }}
            options={(Object.keys(PRESETS) as PresetId[]).map((id) => ({ value: id, label: en ? (id === 'spd' ? 'Positive definite' : 'With singular pivot') : PRESETS[id].label }))}
          />
          <Slider
            label={en ? "Block $\\mat{A}$" : "Bloque $\\mat{A}$"}
            value={p}
            min={1}
            max={5}
            step={1}
            onChange={(v) => {
              setP(v);
              restart();
            }}
            format={(v) => `p = ${v}`}
          />
          <Segmented
            label={en ? "Pivot" : "Pivote"}
            value={side}
            onChange={(v) => {
              setSide(v);
              restart();
            }}
            options={[
              { value: 'A', label: (en ? "Eliminate with A" : "Eliminar con A") },
              { value: 'D', label: (en ? "Eliminate with D" : "Eliminar con D") },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={`$\\det ${side === 'A' ? '\\mat{A}' : '\\mat{D}'}$`} value={fmtCell(detPiv, 3)} />
          <Readout label={side === 'A' ? (en ? '$\\det \\mat{S}$, with $\\mat{S} = \\mat{M}/\\mat{A}$' : '$\\det \\mat{S}$, con $\\mat{S} = \\mat{M}/\\mat{A}$') : '$\\det(\\mat{M}/\\mat{D})$'} value={singular ? (en ? "does not exist" : "no existe") : fmtCell(detS, 3)} />
          <Readout label={en ? "Product of both" : "Producto de los dos"} value={singular ? (en ? "does not exist" : "no existe") : fmtCell(detPiv * detS, 3)} emphasis />
          <Readout label={en ? "$\\det \\mat{M}$ (direct)" : "$\\det \\mat{M}$ (directo)"} value={fmtCell(detM, 3)} />
          {preset === 'spd' && !singular && <Readout label={en ? "Smallest eigenvalue of the complement" : "Menor autovalor del complemento"} value={`${fmtCell(minEigS, 3)} > 0`} />}
        </>
      }
    >
      <div ref={wrapRef} style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '2px 2px 4px' }}>
        <Player locale={locale} stepper={stepper} label={(st) => frames[Math.min(st, frames.length - 1)].title} />
        <div style={{ minHeight: narrow ? '8.4em' : '4.8em', fontSize: 'var(--text-sm)', lineHeight: 1.55, color: 'var(--ink-2)' }}>
          <RichText text={f.banner} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: narrow ? 12 : 24, justifyContent: 'center', alignItems: 'center' }}>
          <BlockMatrixView f={f} p={p} fs={fs} />
          <div style={{ flex: '1 1 260px', minWidth: 0, maxWidth: 420, overflowX: 'auto' }}>
            <LiveTex tex={f.op} />
          </div>
        </div>
        {singular && s === frames.length - 1 && (
          <Callout tone="warn">
            <RichText text={(en ? `With $p = ${p}$ the pivot block is singular. Try ${side === 'A' ? '“Eliminate with D”' : '“Eliminate with A”'} or change $p$: invertibility of $\\mat{M}$ does not guarantee invertibility of its blocks.` : `Con $p = ${p}$ el bloque pivote es singular. Prueba ${side === 'A' ? '«Eliminar con D»' : '«Eliminar con A»'} o mueve $p$: la invertibilidad de $\\mat{M}$ no garantiza la de sus bloques.`)} />
          </Callout>
        )}
        {!singular && <CostBar locale={locale} p={p} side={side} done={f.costDone} />}
        <Legend
          items={[
            { label: '$\\mat{A}$', color: C.A, kind: 'area' },
            { label: '$\\mat{B}$', color: C.B, kind: 'area' },
            { label: '$\\mat{C}$', color: C.C, kind: 'area' },
            { label: '$\\mat{D}$', color: C.D, kind: 'area' },
            { label: (en ? "Schur complement" : "complemento de Schur"), color: C.S, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}

