import { useState } from 'react';
import { Widget, Plot, PointMark, Slider, Readout, Legend, num } from '@/widgets/kit';
import data from './cora-projection.json';

/** Proyección PCA fija de atributos de Cora propagados por el operador GCN real. */
export default function CoraDepth() {
  const [depth, setDepth] = useState(0);
  return <Widget hint="Mueve la profundidad. Los ejes de PCA y la escala permanecen fijos." onReset={() => setDepth(0)}
    controls={<Slider label="Pasos de propagación" value={depth} min={0} max={20} step={1} onChange={setDepth}/>}
    readouts={<Readout label="Energía de Dirichlet / norma inicial²" value={num(data.energy[depth], 5)}/> }>
    <Legend items={[{label:'Clase 0', color:'var(--viz-1)', kind:'dot'}, {label:'Clase 1', color:'var(--viz-2)', kind:'dot'}]}/>
    <Plot x={[-0.05,0.32]} y={[-0.05,0.15]} equal={false} height={270} grid={false} axes={false} ariaLabel="Proyección PCA de nodos de Cora">
      {data.points[depth].map((p,i)=><PointMark key={i} at={[p[0],p[1]]} r={3.5} color={data.classes[i]===0?'var(--viz-1)':'var(--viz-2)'} />)}
    </Plot>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',textAlign:'center'}}>PCA 1 horizontal · PCA 2 vertical · escala fija</div>
  </Widget>;
}
