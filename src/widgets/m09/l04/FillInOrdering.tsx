import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Player, useStepper, RichText, fmtCount, useNarrow } from '@/widgets/kit';
import { symbolicCholesky } from './lib';

/*
  Interactivo 4 de m09-l04: el orden importa (relleno en matrices dispersas).
  Pregunta: ¿por qué la misma matriz, con las filas y columnas en otro orden, se factoriza en O(n) o en O(n³)?
  Patrón de una matriz simétrica definida positiva con estructura de flecha (diagonal más una fila y una columna
  densas) o en banda. La factorización simbólica de Cholesky (sin cancelaciones exactas) marca cada entrada de L
  con el paso en que aparece: el paso k une todos los vecinos de k mayores que k (la regla del grafo de eliminación).
  El lector avanza paso a paso y ve aparecer el relleno; las lecturas cuentan nnz(L) y los flops ≈ Σ c_k², donde
  c_k es el número de no nulos bajo la diagonal en la columna k de L.
*/

type Kind = 'first' | 'last' | 'band';
const KIND_LABEL: Record<Kind, string> = { first: 'fila densa al principio', last: 'fila densa al final', band: 'banda (p = 2)' };

function pattern(kind: Kind, n: number): boolean[][] {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i === j) return true;
      if (kind === 'first') return i === 0 || j === 0;
      if (kind === 'last') return i === n - 1 || j === n - 1;
      return Math.abs(i - j) <= 2;
    }),
  );
}

export default function FillInOrdering({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [kind, setKind] = useState<Kind>('first');
  const [n, setN] = useState(12);
  const P = useMemo(() => pattern(kind, n), [kind, n]);
  const born = useMemo(() => symbolicCholesky(P), [P]);
  const stepper = useStepper(n + 1, { interval: 450, startAtEnd: true });
  const k = Math.min(stepper.step, n);

  const stats = useMemo(() => {
    let nnzA = 0;
    let nnzL = 0;
    let fill = 0;
    let flops = 0;
    for (let j = 0; j < n; j++) {
      let ck = 0;
      for (let i = j; i < n; i++) {
        if (P[i][j]) nnzA++;
        if (born[i][j] >= 0) {
          nnzL++;
          if (born[i][j] > 0) fill++;
          if (i > j) ck++;
        }
      }
      flops += ck * ck;
    }
    return { nnzA, nnzL, fill, flops };
  }, [P, born, n]);

  const size = 100;
  const cs = size / n;
  const gap = Math.min(0.12 * cs, 0.6);
  const grid = (which: 'A' | 'L') => (
    <svg viewBox={`-1 -1 ${size + 2} ${size + 2}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={which === 'A' ? (english ? 'Pattern of A' : 'Patrón de A') : (english ? 'Pattern of L' : 'Patrón de L')}>
      <rect x={-0.5} y={-0.5} width={size + 1} height={size + 1} fill="none" stroke="var(--viz-grid)" strokeWidth={0.5} />
      {which === 'L' && k > 0 && k <= n && (
        <rect x={(k - 1) * cs} y={-0.5} width={cs} height={size + 1} fill="var(--accent)" opacity={0.12} />
      )}
      {Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
          let fillColor: string | null = null;
          if (which === 'A') {
            if (P[i][j]) fillColor = 'var(--viz-1)';
          } else if (j <= i) {
            const b = born[i][j];
            if (b === 0) fillColor = 'var(--viz-1)';
            else if (b > 0 && b <= k) fillColor = 'var(--viz-8)';
          }
          if (!fillColor) return null;
          return (
            <rect
              key={`${i}-${j}`}
              x={Math.round((j * cs + gap / 2) * 100) / 100}
              y={Math.round((i * cs + gap / 2) * 100) / 100}
              width={Math.round((cs - gap) * 100) / 100}
              height={Math.round((cs - gap) * 100) / 100}
              fill={fillColor}
              opacity={which === 'L' && j >= k && born[i][j] === 0 ? 0.45 : 1}
            />
          );
        }),
      )}
    </svg>
  );

  const label = (s: number) => (s === 0 ? (english ? 'before starting' : 'antes de empezar') : (english ? `column ${s} eliminated` : `columna ${s} eliminada`));

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setKind('first');
        setN(12);
        stepper.setPlaying(false);
        stepper.setStep(Number.MAX_SAFE_INTEGER);
      }}
      hint={english ? 'Step through with the dense row first and then last. Each red square is a zero entry of A that L cannot leave zero.' : 'Avanza paso a paso con la fila densa al principio y después al final. Cada cuadrado rojo es una entrada nula de A que L no puede dejar a cero.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={label} />
          <Segmented label={english ? 'Ordering' : 'Orden'} value={kind} onChange={(v) => { setKind(v); stepper.setStep(Number.MAX_SAFE_INTEGER); }} options={(Object.keys(KIND_LABEL) as Kind[]).map((v) => ({ value: v, label: english ? ({ first: 'dense row first', last: 'dense row last', band: 'band (p = 2)' } as Record<Kind, string>)[v] : KIND_LABEL[v] }))} />
          <Slider label={english ? 'Size $n$' : 'Tamaño $n$'} value={n} min={6} max={40} step={1} onChange={(v) => { setN(Math.round(v)); stepper.setStep(Number.MAX_SAFE_INTEGER); }} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Nonzeros in lower triangle of $\\mat{A}$' : 'No nulos en el triángulo inferior de $\\mat{A}$'} value={fmtCount(stats.nnzA)} />
          <Readout label={english ? 'Nonzeros in $\\mat{L}$' : 'No nulos en $\\mat{L}$'} value={fmtCount(stats.nnzL)} emphasis />
          <Readout label={english ? 'Fill-in (zeros in $\\mat{A}$ filled by $\\mat{L}$)' : 'Relleno (nulos de $\\mat{A}$ que $\\mat{L}$ llena)'} value={fmtCount(stats.fill)} emphasis={stats.fill > 0} />
          <Readout label="Flops $\approx \sum_k c_k^2$" value={fmtCount(stats.flops)} />
          <Readout label={english ? 'Dense Cholesky, $n^3/3$' : 'Cholesky densa, $n^3/3$'} value={fmtCount(Math.round(n ** 3 / 3))} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? '0.6rem' : '1.25rem', maxWidth: 560, margin: '0 auto' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem', textAlign: 'center' }}>
            <RichText text={english ? 'Pattern of $\\mat{A}$' : 'Patrón de $\\mat{A}$'} />
          </div>
          {grid('A')}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem', textAlign: 'center' }}>
            <RichText text={k === 0 ? (english ? 'Pattern of $\\mat{L}$ (not yet computed)' : 'Patrón de $\\mat{L}$ (aún sin calcular)') : (english ? `Pattern of $\\mat{L}$ after ${k} step${k === 1 ? '' : 's'}` : `Patrón de $\\mat{L}$ tras ${k} paso${k === 1 ? '' : 's'}`)} />
          </div>
          {grid('L')}
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: english ? 'nonzero in $\\mat{A}$' : 'no nulo de $\\mat{A}$', color: 'var(--viz-1)', kind: 'area' },
            { label: english ? 'fill-in created through this step' : 'relleno creado hasta este paso', color: 'var(--viz-8)', kind: 'area' },
            { label: english ? 'column just eliminated' : 'columna que se acaba de eliminar', color: 'var(--accent)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
