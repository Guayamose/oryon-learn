import { useEffect, useState } from 'react';
import { LineChart, Player, Readout, Select, Widget, num, pct, useStepper, type Series } from '@/widgets/kit';
import experiment from './train-eval-short.json';

type Measurement = { loss: number; accuracy: number };
type Point = { step: number; train: Measurement; eval: Measurement };
type Run = { seed: number; batch: number; momentum: number; status: string; last_attempted_step: number; points: Point[] };
const records = experiment.records as Run[];

/** Compara modos train y eval con registros reales y estados móviles preservados. */
export default function TrainEvalGap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [batch, setBatch] = useState('4');
  const [momentum, setMomentum] = useState('0.1');
  const [seed, setSeed] = useState('17');
  const [ready, setReady] = useState(false);
  const stepper = useStepper(8, { interval: 500, startAtEnd: true });
  useEffect(() => { setReady(true); }, []);
  const run = records.find(r => r.batch === Number(batch) && r.momentum === Number(momentum) && r.seed === Number(seed))!;
  const point = run.points[stepper.step];
  const difference = 100 * (point.train.accuracy - point.eval.accuracy);
  const curves: Series[] = [
    { name: en ? 'Train mode' : 'Modo train', color: 'var(--viz-1)', points: run.points.map(p => [p.step, p.train.accuracy]) },
    { name: en ? 'Eval mode' : 'Modo eval', color: 'var(--viz-2)', points: run.points.map(p => [p.step, p.eval.accuracy]) },
  ];
  return <Widget layout="bottom"
    hint={en ? 'Change batch size and BatchNorm momentum; step through and compare the same examples in both modes.' : 'Cambia lote y momentum de BatchNorm; recorre los pasos y compara los mismos ejemplos en ambos modos.'}
    onReset={() => { setBatch('4'); setMomentum('0.1'); setSeed('17'); stepper.setPlaying(false); stepper.setStep(7); }}
    controls={<>
      <Select label={en ? 'Batch size' : 'Tamaño de lote'} value={batch} onChange={setBatch} options={[
        { value:'4', label:en ? '4 examples' : '4 ejemplos' }, { value:'16', label:en ? '16 examples' : '16 ejemplos' }, { value:'64', label:en ? '64 examples' : '64 ejemplos' },
      ]} />
      <Select label="Momentum de BatchNorm" value={momentum} onChange={setMomentum} options={[
        { value:'0.01', label:en ? '0.01' : '0,01' }, { value:'0.1', label:en ? '0.1' : '0,1' }, { value:'0.5', label:en ? '0.5' : '0,5' },
      ]} />
      <Select label={en ? 'Training seed' : 'Semilla del entrenamiento'} value={seed} onChange={setSeed} options={[
        { value:'17', label:'17' }, { value:'31', label:'31' },
      ]} />
    </>}
    readouts={<>
      <Readout label={en ? 'Step' : 'Paso'} value={String(point.step)} />
      <Readout label={en ? 'Accuracy with BN in train' : 'Precisión con BN en train'} value={pct(point.train.accuracy, 1)} color="var(--viz-1)" />
      <Readout label={en ? 'Accuracy with BN in eval' : 'Precisión con BN en eval'} value={pct(point.eval.accuracy, 1)} color="var(--viz-2)" />
      <Readout label={en ? 'Train − eval difference' : 'Diferencia train − eval'} value={`${num(difference, 2)} pp`} emphasis />
      <Readout label={en ? 'Train / eval loss' : 'Pérdida train / eval'} value={`${num(point.train.loss, 3)} / ${num(point.eval.loss, 3)}`} />
    </>}
  >
    <div style={{ color:'var(--ink-2)', fontSize:'var(--text-sm)' }}>
      {en ? 'Each curve comes from a real short run of an MLP with BatchNorm on Fashion-MNIST. Momentum controls the weight of the current batch when updating running statistics; it is not optimizer momentum.' : 'Cada curva procede de una ejecución corta real de un MLP con BatchNorm en Fashion-MNIST. El momentum controla cuánto pesa el lote actual al actualizar las estadísticas móviles; no es el momentum del optimizador.'}
    </div>
    <div style={{ marginTop:'0.7rem' }}><Player stepper={stepper} label={i => `${en ? 'step' : 'paso'} ${run.points[i].step} / 120`} /></div>
    {ready ? <LineChart series={curves} x={{ label:en ? 'Updates' : 'Actualizaciones', domain:[0, 120] }} y={{ label:en ? 'Accuracy' : 'Precisión', domain:[0, 1], format:v => pct(v, 0) }} marker={point.step} height={260} /> : <div role="status" style={{ height: 260 }}>{en ? 'Preparing chart…' : 'Preparando la gráfica…'}</div>}
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>
      {en ? 'Both modes measure the same 256 validation images grouped into blocks of the selected size. Train uses each block’s statistics; eval uses accumulated running statistics. Those statistics and the counter are saved and restored after diagnosis, so validating in train does not alter later training. “Train” and “eval” refer to BatchNorm mode, not different splits.' : 'En ambos modos se miden las mismas 256 imágenes de validación, agrupadas en bloques del tamaño elegido. Train usa estadísticas de cada bloque; eval usa las estadísticas móviles acumuladas. Se guardan y restauran esas estadísticas y el contador después del diagnóstico, de modo que validar en train no altera el entrenamiento posterior. «Train» y «eval» indican el modo de BatchNorm, no dos particiones diferentes.'}
    </p>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>
      {en ? 'Eighteen configurations were trained: three sizes, three momentum values, and two seeds, with 4096 training images, three hidden layers of 64 neurons, SGD with η = 0.05, and 120 updates. For each seed batches match across momenta; larger batches use more examples in the same steps. Steps 0, 1, and every 20 are recorded. At step 0, eval still uses zero means and unit variances, PyTorch’s initial statistics.' : 'Se entrenaron 18 configuraciones: tres tamaños, tres valores de momentum y dos semillas, con 4096 imágenes de entrenamiento, tres capas ocultas de 64 neuronas, SGD con η = 0,05 y 120 actualizaciones. En cada semilla los lotes para distintos momentum coinciden; los lotes grandes usan más ejemplos en el mismo número de pasos. Se registran los pasos 0, 1 y cada 20. En el paso 0, eval todavía usa medias cero y varianzas uno, las estadísticas iniciales de PyTorch.'}
    </p>
    <p style={{ color:'var(--ink-2)', fontSize:'var(--text-xs)' }}>
      {en ? 'For fixed batch and seed, changing momentum changes statistics used in eval but not batch statistics used in train: train curves coincide in these runs. The difference can have either sign, and this short experiment does not identify a universally best momentum. The lab reproduces the sweep without consulting official test data.' : 'Para un lote y semilla fijos, cambiar el momentum modifica las estadísticas usadas en eval, pero no las estadísticas de lote usadas en train: en estas ejecuciones las curvas train coinciden. La diferencia puede tener cualquiera de los dos signos y este experimento corto no identifica el mejor momentum universal. El laboratorio reproduce el barrido sin consultar el test oficial.'}
    </p>
  </Widget>;
}
