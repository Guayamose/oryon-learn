import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './widget_data.json';

/** Contribución real de un canal de la primera capa FNO entrenada. */
export default function SpectralLayer() {
  const [k,setK]=useState(3);
  const selected=data.spectral.outputs[k-1];
  const points=(a:number[])=>a.map((y,i)=>[i/16,y] as [number,number]);
  return <Widget layout="bottom" hint="Retén de uno a seis modos por lado en esta contribución del canal 0. La suma incluye también el término local y su sesgo."
    onReset={()=>setK(3)} controls={<Slider label="Modos retenidos" value={k} min={1} max={6} step={1} onChange={setK} />}
    readouts={<Readout label="Modos por bloque" value={num(k,0)} />}>
    <LineChart series={[
      {name:'Entrada latente',color:'var(--viz-1)',points:points(data.spectral.input)},
      {name:'Contribución espectral',color:'var(--viz-2)',points:points(selected.spectral)},
      {name:'Espectral + local parcial',color:'var(--viz-3)',points:points(selected.partial_sum)},
    ]} x={{label:'x, con y = 0.5',domain:[0,1]}} y={{label:'Valor latente'}} height={240} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Pesos aprendidos en la primera capa, entrada y salida latentes 0; se omiten los demás canales y la activación no lineal. Variar el truncamiento aquí es una intervención posterior al entrenamiento.</p>
  </Widget>;
}
