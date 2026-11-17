import { useState } from 'react';
import { Widget, Toggle, Plot, Segment, PointMark, Legend } from '@/widgets/kit';

/** Compara diferencias con y sin intervalos en un ejemplo explícito. */
export default function FigureRedesign() {
  const [interval, setInterval] = useState(true);
  const [zero, setZero] = useState(true);
  const [truncated, setTruncated] = useState(false);
  const [many, setMany] = useState(false);
  const [rainbow, setRainbow] = useState(false);
  const [legend, setLegend] = useState(true);
  const data = [{y: 1, x: 0.4, lo: -0.2, hi: 1}, {y: 2, x: 1.1, lo: 0.4, hi: 1.8}, {y: 3, x: 0.2, lo: -0.5, hi: 0.9}, {y:4,x:0.5,lo:0.1,hi:0.9}, {y:5,x:0.8,lo:0.1,hi:1.5}, {y:6,x:0.3,lo:-0.4,hi:1.0}].slice(0,many ? 6 : 3);
  return <Widget layout="bottom" hint="Introduce defectos y después corrígelos. ¿Qué parte de la comparación deja de ser visible?" onReset={() => { setInterval(true); setZero(true); setTruncated(false); setMany(false); setRainbow(false); setLegend(true); }} controls={<><Toggle label="Intervalos" checked={interval} onChange={setInterval} /><Toggle label="Referencia cero" checked={zero} onChange={setZero} /><Toggle label="Eje truncado" checked={truncated} onChange={setTruncated} /><Toggle label="Todas las tareas" checked={many} onChange={setMany} /><Toggle label="Colores sin significado" checked={rainbow} onChange={setRainbow} /><Toggle label="Leyenda próxima" checked={legend} onChange={setLegend} /></>}>
    {legend && <Legend items={[{label: 'Diferencia estimada', color: 'var(--viz-1)', kind: 'dot'}]} />}
    <Plot x={truncated ? [0.1, 1.6] : [-1, 2]} y={[0.5, many ? 6.5 : 3.5]} equal={false} grid={false} height={250} xLabel="Diferencia frente al control" yLabel="Tarea" ariaLabel="Diferencias e intervalos de tareas hipotéticas">
      {zero && <Segment from={[0,0.5]} to={[0,many ? 6.5 : 3.5]} color="var(--ink-2)" dashed />}
      {data.map((d,i) => {const color = rainbow ? `var(--viz-${i+1})` : 'var(--viz-1)'; return <g key={d.y}>{interval && <Segment from={[d.lo,d.y]} to={[d.hi,d.y]} color={color} width={2} />}<PointMark at={[d.x,d.y]} color={color} r={5} /></g>;})}
    </Plot>
    {!legend && <div style={{marginTop:'1.5rem'}}><Legend items={[{label: 'Diferencia estimada', color: 'var(--viz-1)', kind: 'dot'}]} /></div>}
  </Widget>;
}
