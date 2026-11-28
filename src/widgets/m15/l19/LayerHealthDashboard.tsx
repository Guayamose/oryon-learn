import { useState } from 'react';
import { Readout, Select, Widget, num } from '@/widgets/kit';
import { LayerPanel, names, englishNames, records } from './LayerPanel';

/** Panel de cinco capas alimentado por el ensayo corto real. */
export default function LayerHealthDashboard({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [caseId,setCaseId]=useState('control');
  const [step,setStep]=useState('1');
  const run=records.find(r=>r.id===caseId)!;
  const snapshot=run.history.find(r=>r.step===Number(step))!;
  return <Widget layout="bottom" hint={en ? 'Change condition and step; compare activations, gradients, and actual changes for each matrix.' : 'Cambia la condición y el paso; compara activaciones, gradientes y cambios reales de cada matriz.'} onReset={()=>{setCaseId('control');setStep('1');}}
    controls={<><Select label={en ? 'Measured condition' : 'Condición medida'} value={caseId} onChange={setCaseId} options={records.map(r=>({value:r.id,label:en ? englishNames[r.id] : names[r.id]}))}/><Select label={en ? 'Measured step' : 'Paso medido'} value={step} onChange={setStep} options={run.history.map(s=>({value:String(s.step),label:String(s.step)}))}/></>}
    readouts={<><Readout label={en ? 'Step' : 'Paso'} value={step}/><Readout label={en ? 'Batch loss' : 'Pérdida en lote'} value={snapshot.training_loss===null?(en ? 'Non-finite' : 'No finita'):num(snapshot.training_loss,4)} emphasis/><Readout label={en ? 'Run status' : 'Estado de la ejecución'} value={run.status==='complete'?(en ? 'Complete' : 'Completa'):(en ? 'Non-finite values observed' : 'Se observaron valores no finitos')}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? 'Real measurements from a five-hidden-layer MLP on Fashion-MNIST. Each row describes that layer’s activations and matrix at the same step; conditions are measured combinations, not invented independent controls.' : 'Mediciones reales de un MLP con cinco capas ocultas en Fashion-MNIST. Cada fila describe las activaciones y la matriz de esa capa en el mismo paso; las condiciones son combinaciones medidas, no controles independientes inventados.'}</p>
    <LayerPanel en={en} snapshot={snapshot}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'One seed, 1024 training images, batch 64, and up to 60 SGD updates. Each histogram is scaled separately to its maximum: bars show shape, not heights comparable across layers. The outside-range fraction is indicated; histograms of non-finite activations are omitted.' : 'Una semilla, 1024 imágenes de entrenamiento, lote 64 y hasta 60 actualizaciones SGD. Las barras de cada histograma se escalan por separado a su máximo: muestran forma, no alturas comparables entre capas. Se indica la fracción fuera del rango; se omiten histogramas de activaciones no finitas.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'A unit inactive in this batch can activate in another. Sigmoid saturation is the fraction of values below 0.01 or above 0.99. An absent gradient is not a zero norm. The ratio compares actual post-step change with prior weight norm and excludes biases.' : 'Una unidad inactiva en este lote puede activarse en otro. La saturación de sigmoide es la fracción de valores por debajo de 0,01 o por encima de 0,99. Gradiente ausente no es una norma cero. La razón compara el cambio real tras el paso con la norma previa del peso y no incluye sesgos.'}</p>
  </Widget>;
}
