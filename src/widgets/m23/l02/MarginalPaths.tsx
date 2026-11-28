import { useState } from 'react';
import { Widget, Slider, BarChart, Readout, num } from '@/widgets/kit';

/** Modelo exacto de tres caminos: cambiar una masa revela la diferencia entre máximo y suma. */
export default function MarginalPaths({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [q,setQ] = useState(0.4);
  const b=(1-q)/2;
  const single = q>b ? 'A' : q<b ? 'B' : (en ? 'tie' : 'empate');
  const marginal = q>1-q ? 'A' : q<1-q ? 'B' : (en ? 'tie' : 'empate');
  return <Widget locale={locale} layout="bottom" hint={en ? "Move the mass of A: the other two paths divide the remainder equally. Compare the maximum path with the sum by answer." : "Mueve la masa de A: las otras dos ramas se reparten a partes iguales el resto. Compara el camino máximo con la suma por respuesta."} onReset={() => setQ(0.4)}
    controls={<Slider label={en ? "Mass of path A" : "Masa del camino A"} value={q} min={0.1} max={0.9} step={0.01} onChange={setQ} />}
    readouts={<><Readout label={en ? "Most probable path" : "Camino más probable"} value={single} /><Readout label={en ? "Marginal answer" : "Respuesta marginal"} value={marginal} /><Readout label={en ? "Mass of B" : "Masa de B"} value={num(1-q,2)} /></>}>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Three exhaustive paths: A, B₁ and B₂" : "Tres caminos exhaustivos: A, B₁ y B₂"}</p>
    <BarChart data={[{label:'A',value:q},{label:'B₁',value:b},{label:'B₂',value:b}]} y={{domain:[0,1]}} />
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Two answers: paths with the same answer are summed" : "Dos respuestas: se suman los caminos que coinciden"}</p>
    <BarChart data={[{label:'A',value:q},{label:'B',value:1-q}]} y={{domain:[0,1]}} />
  </Widget>;
}
