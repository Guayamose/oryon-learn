import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './ntk_training.json';

/** NTK empírica inicial y entrenamiento de regresión con Fourier fijo, medidos en PyTorch. */
export default function NtkFourier() {
  const [sigma, setSigma] = useState('0');
  const [view, setView] = useState<'spectrum'|'vector'|'fit'>('spectrum');
  const [step, setStep] = useState(1);
  const [vector, setVector] = useState(0);
  const selected = data.runs.find(r => r.sigma === Number(sigma))!;
  const raw = data.runs[0];
  const snap = selected.snapshots[step];
  const spectrum = (run: typeof selected, name: string, color: string) => ({
    name, color, points: run.eigenvalues.map((y,i) => [i+1,Math.max(1e-12,y)] as [number,number]),
  });
  const series = view === 'spectrum'
    ? [spectrum(raw, 'Sin Fourier', 'var(--ink-2)'), ...(sigma === '0' ? [] : [spectrum(selected, 'Fourier', 'var(--viz-1)')])]
    : view === 'vector'
      ? [{name:'Autovector',color:'var(--viz-1)',points:data.x_train.map((x,i) => [x,selected.eigenvectors[vector][i]] as [number,number])}]
      : [{name:'Referencia',color:'var(--ink-2)',dashed:true,points:data.x_test.map((x,i) => [x,data.truth[i]] as [number,number])},
         {name:'Red',color:'var(--viz-1)',points:data.x_test.map((x,i) => [x,snap.prediction[i]] as [number,number])}];
  return <Widget layout="bottom" hint="Compara la NTK inicial, sus autovectores y el ajuste guardado. La frecuencia de la característica es fija en cada ejecución."
    onReset={() => { setSigma('0'); setView('spectrum'); setStep(1); setVector(0); }}
    controls={<><Segmented label="Escala Fourier σ" value={sigma} onChange={setSigma} options={[{value:'0',label:'Sin Fourier'},{value:'1',label:'1'},{value:'2',label:'2'},{value:'4',label:'4'}]} />
      <Segmented label="Vista" value={view} onChange={setView} options={[{value:'spectrum',label:'Espectro'},{value:'vector',label:'Autovector'},{value:'fit',label:'Ajuste'}]} />
      {view === 'vector' && <Slider label="Autovector ordenado" value={vector} min={0} max={2} step={1} onChange={setVector} format={v => `${v+1}`} />}
      {view === 'fit' && <Slider label="Estado guardado" value={step} min={0} max={3} step={1} onChange={setStep} format={v => `${selected.snapshots[v].step} pasos`} />}</>}
    readouts={<><Readout label="Paso del ajuste" value={`${snap.step}`} /><Readout label="Error relativo de la red" value={num(snap.relative_l2,4)} />
      <Readout label="Autovalor mayor inicial" value={num(selected.eigenvalues[0],4)} /></>}>
    <LineChart series={series} x={{label:view === 'spectrum' ? 'Índice ordenado' : 'x'}}
      y={view === 'spectrum' ? {label:'Autovalor',log:true} : {label:view === 'vector' ? 'Componente' : 'Valor'}} height={250} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Modelo medido: regresión de sin(8πx), no una PINN; 32 puntos, red tanh de 64 unidades, Adam y semilla 25. NTK inicial JJᵀ/32; autovalores menores de 10⁻¹² se representan en ese suelo. Los autovectores tienen signo arbitrario.</p>
  </Widget>;
}
