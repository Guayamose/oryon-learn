import { useEffect, useState } from 'react';
import { Legend, Readout, ScatterPlot, Select, Widget, num, useNarrow, type ScatterPoint } from '@/widgets/kit';
import { batchStats, type Pair } from './batchMath';

const pair = (p: Pair) => `(${num(p[0], 3)}; ${num(p[1], 3)})`;

/** Normaliza un lote 2D determinista y compara el mismo ejemplo con y sin atípico. */
export default function BatchStats({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [size, setSize] = useState('4');
  const [epsilon, setEpsilon] = useState('0.01');
  const [outlier, setOutlier] = useState('no');
  const [ready, setReady] = useState(false);
  const narrow = useNarrow();
  useEffect(() => { setReady(true); }, []);
  const includeOutlier = outlier === 'sí';
  const current = batchStats(Number(size), includeOutlier, Number(epsilon));
  const ordinary = batchStats(Number(size), false, Number(epsilon));
  const withOutlier = batchStats(Number(size), true, Number(epsilon));
  const plotted = (ps: Pair[]): ScatterPoint[] => ps.map((p, i) => ({
    x: p[0], y: p[1], group: i === 0 ? 1 : includeOutlier && i === ps.length-1 ? 2 : 0,
    label: i === 0 ? (en ? 'Anchor' : 'Ancla') : includeOutlier && i === ps.length-1 ? (en ? 'Outlier' : 'Atípico') : `${en ? 'Example' : 'Ejemplo'} ${i+1}`,
  }));
  return <Widget layout="bottom"
    hint={en ? 'Add the outlier and observe how the same anchor output changes. Try different batch sizes and ε values.' : 'Añade el ejemplo atípico y observa cómo cambia la salida del mismo punto ancla. Prueba distintos tamaños de lote y valores de ε.'}
    onReset={() => { setSize('4'); setEpsilon('0.01'); setOutlier('no'); }}
    controls={<>
      <Select label={en ? 'Ordinary examples' : 'Ejemplos ordinarios'} value={size} onChange={setSize} options={['2','4','8','16'].map(v => ({ value:v, label:v }))} />
      <Select label={en ? 'Outlier' : 'Ejemplo atípico'} value={outlier} onChange={setOutlier} options={[{ value:'no', label:en ? 'Not added' : 'Sin añadir' }, { value:'sí', label:en ? 'Added' : 'Añadido' }]} />
      <Select label={en ? 'Stability ε' : 'Estabilidad ε'} value={epsilon} onChange={setEpsilon} options={[{ value:'0.00001', label:en ? '0.00001' : '0,00001' }, { value:'0.01', label:en ? '0.01' : '0,01' }, { value:'0.1', label:en ? '0.1' : '0,1' }]} />
    </>}
    readouts={<>
      <Readout label={en ? 'Effective size' : 'Tamaño efectivo'} value={String(current.points.length)} />
      <Readout label={en ? 'Mean per channel' : 'Media por canal'} value={pair(current.mean)} />
      <Readout label={en ? 'Variance per channel' : 'Varianza por canal'} value={pair(current.variance)} />
      <Readout label={en ? 'Normalized anchor' : 'Ancla normalizada'} value={pair(current.normalized[0])} />
    </>}
  >
    <div style={{ padding:'.4rem .55rem', color:'var(--ink)' }}>
      <p style={{ color:'var(--ink-2)', fontSize:'var(--text-sm)', lineHeight:1.5, margin:'0 0 .6rem' }}>
        {en ? 'Each point has two channels. The anchor is always (0.3; −0.4); enabling the outlier (6; −5) adds an example and increases effective batch size by one. Values are an explicit model without training.' : 'Cada punto tiene dos canales. El ancla es siempre (0,3; −0,4); al activar el atípico (6; −5) se añade un ejemplo y el lote efectivo aumenta en uno. Los valores son un modelo explícito, sin entrenamiento.'}
      </p>
      <Legend items={[
        { label:en ? 'Ordinary examples' : 'Ejemplos ordinarios', color:'var(--viz-1)', kind:'dot' },
        { label:en ? 'Anchor' : 'Ancla', color:'var(--viz-2)', kind:'dot' },
        { label:en ? 'Added outlier' : 'Atípico añadido', color:'var(--viz-3)', kind:'dot' },
      ]} />
      {ready ? <div style={{ display:'grid', gridTemplateColumns:narrow ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap:'.75rem', marginTop:'.6rem' }}>
        <div style={{ minWidth:0 }}><strong style={{ fontSize:'var(--text-sm)' }}>{en ? 'Before: batch activations' : 'Antes: activaciones del lote'}</strong>
          <ScatterPlot points={plotted(current.points)} x={{label:en ? 'Channel 1' : 'Canal 1', domain:[-2,7]}} y={{label:en ? 'Channel 2' : 'Canal 2', domain:[-6,2]}} height={narrow ? 220 : 260} r={5} />
        </div>
        <div style={{ minWidth:0 }}><strong style={{ fontSize:'var(--text-sm)' }}>{en ? 'After: normalized per channel' : 'Después: normalizadas por canal'}</strong>
          <ScatterPlot points={plotted(current.normalized)} x={{label:en ? 'Channel 1' : 'Canal 1', domain:[-5,5]}} y={{label:en ? 'Channel 2' : 'Canal 2', domain:[-5,5]}} height={narrow ? 220 : 260} r={5} />
        </div>
      </div> : <div role="status" style={{ height:'220px' }}>{en ? 'Preparing charts…' : 'Preparando los gráficos…'}</div>}
      <p style={{ color:'var(--ink)', fontSize:'var(--text-sm)', lineHeight:1.5, margin:'.6rem 0' }}>
        {en ? 'The same anchor becomes ' : 'La misma ancla se transforma en '}<strong>{pair(ordinary.normalized[0])}</strong> {en ? 'without the outlier and' : 'sin el atípico y en'} <strong>{pair(withOutlier.normalized[0])}</strong> {en ? 'when it is added. Both results use the same ε and ordinary points.' : 'al añadirlo. Ambos resultados usan el mismo ε y los mismos puntos ordinarios.'}
      </p>
      <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)', lineHeight:1.5, margin:'.5rem 0 0' }}>
        {en ? 'For each channel we compute μ = Σx/N, variance = Σ(x−μ)²/N, and output (x−μ)/√(variance+ε), with γ=1 and β=0. Because of ε, output variance is variance/(variance+ε), not exactly 1. Axes are fixed to ease comparison; points are defined in the lesson lab.' : 'Para cada canal calculamos μ = Σx/N, varianza = Σ(x−μ)²/N y salida (x−μ)/√(varianza+ε), con γ=1 y β=0. Por ε, la varianza de la salida es varianza/(varianza+ε), no exactamente 1. Los ejes son fijos para facilitar la comparación; los puntos se definen en el laboratorio de la lección.'}
      </p>
    </div>
  </Widget>;
}
