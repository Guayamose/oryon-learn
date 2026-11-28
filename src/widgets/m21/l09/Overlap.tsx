import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, r2, useNarrow } from '@/widgets/kit';

/** Modelo de eventos: backward secuencial y comunicaciones serializadas en otro recurso. */
export default function Overlap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [size, setSize] = useState(2);
  const [bw, setBw] = useState(1);
  const narrow = useNarrow();
  const layers = 8, compute = 1, alpha = 0.45;
  let end = 0;
  const comm: { start: number; end: number; count: number }[] = [];
  for (let i = 0; i < layers; i += size) {
    const count = Math.min(size, layers - i);
    const start = Math.max((i + count) * compute, end);
    end = start + alpha + count / bw;
    comm.push({ start, end, count });
  }
  const total = Math.max(layers * compute, end), scale = 510 / total;
  return <Widget hint={en ? "Vary bucket size and bandwidth. Compare the end of communication with the end of the backward pass." : "Cambia el tamaño del bucket y el ancho de banda: compara el último final con el final del backward."} onReset={() => { setSize(2); setBw(1); }}
    controls={<><Slider label={en ? "Capacity in layers" : "Capacidad en capas"} min={1} max={8} step={1} value={size} onChange={setSize} /><Slider label={en ? "Bandwidth (layers per unit)" : "Ancho de banda (capas por unidad)"} min={0.5} max={4} step={0.5} value={bw} onChange={setBw} /></>}
    readouts={<><Readout label={en ? "Step completion time" : "Fin del paso"} value={num(total, 2)} /><Readout label={en ? "Exposed communication" : "Comunicación expuesta"} value={num(Math.max(0, end - layers), 2)} /></>}>
    <Legend items={[{label:'Backward',color:'var(--viz-1)',kind:'area'},{label:'All-reduce',color:'var(--viz-2)',kind:'area'}]} />
    <svg viewBox="0 0 600 125" width="100%" role="img" aria-label={en ? "Compute and communication timeline" : "Cronología de cómputo y comunicación"}>
      <text x="0" y="35" fontSize="20" fill="var(--ink)">{narrow ? 'GPU' : (en ? "Compute" : "Cómputo")}</text><text x="0" y="85" fontSize="20" fill="var(--ink)">{en ? "Network" : "Red"}</text>
      {Array.from({length:layers},(_,i)=><rect key={i} x={r2(90+i*scale)} y="16" width={r2(Math.max(0,scale-2))} height="26" fill="var(--viz-1)" />)}
      {comm.map((c,i)=><rect key={i} x={r2(90+c.start*scale)} y="66" width={r2(Math.max(0,(c.end-c.start)*scale-2))} height="26" fill="var(--viz-2)" />)}
      <line x1={r2(90+layers*scale)} x2={r2(90+layers*scale)} y1="8" y2="100" stroke="var(--ink-2)" strokeDasharray="4 4" />
    </svg>
  </Widget>;
}
