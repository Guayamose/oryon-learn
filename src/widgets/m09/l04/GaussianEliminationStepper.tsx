import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Slider, Toggle, Segmented, Readout, Callout, RichText, MatrixInput, Player, useStepper, Legend, ROLE, useNarrow } from '@/widgets/kit';
import { eliminate, cell, sci, texSci, f32, ident, useMounted, type Mat } from './lib';

/*
  Interactivo 1 de m09-l04: eliminación gaussiana paso a paso.
  Pregunta: ¿qué hace exactamente un pivote diminuto y por qué el pivoteo parcial lo arregla?
  La matriz 5×5 (editable) tiene a₁₁ = ε, fijado por el deslizador. Se resuelve A x = b con b = A·(1, …, 1)
  calculado en doble, de modo que la solución exacta de los datos es (1, …, 1) salvo el redondeo de b
  (error relativo del orden de κ(A) u, con κ(A) ≈ 3.8 para la matriz inicial). La eliminación se hace de verdad
  en doble (aritmética de JavaScript) o en float32 exacto (Math.fround tras cada operación). Cada paso guarda la
  matriz in situ: multiplicadores de L bajo la diagonal (naranja), filas de U (azul) y el complemento de Schur activo.
  Lecturas: máx |l|, factor de crecimiento, máx |L̂Û − PA| (la información que se ha perdido) y el error final,
  comparado con el que daría la otra estrategia de pivoteo.
*/

const N = 5;
const BASE: Mat = [
  [0, 1, 2, -1, 1],
  [2, 1, 0, 1, -1],
  [1, 3, 1, 0, 2],
  [-1, 0, 2, 3, 1],
  [1, -2, 1, 1, 3],
];
const DEFAULT_LOG_EPS = -13;
type Prec = 'f64' | 'f32';

const withEps = (B: Mat, e: number): Mat => B.map((r, i) => r.map((v, j) => (i === 0 && j === 0 ? e : v)));

function relErr(x: number[]) {
  if (x.some((v) => !Number.isFinite(v))) return Infinity;
  return Math.max(...x.map((v) => Math.abs(v - 1)));
}

export default function GaussianEliminationStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const mounted = useMounted();
  const narrow = useNarrow();
  const [B, setB] = useState<Mat>(BASE);
  const [logEps, setLogEps] = useState(DEFAULT_LOG_EPS);
  const [pivot, setPivot] = useState(false);
  const [prec, setPrec] = useState<Prec>('f64');
  const eps = 10 ** logEps;
  const A = useMemo(() => withEps(B, eps), [B, eps]);
  const fl = prec === 'f32' ? f32 : ident;

  const { res, other } = useMemo(() => {
    const b = A.map((r) => r.reduce((s, v) => s + v, 0));
    return { res: eliminate(A, b, pivot, fl), other: eliminate(A, b, !pivot, fl) };
  }, [A, pivot, fl]);

  const total = res.snaps.length + 1;
  const stepper = useStepper(total, { interval: 1100, startAtEnd: true });
  const step = Math.min(stepper.step, total - 1);
  const showSolution = step === total - 1;
  const snap = res.snaps[Math.min(step, res.snaps.length - 1)];
  const k = snap.k;
  const maxA = Math.max(...A.flat().map(Math.abs));

  const err = relErr(res.x);
  const errOther = relErr(other.x);

  const reset = () => {
    setB(BASE);
    setLogEps(DEFAULT_LOG_EPS);
    setPivot(false);
    setPrec('f64');
    stepper.setPlaying(false);
    stepper.setStep(Number.MAX_SAFE_INTEGER);
  };

  const label = (s: number) => {
    if (s === 0) return english ? 'initial matrix' : 'matriz inicial';
    if (s >= total - 1) return english ? 'back substitution' : 'sustitución regresiva';
    return english ? `column ${s} eliminated` : `columna ${s} eliminada`;
  };

  const stepText = (() => {
    if (english) {
      if (step === 0) return 'Matrix $[\\mat{A} \\mid \\vb{b}]$ before starting.';
      if (showSolution) return res.zeroPivot ? 'A pivot was exactly 0: elimination without pivoting stops.' : 'Back substitution with $\\hat{\\mat{U}}$ and the transformed right-hand side.';
      const piv = snap.M[k - 1][k - 1];
      const swap = snap.swappedFrom >= 0 ? `; original row ${snap.swappedFrom + 1} moves up` : '';
      return `Column ${k}: pivot $${texSci(piv, 2)}$${swap}.`;
    }
    if (step === 0) return 'Matriz $[\\mat{A} \\mid \\vb{b}]$ antes de empezar.';
    if (showSolution) return res.zeroPivot ? 'Un pivote ha salido exactamente 0: la eliminación sin pivoteo se detiene.' : 'Sustitución regresiva con $\\hat{\\mat{U}}$ y el lado derecho transformado.';
    const piv = snap.M[k - 1][k - 1];
    const swap = snap.swappedFrom >= 0 ? `; se sube la fila original ${snap.swappedFrom + 1}` : '';
    return `Columna ${k}: pivote $${texSci(piv, 2)}$${swap}.`;
  })();

  const cellStyle = (i: number, j: number, v: number): CSSProperties => {
    const isL = i > j && j < k;
    const isU = i <= j && i < k;
    const isPivot = !showSolution && step > 0 && i === k - 1 && j === k - 1;
    const huge = !isL && Math.abs(v) > 1e3 * maxA;
    const bg = isL ? `color-mix(in srgb, ${ROLE.e1} 16%, transparent)` : isU ? `color-mix(in srgb, ${ROLE.u} 13%, transparent)` : 'transparent';
    return {
      background: bg,
      border: isPivot ? '2px solid var(--accent)' : '1px solid var(--viz-grid)',
      borderRadius: 4,
      padding: '0.3rem 0.1rem',
      textAlign: 'center',
      fontFamily: 'var(--font-mono)',
      fontSize: narrow ? '0.64rem' : '0.76rem',
      fontVariantNumeric: 'tabular-nums',
      color: huge ? 'var(--viz-8)' : isL ? 'var(--ink-1)' : 'var(--ink-1)',
      fontWeight: huge || Math.abs(v) > 1e3 ? 700 : 400,
      minWidth: 0,
      overflow: 'hidden',
      whiteSpace: 'nowrap',
    };
  };

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={reset}
      hint={english ? 'Step through or inspect the final state. Lower ε without pivoting and observe the multipliers; then enable pivoting.' : 'Avanza paso a paso o mira el estado final. Baja ε sin pivoteo y observa los multiplicadores; luego activa el pivoteo.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={label} />
          <Slider label={english ? 'Pivot $a_{11} = \\varepsilon$' : 'Pivote $a_{11} = \\varepsilon$'} value={logEps} min={-18} max={0} step={0.5} onChange={setLogEps} format={(v) => sci(10 ** v, 2)} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.25rem', alignItems: 'center' }}>
            <Toggle label={english ? 'Partial pivoting' : 'Pivoteo parcial'} checked={pivot} onChange={setPivot} />
            <Segmented
              label={english ? 'Arithmetic' : 'Aritmética'}
              value={prec}
              onChange={setPrec}
              options={[
                { value: 'f64', label: 'float64' },
                { value: 'f32', label: 'float32' },
              ]}
            />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Largest multiplier $\\max\\abs{l_{ij}}$' : 'Mayor multiplicador $\\max\\abs{l_{ij}}$'} value={sci(res.maxL, 2)} emphasis={res.maxL > 1} />
          <Readout label={english ? 'Growth factor $\\rho$' : 'Factor de crecimiento $\\rho$'} value={sci(res.rho, 2)} emphasis={res.rho > 100} />
          <Readout label={english ? 'Information lost $\\max\\abs{\\hat{\\mat{L}}\\hat{\\mat{U}} - \\mat{P}\\mat{A}}$' : 'Información perdida $\\max\\abs{\\hat{\\mat{L}}\\hat{\\mat{U}} - \\mat{P}\\mat{A}}$'} value={res.zeroPivot ? (english ? 'not applicable' : 'no aplica') : sci(res.resid, 2)} />
          <Readout label={english ? 'Error in $\\hat{\\vb{x}}$: $\\max_i\\abs{\\hat x_i - 1}$' : 'Error de $\\hat{\\vb{x}}$: $\\max_i\\abs{\\hat x_i - 1}$'} value={sci(err, 2)} emphasis />
          <Readout label={pivot ? (english ? 'Same error without pivoting' : 'El mismo error sin pivoteo') : (english ? 'Same error with pivoting' : 'El mismo error con pivoteo')} value={sci(errOther, 2)} />
          {!pivot && err > 1e-6 && (
            <Callout tone="warn">
              <RichText
                text={english ? `${err >= 0.1 || !Number.isFinite(err) ? 'No correct digits remain' : `Only about ${Math.floor(-Math.log10(err))} correct digits remain`}, and the problem is not to blame: with pivoting the error is ${sci(errOther, 1)}.` : `${err >= 0.1 || !Number.isFinite(err) ? 'No queda ninguna cifra correcta' : `Solo quedan unas ${Math.floor(-Math.log10(err))} cifras correctas`}, y no es culpa del problema: con pivoteo el error es ${sci(errOther, 1)}.`}
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '500 0.82rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.4rem 0.1rem', minHeight: '2.4em' }}>
        <RichText text={stepText} />
      </div>
      <div
        role="table"
        aria-label={english ? 'In-place matrix during elimination' : 'Matriz in situ durante la eliminación'}
        style={{ display: 'grid', gridTemplateColumns: `1.6rem repeat(${N}, minmax(0, 1fr)) 0.4rem minmax(0, 1fr)`, gap: '0.22rem', alignItems: 'stretch' }}
      >
        <span />
        {Array.from({ length: N }, (_, j) => (
          <span key={`h${j}`} style={{ textAlign: 'center', fontSize: '0.72rem', color: 'var(--ink-3)' }}>
            {`col ${j + 1}`}
          </span>
        ))}
        <span />
        <span style={{ textAlign: 'center', fontSize: '0.72rem', color: 'var(--ink-3)' }}>b</span>
        {snap.M.map((row, i) => (
          <div key={i} role="row" style={{ display: 'contents' }}>
            <span title={english ? 'original row' : 'fila original'} style={{ fontSize: '0.72rem', color: 'var(--ink-3)', alignSelf: 'center', textAlign: 'right' }}>
              {`f${snap.perm[i] + 1}`}
            </span>
            {row.map((v, j) => (
              <span key={j} role="cell" style={cellStyle(i, j, v)}>
                {cell(v, narrow)}
              </span>
            ))}
            <span />
            <span role="cell" style={{ ...cellStyle(i, N, snap.rhs[i]), background: 'transparent' }}>
              {cell(snap.rhs[i], narrow)}
            </span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: '0.55rem', display: 'grid', gridTemplateColumns: `1.6rem repeat(${N}, minmax(0, 1fr)) 0.4rem minmax(0, 1fr)`, gap: '0.22rem', opacity: showSolution ? 1 : 0.35 }}>
        <span style={{ fontSize: '0.72rem', color: 'var(--ink-3)', alignSelf: 'center', textAlign: 'right' }}>x̂</span>
        {res.x.map((v, j) => (
          <span
            key={j}
            style={{
              textAlign: 'center',
              fontFamily: 'var(--font-mono)',
              fontSize: narrow ? '0.64rem' : '0.76rem',
              padding: '0.3rem 0.1rem',
              borderRadius: 4,
              border: '1px solid var(--viz-grid)',
              background: showSolution ? `color-mix(in srgb, ${Math.abs(v - 1) > 1e-6 ? 'var(--viz-8)' : 'var(--viz-3)'} 16%, transparent)` : 'transparent',
              minWidth: 0,
              overflow: 'hidden',
              whiteSpace: 'nowrap',
            }}
          >
            {showSolution ? (Number.isFinite(v) ? (Math.abs(v - 1) < 0.01 ? v.toFixed(narrow ? 3 : 6) : cell(v, narrow)) : 'NaN') : '?'}
          </span>
        ))}
      </div>
      <div style={{ marginTop: '0.45rem' }}>
        <Legend
          items={[
            { label: english ? 'multipliers $l_{ij}$ (stored where zeros were)' : 'multiplicadores $l_{ij}$ (se guardan donde había ceros)', color: ROLE.e1, kind: 'area' },
            { label: english ? 'completed rows of $\\hat{\\mat{U}}$' : 'filas terminadas de $\\hat{\\mat{U}}$', color: ROLE.u, kind: 'area' },
            { label: english ? 'entries grown beyond $10^3\\max\\abs{a_{ij}}$' : 'entradas que han crecido más de $10^3\\max\\abs{a_{ij}}$', color: 'var(--viz-8)', kind: 'dot' },
          ]}
        />
      </div>
      {mounted && (
        <details style={{ marginTop: '0.4rem' }}>
          <summary style={{ cursor: 'pointer', font: '500 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>{english ? 'Edit entries of A (a₁₁ is set by the ε slider)' : 'Editar las entradas de A (a₁₁ la fija el deslizador ε)'}</summary>
          <div style={{ marginTop: '0.4rem', overflowX: 'auto', maxWidth: '100%' }}>
            <MatrixInput
              value={A}
              step={0.5}
              digits={1}
              name="A"
              onChange={(m) => setB(m.map((r, i) => r.map((v, j) => (i === 0 && j === 0 ? B[0][0] : v))))}
            />
          </div>
        </details>
      )}
    </Widget>
  );
}
