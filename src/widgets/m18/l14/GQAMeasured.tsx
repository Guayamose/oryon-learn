import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

// Una ventana fija del mini Llama real, semilla 19, antes y después de 20 pasos.
const runs = [
  {groups:1,parameters:92096,before:3.1533,after:2.8353},
  {groups:2,parameters:96192,before:3.1059,after:2.8049},
  {groups:4,parameters:104384,before:3.1292,after:2.8197},
];

/** Una medición de ajuste corto; no compara modelos de igual capacidad. */
export default function GQAMeasured() {
  const [index,setIndex]=useState(2);
  const run=runs[index];
  return <Widget hint="Elige el número de grupos. Es una sola ventana y una semilla; cada modelo tiene distinto número de parámetros." onReset={() => setIndex(2)}
    controls={<Slider label="Configuración de grupos" value={index} min={0} max={2} step={1} onChange={setIndex} format={v=>String(runs[v].groups)} />}
    readouts={<><Readout label="Grupos KV" value={String(run.groups)} /><Readout label="Parámetros" value={String(run.parameters)} /><Readout label="Cambio de pérdida" value={num(run.after-run.before,4)} /></>}>
    <BarChart data={[{label:'Antes',value:run.before},{label:'Después',value:run.after}]} y={{label:'Pérdida de validación'}} height={250} />
  </Widget>;
}
