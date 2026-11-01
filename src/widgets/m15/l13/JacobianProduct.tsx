import { useEffect, useState } from 'react';
import { Curve, Plot, Readout, Select, Slider, Widget, useNarrow, type Vec2 } from '@/widgets/kit';
import experiment from './jacobian-prototype.json';

type Run = {
  activation: string; scale: number; depth: number; gradient_norms: number[];
  singular_values_resolved: (number | null)[]; svd_relative_threshold: number;
  structural_rank_upper_bound: number | null;
};
const runs = experiment.runs as Run[];
const depths = [1, 5, 10, 20, 50, 75, 100];
const scientific = (x: number) => x === 0 ? '0' : x.toExponential(2).replace('e+', 'e');

export default function JacobianProduct() {
  const [activation, setActivation] = useState('sigmoide');
  const [scale, setScale] = useState('1');
  const [depthIndex, setDepthIndex] = useState(3);
  const [ready, setReady] = useState(false);
  const narrow = useNarrow();
  useEffect(() => { setReady(true); }, []);
  const depth = depths[depthIndex];
  const run = runs.find(r => r.activation === activation && r.scale === Number(scale) && r.depth === depth)!;
  const points: Vec2[] = run.gradient_norms.flatMap((v, i) => v > 0 ? [[i, Math.log10(v)] as Vec2] : []);
  const ordinates = points.map(p => p[1]);
  const low = Math.floor(Math.min(-1, ...ordinates));
  const high = Math.ceil(Math.max(1, ...ordinates));
  const resolved = run.singular_values_resolved.filter((v): v is number => v !== null);
  const logs = resolved.map(Math.log10);
  const smin = logs.length ? Math.floor(Math.min(...logs)) : 0;
  const smax = logs.length ? Math.max(smin + 1, Math.ceil(Math.max(...logs))) : 1;
  const counts = Array.from({ length: 5 }, () => 0);
  for (const value of logs) counts[Math.min(4, Math.floor(5*(value-smin)/(smax-smin)))]++;
  const maxCount = Math.max(1, ...counts);
  const unresolved = 8-resolved.length;
  const guaranteedZeros = run.structural_rank_upper_bound === null ? 0 : 8-run.structural_rank_upper_bound;

  return <Widget layout="bottom"
    hint="Cambia profundidad, escala y activación. Compara el gradiente al principio con el espectro del producto."
    onReset={() => { setActivation('sigmoide'); setScale('1'); setDepthIndex(3); }}
    controls={<>
      <Select label="Activación" value={activation} onChange={setActivation} options={[
        { value: 'sigmoide', label: 'Sigmoide' }, { value: 'tanh', label: 'Tanh' }, { value: 'relu', label: 'ReLU' },
      ]} />
      <Select label="Escala de cada matriz" value={scale} onChange={setScale} options={[
        { value: '0.5', label: '0,5' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '4', label: '4' },
      ]} />
      <Slider label="Profundidad" value={depthIndex} min={0} max={depths.length-1} step={1} onChange={setDepthIndex} format={i => `${depths[i]} capas`} />
    </>}
    readouts={<>
      <Readout label="Norma en la entrada" value={scientific(run.gradient_norms[0])} />
      <Readout label="Norma en la salida" value="1" />
      <Readout label="Singulares resueltos" value={`${resolved.length} de 8`} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink)' }}>
      <p style={{ fontSize: '0.85rem', lineHeight: 1.5, margin: '0 0 0.6rem', color: 'var(--ink-2)' }}>
        Red de anchura 8 con sesgos nulos: cada peso es la escala elegida por una matriz ortogonal aleatoria. Se propaga hacia atrás el mismo vector terminal unitario. Esta es una realización fija, no una ley para todas las redes.
      </p>
      <div style={{ fontSize: 'var(--text-sm)', fontWeight: 650 }}>Flujo de gradiente por capa: log₁₀ de la norma</div>
      {ready ? <Plot x={[0, depth]} y={[low, high]} equal={false} height={narrow ? 195 : 230} grid="major" margin={{ left: 48, right: 12, top: 10, bottom: 27 }} ariaLabel="Logaritmo decimal de la norma del gradiente frente al índice de capa">
        <Curve points={points} color="var(--viz-1)" width={2.5} />
      </Plot> : <div role="status" style={{ height: '195px' }}>Preparando gráfica…</div>}
      <div style={{ textAlign: 'center', fontSize: 'var(--text-xs)', marginBottom: '0.8rem' }}>Índice de capa: 0 es la entrada y {depth} la salida. Un cero exacto no tiene logaritmo y se omite.</div>
      <div style={{ fontSize: 'var(--text-sm)', fontWeight: 650 }}>Histograma del espectro resuelto</div>
      {resolved.length ? <>
        <div role="img" aria-label={`Histograma de valores singulares resueltos, agrupados en cinco intervalos de logaritmo decimal: ${counts.join(', ')}`} style={{ height: 120, display: 'flex', alignItems: 'end', gap: '5px', borderBottom: '1px solid var(--line)', margin: '0.5rem 0 0' }}>
          {counts.map((count, i) => <div key={i} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'end', alignItems: 'center' }}>
            <span style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>{count}</span>
            <div style={{ width: '100%', height: `${count/maxCount*80}px`, background: 'var(--viz-2)' }} />
          </div>)}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', margin: '0.25rem 0 0.6rem' }}><span>log₁₀ σ = {smin}</span><span>log₁₀ σ = {smax}</span></div>
      </> : <p>No hay valores singulares resueltos para mostrar en el histograma.</p>}
      <p style={{ fontSize: '0.8rem', lineHeight: 1.5, margin: '0.4rem 0' }}>
        {unresolved} de 8 valores quedan sin resolver por precisión numérica. Se omiten los que no superan 8·ε·σmáx en float64; no se concluye que sean cero. {activation === 'relu' ? `Por la capa con menos unidades activas, el rango del producto es como máximo ${run.structural_rank_upper_bound}: hay al menos ${guaranteedZeros} valores singulares exactamente nulos en el modelo matemático.` : 'Para estas matrices ortogonales y activaciones suaves, esta prueba numérica no establece ceros exactos.'}
      </p>
      <p style={{ fontSize: '0.8rem', lineHeight: 1.5, margin: '0.4rem 0 0' }}>
        Los 84 casos se calculan con NumPy, semilla 13 y QR; puedes reproducirlos en la celda «Producto y espectro de jacobianos». La derivada también se contrasta con diferencias finitas; el error puede variar según el entorno. El recuento es un diagnóstico de precisión, no un cálculo exacto del rango restante.
      </p>
    </div>
  </Widget>;
}
