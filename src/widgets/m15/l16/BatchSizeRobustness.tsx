import { useEffect, useState } from 'react';
import { LineChart, Readout, Select, Slider, Widget, num, pct, useNarrow, type Series } from '@/widgets/kit';
import experiment from './fashion-norm-sweep-short.json';

type Kind = 'batch' | 'layer' | 'group';
type Metric = { loss: number; accuracy: number };
type Run = { seed: number; batch: number; normalization: Kind; status: string; steps_completed: number; final: Metric | null };
const records = experiment.records as Run[];
const batches = [2, 4, 8, 16, 32, 64, 128, 256];
const kinds: Kind[] = ['batch', 'layer', 'group'];
const names: Record<Kind, string> = { batch:'BatchNorm', layer:'LayerNorm', group:'GroupNorm (8 grupos)' };
const colors: Record<Kind, string> = { batch:'var(--viz-1)', layer:'var(--viz-2)', group:'var(--viz-3)' };

/** Compara mediciones reales de tres normalizaciones al cambiar el tamaño de lote. */
export default function BatchSizeRobustness({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const label = (kind: Kind) => en && kind === 'group' ? 'GroupNorm (8 groups)' : names[kind];
  const [index, setIndex] = useState(0);
  const [seed, setSeed] = useState('13');
  const [ready, setReady] = useState(false);
  const narrow = useNarrow();
  useEffect(() => setReady(true), []);
  const batch = batches[index];
  const run = (kind: Kind, b: number) => records.find(r => r.seed === Number(seed) && r.batch === b && r.normalization === kind)!;
  const series: Series[] = kinds.map(kind => ({
    name:label(kind), color:colors[kind],
    points:batches.map(b => [Math.log2(b), run(kind,b).final?.accuracy ?? NaN]),
  }));
  return <Widget layout="bottom"
    hint={en ? 'Change batch size and seed. Compare measured accuracies and observe where curves cross.' : 'Cambia el tamaño de lote y la semilla. Compara las precisiones medidas y observa dónde se cruzan las curvas.'}
    onReset={() => { setIndex(0); setSeed('13'); }}
    controls={<>
      <Slider label={en ? 'Batch size' : 'Tamaño de lote'} min={0} max={7} step={1} value={index} onChange={setIndex} format={i => String(batches[i])} />
      <Select label={en ? 'Seed' : 'Semilla'} value={seed} onChange={setSeed} options={[{value:'13',label:'13'}, {value:'29',label:'29'}]} />
    </>}
    readouts={<>
      {kinds.map(kind => <Readout key={kind} label={label(kind)} value={run(kind,batch).final ? pct(run(kind,batch).final!.accuracy, 1) : (en ? 'Non-finite' : 'No finito')} color={colors[kind]} />)}
      <Readout label={en ? 'Examples processed' : 'Ejemplos procesados'} value={String(batch*experiment.steps)} />
    </>}
  >
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-sm)' }}>{en ? 'These curves show final validation accuracy in real short Fashion-MNIST runs. The vertical line marks selected batch size. All use the same architecture and rate, but not all normalizations use the same statistics in training and inference.' : 'Estas curvas muestran precisión final de validación en ejecuciones cortas reales de Fashion-MNIST. La línea vertical indica el tamaño de lote seleccionado. Todas emplean la misma arquitectura y tasa, pero no todas las normalizaciones usan las mismas estadísticas en entrenamiento e inferencia.'}</p>
    {ready ? <LineChart series={series} x={{ label:en ? 'Batch size (log₂ scale)' : 'Tamaño de lote (escala log₂)', domain:[1,8], ticks:narrow ? 4 : 8, format:v => String(2 ** v) }} y={{ label:en ? 'Accuracy' : 'Precisión', domain:[0,1], format:v => pct(v,0) }} marker={Math.log2(batch)} endDots={false} height={280} /> : <div role="status" style={{height:280}}>{en ? 'Preparing chart…' : 'Preparando la gráfica…'}</div>}
    <div style={{ overflowX:'auto', marginTop:'.6rem' }}>
      <table>
        <caption>{en ? 'Validation accuracy by batch size for the selected seed' : 'Precisión de validación por tamaño de lote para la semilla elegida'}</caption>
        <thead><tr><th scope="col">{en ? 'Batch' : 'Lote'}</th>{kinds.map(kind => <th scope="col" key={kind}>{label(kind)}</th>)}</tr></thead>
        <tbody>{batches.map(b => <tr key={b}><th scope="row">{b}</th>{kinds.map(kind => {
          const result = run(kind,b);
          return <td key={kind}>{result.final ? pct(result.final.accuracy, 1) : (en ? 'Non-finite' : 'No finito')}</td>;
        })}</tr>)}</tbody>
      </table>
    </div>
    <div style={{ display:'flex', flexWrap:'wrap', gap:'0.45rem 1.2rem', fontSize:'var(--text-sm)', color:'var(--ink-2)', marginTop:'.4rem' }}>
      {kinds.map(kind => {
        const selected = run(kind,batch);
        return <span key={kind}>{label(kind)}: {selected.final ? `${en ? 'loss' : 'pérdida'} ${num(selected.final.loss, 4)}` : `${en ? 'stopped' : 'detenida'} (${selected.status})`}</span>;
      })}
    </div>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>{en ? 'Per seed there is a 784→64→64→64→10 MLP, He initialization, and SGD with η=0.03. The same initialization and index sequence are used for all three normalizations. Data comprise 4096 training images and 512 disjoint validation images; measurement uses eval mode and official test data are not consulted. GroupNorm divides 64 features into eight groups.' : 'Por semilla hay un MLP 784→64→64→64→10, inicialización He y SGD con η=0,03. Se usa la misma inicialización y la misma secuencia de índices para las tres normalizaciones. Los datos constan de 4096 imágenes de entrenamiento y 512 de validación disjuntas; se mide en modo eval y el test oficial no se consulta. GroupNorm divide las 64 características en ocho grupos.'}</p>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>{en ? 'The budget is 80 updates per condition. Larger batches process more examples and batches are sampled with replacement; curves therefore do not isolate batch-size effects at equal example counts. They do not prove one normalization always wins. The lab reproduces the sweep and saves its results.' : 'El presupuesto es de 80 actualizaciones por condición. Un lote mayor procesa más ejemplos y los lotes se muestrean con reemplazo; por tanto, las curvas no aíslan el efecto del tamaño de lote a igual número de ejemplos. No prueban que una normalización gane siempre. El laboratorio reproduce el barrido y guarda sus resultados.'}</p>
  </Widget>;
}
