import { useState } from 'react';
import { Readout, Select, Widget, num } from '@/widgets/kit';
import { LayerPanel, names, records } from './LayerPanel';

/** Panel de cinco capas alimentado por el ensayo corto real. */
export default function LayerHealthDashboard(){
  const [caseId,setCaseId]=useState('control');
  const [step,setStep]=useState('1');
  const run=records.find(r=>r.id===caseId)!;
  const snapshot=run.history.find(r=>r.step===Number(step))!;
  return <Widget layout="bottom" hint="Cambia la condición y el paso; compara activaciones, gradientes y cambios reales de cada matriz." onReset={()=>{setCaseId('control');setStep('1');}}
    controls={<><Select label="Condición medida" value={caseId} onChange={setCaseId} options={records.map(r=>({value:r.id,label:names[r.id]}))}/><Select label="Paso medido" value={step} onChange={setStep} options={run.history.map(s=>({value:String(s.step),label:String(s.step)}))}/></>}
    readouts={<><Readout label="Paso" value={step}/><Readout label="Pérdida en lote" value={snapshot.training_loss===null?'No finita':num(snapshot.training_loss,4)} emphasis/><Readout label="Estado de la ejecución" value={run.status==='complete'?'Completa':'Se observaron valores no finitos'}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Mediciones reales de un MLP con cinco capas ocultas en Fashion-MNIST. Cada fila describe las activaciones y la matriz de esa capa en el mismo paso; las condiciones son combinaciones medidas, no controles independientes inventados.</p>
    <LayerPanel snapshot={snapshot}/>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Una semilla, 1024 imágenes de entrenamiento, lote 64 y hasta 60 actualizaciones SGD. Las barras de cada histograma se escalan por separado a su máximo: muestran forma, no alturas comparables entre capas. Se indica la fracción fuera del rango; se omiten histogramas de activaciones no finitas.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Una unidad inactiva en este lote puede activarse en otro. La saturación de sigmoide es la fracción de valores por debajo de 0,01 o por encima de 0,99. Gradiente ausente no es una norma cero. La razón compara el cambio real tras el paso con la norma previa del peso y no incluye sesgos.</p>
  </Widget>;
}
