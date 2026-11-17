import { useState } from 'react';
import { Widget, Slider, BarChart, Readout, num } from '@/widgets/kit';

/** Modelo exacto de tres caminos: cambiar una masa revela la diferencia entre máximo y suma. */
export default function MarginalPaths() {
  const [q,setQ] = useState(0.4);
  const b=(1-q)/2;
  const single = q>b ? 'A' : q<b ? 'B' : 'empate';
  const marginal = q>1-q ? 'A' : q<1-q ? 'B' : 'empate';
  return <Widget layout="bottom" hint="Mueve la masa de A: las otras dos ramas se reparten a partes iguales el resto. Compara el camino máximo con la suma por respuesta." onReset={() => setQ(0.4)}
    controls={<Slider label="Masa del camino A" value={q} min={0.1} max={0.9} step={0.01} onChange={setQ} />}
    readouts={<><Readout label="Camino más probable" value={single} /><Readout label="Respuesta marginal" value={marginal} /><Readout label="Masa de B" value={num(1-q,2)} /></>}>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Tres caminos exhaustivos: A, B₁ y B₂</p>
    <BarChart data={[{label:'A',value:q},{label:'B₁',value:b},{label:'B₂',value:b}]} y={{domain:[0,1]}} />
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Dos respuestas: se suman los caminos que coinciden</p>
    <BarChart data={[{label:'A',value:q},{label:'B',value:1-q}]} y={{domain:[0,1]}} />
  </Widget>;
}
