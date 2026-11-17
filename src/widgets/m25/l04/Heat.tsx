import { useState } from 'react';
import { Widget, Slider, Readout, num, r2 } from '@/widgets/kit';
import Graph from './Graph';
import { graph, heat } from './lib';

export default function Heat(){const [seed,setSeed]=useState(1),[time,setTime]=useState(0);const edges=graph(1),data=heat(edges,seed-1,time);
return <Widget layout="bottom" hint="La fuente inicial tiene masa 1. Las barras muestran la norma de la proyección en cada autoespacio antes y después de difundir." onReset={()=>{setSeed(1);setTime(0);}} controls={<><Slider label="Fuente" value={seed} min={1} max={8} step={1} onChange={setSeed}/><Slider label="Tiempo t" value={time} min={0} max={5} step={.1} onChange={setTime}/></>} readouts={<><Readout label="Masa total" value={num(data.y.reduce((s,x)=>s+x,0),3)}/><Readout label="Temperatura máxima" value={num(Math.max(...data.y),3)}/></>}><Graph edges={edges} values={data.y} seed={seed-1}/><svg viewBox="0 0 320 145" width="100%" height="145" role="img" aria-label="Proyecciones espectrales antes y después de difundir">{data.groups.map((g,k)=><g key={g.lambda}><rect x={15+k*38} y={r2(105-g.before*100)} width="13" height={r2(g.before*100)} fill="var(--line-strong)"/><rect x={29+k*38} y={r2(105-g.after*100)} width="13" height={r2(g.after*100)} fill="var(--viz-1)"/><text x={28+k*38} y="124" textAnchor="middle" fill="var(--ink)" fontSize="10">{k+1}</text></g>)}<text x="15" y="140" fill="var(--ink)" fontSize="10">autoespacios por λ: gris inicial, azul en t</text></svg></Widget>;
}
