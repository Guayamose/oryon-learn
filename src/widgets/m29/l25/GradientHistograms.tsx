import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './gradient_training.json';

/** Histogramas de gradientes guardados de dos entrenamientos reales en Poisson 1D. */
export default function GradientHistograms() {
  const [mode, setMode] = useState<'fixed'|'adaptive'>('fixed');
  const [step, setStep] = useState(1);
  const [layer, setLayer] = useState('0');
  const run = data.runs[mode === 'fixed' ? 0 : 1];
  const snap = run.snapshots[step];
  const hist = snap.layers[Number(layer)];
  const centers = data.bins.slice(0,-1).map((x,i) => (x+data.bins[i+1])/2);
  const total = hist.residual.reduce((a,b)=>a+b,0);
  const series = [
    { name: 'Residuo', color: 'var(--viz-1)', points: centers.map((x,i) => [x,hist.residual[i]/total] as [number,number]) },
    { name: 'Contorno ponderado', color: 'var(--viz-2)', points: centers.map((x,i) => [x,hist.boundary[i]/total] as [number,number]) },
  ];
  return <Widget layout="bottom" hint="Compara capas y momentos. Las curvas agrupan magnitudes de gradiente; el peso adaptativo se limita a 1000."
    onReset={() => { setMode('fixed'); setStep(1); setLayer('0'); }}
    controls={<><Segmented label="Ponderación" value={mode} onChange={setMode} options={[{value:'fixed',label:'Fija'},{value:'adaptive',label:'Adaptativa'}]} />
      <Slider label="Estado guardado" value={step} min={0} max={3} step={1} onChange={setStep} format={v => `${run.snapshots[v].step} pasos`} />
      <Segmented label="Matriz de pesos" value={layer} onChange={setLayer} options={[{value:'0',label:'Capa 1'},{value:'1',label:'Capa 2'},{value:'2',label:'Salida'}]} /></>}
    readouts={<><Readout label="Peso del contorno" value={num(snap.weight,2)} /><Readout label="Norma gradiente residuo" value={num(snap.gradient_residual_norm,2)} />
      <Readout label="Norma gradiente contorno ponderado" value={num(snap.gradient_boundary_norm*snap.weight,2)} />
      <Readout label="Pérdida de contorno" value={num(snap.boundary_loss,6)} /><Readout label="Error relativo en malla" value={num(snap.relative_l2,4)} /></>}>
    <LineChart series={series} x={{label:'log10 de la magnitud del gradiente',domain:[-12,8]}} y={{label:'Fracción',domain:[0,1]}} height={240} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Ejecución documentada: Poisson con solución sin(4πx), 32 puntos interiores, red tanh 32-32, Adam y semilla 25. Los ceros se muestran en 10⁻¹². La norma de lectura incluye todos los parámetros; el histograma muestra solo la matriz de la capa elegida.</p>
  </Widget>;
}
