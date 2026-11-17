import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, BarChart, num } from '@/widgets/kit';

/** Compara los estados por parámetro con una estimación de activaciones por capa. */
export default function Memory() {
  const [s,setS] = useState(2048);
  const [b,setB] = useState(1);
  const [selective,setSelective] = useState(false);
  const [flash,setFlash] = useState(false);
  const h=12288, a=96, L=96, n=175e9;
  const act=s*b*h*L*(34+(selective||flash?0:5*a*s/h));
  return <Widget hint="La opción Flash es un escenario ideal que elimina el término cuadrático de esta fórmula; no mide un kernel ni garantiza que el término lineal permanezca igual." onReset={() => {setS(2048);setB(1);setSelective(false);setFlash(false);}}
    controls={<><Slider label="Longitud de secuencia" value={s} min={256} max={4096} step={256} onChange={setS} /><Slider label="Lote" value={b} min={1} max={8} step={1} onChange={setB} /><Toggle label="Recomputación selectiva" checked={selective} onChange={setSelective} /><Toggle label="Flash idealizado" checked={flash} onChange={setFlash} /></>}
    readouts={<><Readout label="Activaciones estimadas" value={`${num(act/1e9,2)} GB`} emphasis /><Readout label="Estados por parámetro" value={`${num(16*n/1e9,0)} GB`} /></>}>
    <BarChart data={[{label:'Peso',value:2*n/1e9},{label:'Grad.',value:2*n/1e9},{label:'Copia',value:4*n/1e9},{label:'Adam',value:8*n/1e9},{label:'Act.',value:act/1e9}]} y={{label:'GB, decimales'}} height={250} />
  </Widget>;
}
