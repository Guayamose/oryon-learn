import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Player, useStepper, useNarrow } from '@/widgets/kit';
import { householderQR, triuR, backSolve, givens, normalGen, sci, ClientOnly, type Mat } from './lib';

/*
  Interactivo 4 de m09-l05: rotaciones de Givens una a una.
  Pregunta: ¿cuántas rotaciones hacen falta para devolver la forma triangular cuando la estructura casi la tiene,
  y por qué eso permite actualizar una regresión sin rehacerla?
  Tres casos, todos calculados en doble precisión a partir de un modelo explícito con semilla fija:
  - «Añadir una fila»: la R̃ de la QR de [A b] (A de 12 × 3: columnas 1, x, x²; b = 1 + 2x − 0.5x² + ruido)
    con una observación nueva debajo. Cuatro rotaciones (tres para R y una para el residuo ρ) dan la R̃ de los
    13 datos; las lecturas comparan los coeficientes con la QR de Householder rehecha desde cero.
  - «Hessenberg»: una 5 × 4 con ceros bajo la subdiagonal; una rotación por columna.
  - «Quitar una columna»: al borrar la segunda columna de R queda una Hessenberg en las columnas siguientes.
  Cada paso aplica una rotación y resalta las dos filas que mezcla.
*/

type Mode = 'row' | 'hess' | 'delcol';
interface Frame {
  M: Mat;
  rows: [number, number] | null;
  zeroed: [number, number] | null;
  cs: [number, number] | null;
}

const C_ROW = 'var(--viz-1)';
const C_ZERO = 'var(--viz-5)';

function regressionData() {
  const g = normalGen(21);
  const xs = Array.from({ length: 13 }, () => 2 * g());
  const ys = xs.map((x) => 1 + 2 * x - 0.5 * x * x + 0.3 * g());
  const rows = xs.map((x, i) => [1, x, x * x, ys[i]]);
  return { old: rows.slice(0, 12), extra: rows[12], all: rows };
}

/** R̃ de [A b] con diagonal positiva (la de Householder, con los signos normalizados). */
function rTilde(rows: Mat): Mat {
  const R = triuR(householderQR(rows));
  return R.map((r, i) => (r[i] < 0 ? r.map((v) => -v) : r));
}

function rotateFrames(M0: Mat, plan: [number, number, number][]): Frame[] {
  const frames: Frame[] = [{ M: M0.map((r) => r.slice()), rows: null, zeroed: null, cs: null }];
  let M = M0.map((r) => r.slice());
  for (const [i, k, j] of plan) {
    // rota las filas i (pivote) y k para anular M[k][j]
    const [c, s, r] = givens(M[i][j], M[k][j]);
    M = M.map((row) => row.slice());
    for (let q = 0; q < M[0].length; q++) {
      const a = M[i][q];
      const b = M[k][q];
      M[i][q] = c * a + s * b;
      M[k][q] = -s * a + c * b;
    }
    M[i][j] = r;
    M[k][j] = 0;
    frames.push({ M, rows: [i, k], zeroed: [k, j], cs: [c, s] });
  }
  return frames;
}

function build(mode: Mode) {
  if (mode === 'row') {
    const { old, extra, all } = regressionData();
    const R0 = rTilde(old);
    const M0 = [...R0, extra.slice()];
    const plan: [number, number, number][] = [0, 1, 2, 3].map((j) => [j, 4, j]);
    const frames = rotateFrames(M0, plan);
    const Rfin = frames[frames.length - 1].M;
    const solve = (Rt: Mat) =>
      backSolve(
        Rt.slice(0, 3).map((r) => r.slice(0, 3)),
        Rt.slice(0, 3).map((r) => r[3]),
      );
    const xOld = solve(R0);
    const xNew = solve(Rfin);
    const Rref = rTilde(all);
    const xRef = solve(Rref);
    const rhoOld = Math.abs(R0[3][3]);
    const rhoNew = Math.abs(Rfin[3][3]);
    return { frames, colLabels: ['1', 'x', 'x²', 'b'], extra: { xOld, xNew, xRef, rhoOld, rhoNew, rhoRef: Math.abs(Rref[3][3]), e: extra } };
  }
  if (mode === 'hess') {
    const g = normalGen(5);
    const M0 = Array.from({ length: 5 }, (_, i) => Array.from({ length: 4 }, (_, j) => (i <= j + 1 ? Math.round(g() * 100) / 100 : 0)));
    const plan: [number, number, number][] = [0, 1, 2, 3].map((j) => [j, j + 1, j]);
    return { frames: rotateFrames(M0, plan), colLabels: ['1', '2', '3', '4'], extra: null };
  }
  const g = normalGen(9);
  const A = Array.from({ length: 8 }, () => Array.from({ length: 5 }, () => Math.round(g() * 100) / 100));
  const R = triuR(householderQR(A));
  const M0 = R.map((r) => r.filter((_, j) => j !== 1));
  const plan: [number, number, number][] = [1, 2, 3].map((j) => [j, j + 1, j]);
  return { frames: rotateFrames(M0, plan), colLabels: ['1', '3', '4', '5'], extra: null };
}

const fmt = (v: number) => (v === 0 ? '0' : Math.abs(v) < 5e-13 ? sci(v, 1) : (v < 0 ? '−' : '') + Math.abs(v).toFixed(3));

function GivensUpdateInner({ locale }: { locale: 'es' | 'en' }) {
  const english = locale === 'en';
  const [mode, setMode] = useState<Mode>('row');
  const data = useMemo(() => build(mode), [mode]);
  const stepper = useStepper(data.frames.length, { interval: 1100 });
  const narrow = useNarrow();
  const k = Math.min(stepper.step, data.frames.length - 1);
  const fr = data.frames[k];
  const next = data.frames[Math.min(k + 1, data.frames.length - 1)];
  const done = k === data.frames.length - 1;
  const m = fr.M.length;
  const n = fr.M[0].length;
  const ex = data.extra;
  const rotations = data.frames.length - 1;
  // flops: una rotación sobre dos filas de longitud L cuesta unos 6L
  const givensFlops = data.frames.slice(1, k + 1).reduce((acc, f) => acc + 6 * (n - (f.zeroed ? f.zeroed[1] : 0)), 0);
  const refactor = mode === 'row' ? Math.round(2 * 13 * 16 - (2 * 64) / 3) : null;

  const statusText = (() => {
    if (english) {
      if (mode === 'row') {
        if (!done) return 'Each rotation mixes the new row with a row of $\\tilde{\\mat{R}}$ and zeros one entry of the new row, left to right. The rows of $\\tilde{\\mat{R}}$ are not filled in.';
        return `Four rotations suffice: coefficients agree with QR recomputed from scratch within ${sci(Math.max(...ex!.xNew.map((v, i) => Math.abs(v - ex!.xRef[i]) / Math.abs(ex!.xRef[i]))))} relative error, and $\\rho$ goes from ${ex!.rhoOld.toFixed(4)} to ${ex!.rhoNew.toFixed(4)} $= \\sqrt{\\rho^2 + e^2}$.`;
      }
      if (mode === 'hess') return done ? 'Four rotations, one per column: $\\bigO(n^2)$ flops instead of $\\bigO(n^3)$ for general QR. This is the step repeated by the QR eigenvalue algorithm.' : 'Each column has one element below the diagonal: one rotation of adjacent rows zeros it without touching zeros in previous columns.';
      return done ? 'Three rotations restore triangular form and the last row becomes zero: this is R for A without its second column.' : 'Removing column 2 of R leaves one element below the diagonal in subsequent columns: Hessenberg form from column 2.';
    }
    if (mode === 'row') {
      if (!done) return 'Cada rotación mezcla la fila nueva con una fila de $\\tilde{\\mat{R}}$ y anula una entrada de la fila nueva, de izquierda a derecha. Las filas de $\\tilde{\\mat{R}}$ no se rellenan.';
      return `Cuatro rotaciones bastan: los coeficientes coinciden con la QR rehecha desde cero salvo ${sci(Math.max(...ex!.xNew.map((v, i) => Math.abs(v - ex!.xRef[i]) / Math.abs(ex!.xRef[i]))))} relativo, y $\\rho$ pasa de ${ex!.rhoOld.toFixed(4)} a ${ex!.rhoNew.toFixed(4)} $= \\sqrt{\\rho^2 + e^2}$.`;
    }
    if (mode === 'hess') return done ? 'Cuatro rotaciones, una por columna: $\\bigO(n^2)$ flops en lugar de los $\\bigO(n^3)$ de una QR general. Es el paso que repite el algoritmo QR de autovalores.' : 'Cada columna tiene un solo elemento bajo la diagonal: una rotación de dos filas vecinas lo anula sin tocar los ceros de las columnas anteriores.';
    return done ? 'Tres rotaciones devuelven la forma triangular y la última fila queda nula: es la R de A sin su segunda columna.' : 'Al quitar la columna 2 de R, las columnas siguientes conservan un elemento bajo la diagonal: forma de Hessenberg desde la columna 2.';
  })();

  const cell = (i: number, j: number) => {
    const v = fr.M[i][j];
    const nextRows = !done && next.rows ? next.rows : null;
    const inRows = nextRows ? nextRows.includes(i) : false;
    const target = !done && next.zeroed && next.zeroed[0] === i && next.zeroed[1] === j;
    const justZeroed = fr.zeroed && fr.zeroed[0] === i && fr.zeroed[1] === j;
    const isNewRow = mode === 'row' && i === m - 1;
    return (
      <div
        key={`${i}-${j}`}
        style={{
          minWidth: 0,
          padding: narrow ? '0.3rem 0.1rem' : '0.4rem 0.3rem',
          textAlign: 'right',
          fontFamily: 'var(--font-mono)',
          fontSize: narrow ? '0.72rem' : '0.82rem',
          color: v === 0 ? 'var(--ink-3)' : 'var(--ink)',
          background: inRows ? 'color-mix(in srgb, var(--viz-1) 14%, transparent)' : isNewRow ? 'color-mix(in srgb, var(--ink-3) 10%, transparent)' : 'transparent',
          outline: target ? `2px solid ${C_ZERO}` : justZeroed ? `2px dashed ${C_ZERO}` : 'none',
          outlineOffset: -2,
          borderRadius: 4,
          borderLeft: j === n - 1 && mode === 'row' ? '1px solid var(--viz-grid)' : undefined,
          overflow: 'hidden',
          whiteSpace: 'nowrap',
        }}
      >
        {fmt(v)}
      </div>
    );
  };

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setMode('row');
        stepper.setPlaying(false);
        stepper.setStep(0);
      }}
      hint={english ? 'Press play or step through: each step is a Givens rotation of the two highlighted rows.' : 'Pulsa reproducir o avanza paso a paso: cada paso es una rotación de Givens sobre las dos filas resaltadas.'}
      controls={
        <>
          <Segmented
            label={english ? 'Case' : 'Caso'}
            value={mode}
            options={[
              { value: 'row', label: english ? 'Add a row' : 'Añadir una fila' },
              { value: 'hess', label: 'Hessenberg' },
              { value: 'delcol', label: english ? 'Remove a column' : 'Quitar una columna' },
            ]}
            onChange={(v) => {
              setMode(v as Mode);
              stepper.setPlaying(false);
              stepper.setStep(0);
            }}
          />
          <Player locale={locale} stepper={stepper} label={(s) => `${english ? 'rotation' : 'rotación'} ${s} ${english ? 'of' : 'de'} ${rotations}`} />
        </>
      }
      readouts={
        <>
          {!done && next.cs && next.rows && <Readout label={`${english ? 'Next rotation: rows' : 'Siguiente rotación: filas'} ${next.rows[0] + 1} ${english ? 'and' : 'y'} ${next.rows[1] + 1 === m && mode === 'row' ? (english ? 'new' : 'nueva') : next.rows[1] + 1}`} value={`c = ${fmt(next.cs[0])}, s = ${fmt(next.cs[1])}`} color={C_ROW} />}
          <Readout label={english ? 'Rotation flops so far' : 'Flops de las rotaciones hasta aquí'} value={String(givensFlops)} />
          {refactor !== null && <Readout label={english ? 'Recompute QR for all 13 data points' : 'Rehacer la QR de los 13 datos'} value={`≈ ${refactor} flops`} />}
          <Callout tone={done ? 'good' : 'info'}>
            <RichText text={statusText} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: `3.2rem repeat(${n}, minmax(0, 1fr))`, gap: 2, alignItems: 'center', maxWidth: 520, margin: '0 auto' }}>
        <div />
        {data.colLabels.map((c, j) => (
          <div key={`h${j}`} style={{ textAlign: 'right', font: '600 0.75rem var(--font-sans)', color: 'var(--ink-3)', padding: '0 0.3rem', minWidth: 0 }}>
            {c}
          </div>
        ))}
        {fr.M.map((_, i) => (
          <div key={`r${i}`} style={{ display: 'contents' }}>
            <div style={{ font: '0.72rem var(--font-sans)', color: 'var(--ink-3)', textAlign: 'right', paddingRight: '0.3rem' }}>{mode === 'row' && i === m - 1 ? (english ? 'new' : 'nueva') : i + 1}</div>
            {fr.M[i].map((__, j) => cell(i, j))}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 1rem', justifyContent: 'center', marginTop: '0.6rem', font: '0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
        <span>
          <span style={{ display: 'inline-block', width: 14, height: 10, background: 'color-mix(in srgb, var(--viz-1) 14%, transparent)', marginRight: 6, verticalAlign: 'middle' }} />
          {english ? 'rows mixed by the next rotation' : 'filas que mezcla la siguiente rotación'}
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 12, height: 10, outline: `2px solid ${C_ZERO}`, outlineOffset: -2, marginRight: 6, verticalAlign: 'middle' }} />
          {english ? 'entry zeroed' : 'entrada que anula'}
        </span>
        {mode === 'row' && (
          <span>
            <RichText text={english ? 'column $b$: $\\mat{Q}\\T\\vb{b}$ and, on the diagonal, $\\rho = \\norm{\\vb{r}}$' : 'columna $b$: $\\mat{Q}\\T\\vb{b}$ y, en la diagonal, $\\rho = \\norm{\\vb{r}}$'} />
          </span>
        )}
      </div>
      {ex && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) repeat(4, minmax(0, 1fr))', gap: '2px 6px', maxWidth: 560, margin: '0.8rem auto 0', font: `${narrow ? '0.72rem' : '0.8rem'} var(--font-sans)` }}>
          {['', 'c₀', 'c₁', 'c₂', 'ρ'].map((h, j) => (
            <div key={`th${j}`} style={{ color: 'var(--ink-3)', fontWeight: 600, textAlign: j ? 'right' : 'left' }}>
              {h}
            </div>
          ))}
          {[
            { label: english ? '12 data points' : '12 datos', x: ex.xOld, rho: ex.rhoOld, show: true, strong: false },
            { label: english ? '13 points, Givens' : '13 datos, Givens', x: ex.xNew, rho: ex.rhoNew, show: done, strong: true },
            { label: english ? '13 points, QR from scratch' : '13 datos, QR desde cero', x: ex.xRef, rho: ex.rhoRef, show: true, strong: false },
          ].map((row) => (
            <div key={row.label} style={{ display: 'contents' }}>
              <div style={{ color: 'var(--ink-2)', minWidth: 0 }}>{row.label}</div>
              {[...row.x, row.rho].map((v, j) => (
                <div key={j} style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: row.strong ? 'var(--ink)' : 'var(--ink-2)', fontWeight: row.strong ? 600 : 400, minWidth: 0 }}>
                  {row.show ? fmt(v) : '…'}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </Widget>
  );
}

export default function GivensUpdate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  return (
    <ClientOnly minHeight={560}>
      <GivensUpdateInner locale={locale} />
    </ClientOnly>
  );
}
