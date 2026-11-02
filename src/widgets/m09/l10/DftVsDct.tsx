import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Select, Slider, Readout, Callout, RichText, Legend, LineChart, useNarrow, num } from '@/widgets/kit';
import { dft, dct2, idct2, sci } from './lib';

/*
  Interactivo 5 de m09-l10: compresión espectral, DFT frente a DCT.
  Pregunta: si guardo solo K números de frecuencia baja, ¿por qué la DCT reconstruye mucho mejor que la DFT?
  La señal tiene N = 64 muestras en t_j = (j + 1/2)/64. Arriba, lo que «ve» cada transformada: la DFT supone la
  extensión periódica (con un salto en el borde si x_0 ≠ x_63) y la DCT-II la extensión par (sin salto). En medio,
  la reconstrucción con K números reales: X_0 y los pares (X_k, X_{N−k}) con k ≤ (K−1)/2 para la DFT, los K primeros
  coeficientes para la DCT. Abajo, el error relativo ‖x − x_K‖₂/‖x‖₂ frente a K para las dos. Todo se calcula en
  vivo con dft/dct2/idct2 de lib.ts (la celda de la DCT de la lección hace lo mismo con scipy.fft).
*/

const N = 64;
type Key = 'ramp' | 'bump' | 'step';
const SIGNALS: Record<Key, { label: string; f: (t: number) => number }> = {
  ramp: { label: 'Rampa suave', f: (t) => t + 0.15 * Math.sin(3 * t) },
  bump: { label: 'Campana descentrada', f: (t) => Math.exp(-(((t - 0.3) / 0.22) ** 2)) + 0.6 * t },
  step: { label: 'Escalón', f: (t) => (t < 0.55 ? 0.2 : 1) },
};
const ts = Array.from({ length: N }, (_, j) => (j + 0.5) / N);

function dftKeep(X: [number[], number[]], K: number): number[] {
  const m = (K - 1) / 2;
  const re = X[0].map((v, k) => (k === 0 || k <= m || N - k <= m ? v : 0));
  const im = X[1].map((v, k) => (k === 0 || k <= m || N - k <= m ? v : 0));
  const [r] = dft(re, im, 1);
  return r.map((v) => v / N);
}
function dctKeep(C: number[], K: number): number[] {
  return idct2(C.map((v, k) => (k < K ? v : 0)));
}
const relErr = (x: number[], y: number[]) => Math.sqrt(x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0) / x.reduce((s, v) => s + v * v, 0));
const maxErr = (x: number[], y: number[]) => Math.max(...x.map((v, i) => Math.abs(v - y[i])));

export default function DftVsDct() {
  const [key, setKey] = useState<Key>('ramp');
  const [K, setK] = useState(7);
  const narrow = useNarrow();

  const x = useMemo(() => ts.map(SIGNALS[key].f), [key]);
  const X = useMemo(() => dft(x), [x]);
  const C = useMemo(() => dct2(x), [x]);
  const xd = useMemo(() => dftKeep(X, K), [X, K]);
  const xc = useMemo(() => dctKeep(C, K), [C, K]);
  const curves = useMemo(() => {
    const a: [number, number][] = [];
    const b: [number, number][] = [];
    for (let k = 1; k <= 45; k += 2) {
      a.push([k, relErr(x, dftKeep(X, k))]);
      b.push([k, relErr(x, dctKeep(C, k))]);
    }
    return { a, b };
  }, [x, X, C]);

  const ed = relErr(x, xd);
  const ec = relErr(x, xc);
  const lo = Math.min(...x) - 0.25;
  const hi = Math.max(...x) + 0.25;

  // extensiones sobre [−1, 2)
  const ext = (kind: 'per' | 'even') => {
    const pts: [number, number][] = [];
    for (let rep = -1; rep <= 1; rep++) {
      for (let j = 0; j < N; j++) {
        const jj = kind === 'even' && rep !== 0 ? N - 1 - j : j;
        pts.push([rep + ts[j], x[jj]]);
      }
      if (kind === 'per') pts.push([NaN, NaN]);
    }
    return pts;
  };

  const panel = (kind: 'per' | 'even', title: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={title} />
      </div>
      <Plot x={[-1, 2]} y={[lo, hi]} equal={false} height={narrow ? 100 : 120} grid={false} axes={false} ticks={false} ariaLabel={title}>
        <Segment from={[0, lo]} to={[0, hi]} color="var(--viz-grid)" width={1} />
        <Segment from={[1, lo]} to={[1, hi]} color="var(--viz-grid)" width={1} />
        <Curve points={ext(kind)} color={kind === 'per' ? 'var(--viz-2)' : 'var(--viz-1)'} width={1.5} opacity={0.55} />
        <Curve points={ts.map((t, j) => [t, x[j]] as [number, number])} color="var(--ink)" width={2.5} />
        {kind === 'per' && <Segment from={[1, x[N - 1]]} to={[1, x[0]]} color="var(--viz-8)" width={2.5} />}
        {kind === 'per' && <Segment from={[0, x[N - 1]]} to={[0, x[0]]} color="var(--viz-8)" width={2.5} />}
      </Plot>
    </div>
  );

  return (
    <Widget
      onReset={() => {
        setKey('ramp');
        setK(7);
      }}
      hint="Mueve $K$: con los mismos números guardados, ¿cuál de las dos reconstrucciones se pega antes a la señal?"
      controls={
        <>
          <Select label="Señal" value={key} options={(Object.keys(SIGNALS) as Key[]).map((k) => ({ value: k, label: SIGNALS[k].label }))} onChange={setKey} />
          <Slider label="Números reales guardados $K$" value={K} min={1} max={45} step={2} onChange={setK} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label="Error relativo, DFT" value={sci(ed, 2)} color="var(--viz-2)" />
          <Readout label="Error relativo, DCT" value={sci(ec, 2)} color="var(--viz-1)" emphasis />
          <Readout label="Error máximo DFT / DCT" value={`${num(maxErr(x, xd), 3)} / ${num(maxErr(x, xc), 3)}`} />
          <Callout tone={key === 'step' ? 'warn' : 'info'}>
            <RichText
              text={
                key === 'step'
                  ? `Con un salto **dentro** de la señal ninguna de las dos se libra de Gibbs y las dos caen al mismo ritmo lento: la DCT solo se ahorra el salto artificial del borde, y su ventaja se queda en un factor ${num(ed / ec, 2)}.`
                  : `La DFT paga el salto del borde (rojo): sus coeficientes caen como $1/k$ y aparece Gibbs en los extremos. La DCT no ve ese salto: con $K = ${K}$ su error es ${num(ed / ec, 0)} veces menor.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem' }}>
        {panel('per', 'Lo que ve la DFT: extensión periódica')}
        {panel('even', 'Lo que ve la DCT: extensión par')}
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={`Reconstrucción con $K = ${K}$ números`} />
      </div>
      <Plot x={[0, 1]} y={[lo, hi]} equal={false} height={narrow ? 170 : 200} grid="major" xStep={0.25} ticks margin={{ left: 30, bottom: 22 }} ariaLabel="Señal y reconstrucciones truncadas">
        <Curve points={ts.map((t, j) => [t, x[j]] as [number, number])} color="var(--ink-2)" width={3} opacity={0.45} />
        <Curve points={ts.map((t, j) => [t, xd[j]] as [number, number])} color="var(--viz-2)" width={1.75} />
        <Curve points={ts.map((t, j) => [t, xc[j]] as [number, number])} color="var(--viz-1)" width={1.75} />
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0 0.25rem' }}>
        <RichText text="Error relativo $\norm{x - x_K}_2/\norm{x}_2$ frente a $K$" />
      </div>
      <LineChart
        height={narrow ? 170 : 190}
        marker={K}
        x={{ label: 'K', domain: [1, 45] }}
        y={{ log: true, label: 'error relativo' }}
        series={[
          { name: 'DFT', points: curves.a, color: 'var(--viz-2)' },
          { name: 'DCT', points: curves.b, color: 'var(--viz-1)' },
        ]}
      />
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: 'señal', color: 'var(--ink-2)', kind: 'line' },
            { label: 'DFT truncada', color: 'var(--viz-2)', kind: 'line' },
            { label: 'DCT truncada', color: 'var(--viz-1)', kind: 'line' },
            { label: 'salto de la extensión periódica', color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
