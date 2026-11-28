import { useEffect, useState } from 'react';
import { LineChart, Readout, Segmented, Select, Slider, Widget, num, pct, type Series } from '@/widgets/kit';
import experiment from './fashion-dropout-short.json';

type Metric = 'loss' | 'accuracy';
type Split = 'train' | 'validation';
type Point = { step: number; train: {loss: number; accuracy: number}; validation: {loss: number; accuracy: number} };
type Run = { seed: number; config: { name: string }; status: string; history: Point[] };
const runs = experiment.records as Run[];
const OPTIONS = [{value:'0', label:'0'}, {value:'0.2', label:'0,2'}, {value:'0.5', label:'0,5'}, {value:'0.8', label:'0,8'}];
const SEEDS = experiment.seeds;
const mean = (values: number[]) => values.reduce((a,b) => a+b, 0) / values.length;
const config = (p: string) => Number(p) === 0 ? 'base' : 'dropout-' + p;
const run = (seed: number, p: string) => {
  const found = runs.find(r => r.seed === seed && r.config.name === config(p));
  if (!found || found.status !== 'complete') throw new Error('Falta una ejecución completa de este experimento.');
  return found;
};
const finalMeanLoss = (p: string) => mean(SEEDS.map(s => run(s,p).history.at(-1)!.validation.loss));
const selection = OPTIONS.map(o => ({p:o.value, loss:finalMeanLoss(o.value)}))
  .sort((a,b) => a.loss-b.loss || Number(a.p)-Number(b.p))[0];

/** Curvas medidas con dropout desactivado en ambos conjuntos de evaluación. */
export default function DropoutCurves({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState('0');
  const [seed, setSeed] = useState('media');
  const [metric, setMetric] = useState<Metric>('loss');
  const [index, setIndex] = useState(6);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const selectedRuns = (seed === 'media' ? SEEDS : [Number(seed)]).map(s => run(s,p));
  const n = selectedRuns[0].history.length;
  const points = (split: Split): [number,number][] => Array.from({length:n}, (_,i) => [
    selectedRuns[0].history[i].step, mean(selectedRuns.map(r => r.history[i][split][metric])),
  ]);
  const train = points('train'), valid = points('validation');
  const currentTrain = train[index][1], currentValid = valid[index][1], step = train[index][0];
  const series: Series[] = [
    {name:en ? 'Training' : 'Entrenamiento', points:train, color:'var(--viz-1)'},
    {name:en ? 'Validation' : 'Validación', points:valid, color:'var(--viz-2)'},
  ];
  const maxY = metric === 'accuracy' ? 1 : Math.max(...train.map(v=>v[1]),...valid.map(v=>v[1]))*1.05;
  const fmt = (v: number) => metric === 'accuracy' ? pct(v,1) : num(v,3);

  return <Widget layout="bottom"
    hint={en ? 'Change rate, seed, and metric; move the marker to compare the same evaluations.' : 'Cambia la tasa, semilla y métrica; mueve el marcador para comparar las mismas evaluaciones.'}
    onReset={() => {setP('0'); setSeed('media'); setMetric('loss'); setIndex(6);}}
    controls={<>
      <Segmented label={en ? 'Dropout rate p' : 'Tasa de dropout p'} value={p} onChange={setP} options={OPTIONS.map(o => ({...o, label:en ? o.value : o.label}))} />
      <Select label={en ? 'Seed or mean' : 'Semilla o media'} value={seed} onChange={setSeed} options={[
        {value:'media',label:en ? 'Mean of 3 seeds' : 'Media de 3 semillas'}, ...SEEDS.map(s => ({value:String(s),label:(en ? 'Seed ' : 'Semilla ')+s})),
      ]} />
      <Segmented<Metric> label={en ? 'Metric' : 'Métrica'} value={metric} onChange={setMetric} options={[
        {value:'loss',label:en ? 'Loss' : 'Pérdida'}, {value:'accuracy',label:en ? 'Accuracy' : 'Precisión'},
      ]} />
      <Slider label={en ? 'Checkpoint' : 'Punto de control'} min={0} max={n-1} step={1} value={index} onChange={setIndex} format={i=>(en ? 'step ' : 'paso ')+train[i][0]} />
    </>}
    readouts={<>
      <Readout label={en ? 'Step' : 'Paso'} value={String(step)} />
      <Readout label={en ? 'Training' : 'Entrenamiento'} value={fmt(currentTrain)} color="var(--viz-1)" />
      <Readout label={en ? 'Validation' : 'Validación'} value={fmt(currentValid)} color="var(--viz-2)" />
      <Readout label={en ? 'Selection by mean final validation loss' : 'Selección por pérdida final media de validación'} value={'p = '+num(Number(selection.p),1)} emphasis />
      <Readout label={en ? 'Selected mean final loss' : 'Pérdida media final seleccionada'} value={num(selection.loss,3)} />
    </>}
  >
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 0.6rem'}}>{en ? 'A real MLP with BatchNorm was trained on Fashion-MNIST at the indicated rates. Both curves are computed with dropout off and BatchNorm evaluation statistics; they represent different splits, not different modes.' : 'Un MLP real con BatchNorm se entrenó en Fashion-MNIST con las tasas indicadas. Las dos curvas se calculan con dropout apagado y estadísticas de BatchNorm en evaluación; indican particiones distintas, no dos modos distintos.'}</p>
    {ready ? <LineChart series={series} x={{label:en ? 'Updates' : 'Actualizaciones',domain:[0,120]}} y={{label:metric === 'loss' ? (en ? 'Loss' : 'Pérdida') : (en ? 'Accuracy' : 'Precisión'),domain:[0,maxY],format:v=>metric === 'loss' ? num(v,1) : pct(v,0)}} height={260} marker={step} endDots={false} /> : <div role="status" style={{height:260}}>{en ? 'Preparing chart…' : 'Preparando la gráfica…'}</div>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'0.6rem 0 0'}}>{en ? 'The vertical line marks the selected step for readouts. Short test with 1024 training images, 512 validation images, width 64, batch 64 and 120 updates; three seeds, paired initial parameters and batches. The mean combines seed metrics at each point. The four rates are compared at the last step by mean validation loss; p = ' : 'La línea vertical marca el paso seleccionado para las lecturas. Ensayo corto con 1024 imágenes de entrenamiento, 512 de validación, anchura 64, lote 64 y 120 actualizaciones; tres semillas, parámetros iniciales y lotes emparejados. La media combina métricas de las semillas en cada punto. Las cuatro tasas se comparan al último paso por pérdida media de validación; se elige p = '}{num(Number(selection.p),1)} {en ? 'is selected in this test. The same validation set selected it: this is not a test estimate or universal optimum.' : 'en este ensayo. La misma validación sirvió para seleccionar: no es una estimación de test ni un óptimo universal.'}</p>
  </Widget>;
}
