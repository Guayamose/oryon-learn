import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

/** Modelo de componentes de varianza para intentos agrupados por tarea. */
export default function VarianceBudget() {
  const [n, setN] = useState(40), [k, setK] = useState(3);
  const [between, setBetween] = useState(0.12), [within, setWithin] = useState(0.16);
  const variance = (between + within / k) / n;
  const width = 2 * 1.96 * Math.sqrt(variance);
  return <Widget layout="bottom" hint="Compara aumentar tareas e intentos. Las varianzas son parámetros de un modelo, no estimaciones de un benchmark."
    onReset={() => {setN(40); setK(3); setBetween(0.12); setWithin(0.16);}}
    controls={<><Slider label="Tareas n" min={5} max={200} step={5} value={n} onChange={setN}/>
      <Slider label="Intentos por tarea k" min={1} max={20} step={1} value={k} onChange={setK}/>
      <Slider label="Varianza entre tareas" min={0} max={0.25} step={0.01} value={between} onChange={setBetween}/>
      <Slider label="Varianza dentro de tarea" min={0} max={0.25} step={0.01} value={within} onChange={setWithin}/></>}
    readouts={<><Readout label="Varianza de la media" value={num(variance, 4)}/><Readout label="Anchura normal aproximada del 95 %" value={num(width, 3)}/><Readout label="Intentos totales" value={String(n*k)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}>
      <p>Varianza de la media = (varianza entre tareas + varianza dentro / k) / n. La anchura es 3.92 veces su raíz cuadrada, bajo aproximación normal y varianzas conocidas.</p>
      <p>Este cálculo ignora la incertidumbre al estimar las varianzas, familias compartidas y los límites de una proporción. Una comparación de presupuestos requiere incluir el coste de preparar tareas y ejecutar intentos.</p>
    </div>
  </Widget>;
}
