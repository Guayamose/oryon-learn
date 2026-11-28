import { useState } from 'react';
import { Widget, Slider, Readout, Plot, PointMark, Draggable, Label, Legend, usePlot, rng, r2, clamp } from '@/widgets/kit';

type V=[number,number];
const centers:V[]=[[-1.5,-1.2],[1.4,-1.2],[-1.2,1.3],[1.3,1.2]];
const random=rng(19);
const points:V[]=centers.flatMap(c=>Array.from({length:12},()=>[c[0]+random.normal(0,0.45),c[1]+random.normal(0,0.45)] as V));
const dist=(a:V,b:V)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
const cell=(p:V)=>centers.map((c,i)=>({i,d:dist(p,c)})).sort((a,b)=>a.d-b.d||a.i-b.i)[0].i;
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-7)'];
function Cells({selected}:{selected:number[]}) {
  const {sx,sy}=usePlot();
  const size=0.25, rects=[];
  for(let x=-3;x<3;x+=size) for(let y=-3;y<3;y+=size) {
    const id=cell([x+size/2,y+size/2]);
    rects.push(<rect key={`${x},${y}`} x={r2(sx(x))} y={r2(sy(y+size))} width={r2(sx(x+size)-sx(x)+0.2)} height={r2(sy(y)-sy(y+size)+0.2)} fill={colors[id]} opacity={selected.includes(id)?0.15:0.035}/>);
  }
  return <g>{rects}</g>;
}
/** IVF sobre puntos y centroides explícitos; un vecino puede cruzar una frontera. */
export default function IvfCells({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [q,setQ]=useState<V>([0.05,0.1]); const [probe,setProbe]=useState(1);
  const selected=centers.map((c,i)=>({i,d:dist(q,c)})).sort((a,b)=>a.d-b.d||a.i-b.i).slice(0,probe).map(x=>x.i);
  const exact=points.map((p,i)=>({i,d:dist(p,q)})).sort((a,b)=>a.d-b.d||a.i-b.i)[0].i;
  const candidates=points.filter(p=>selected.includes(cell(p))).length;
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the query and increase nprobe. The ring marks the exact neighbor; check whether its cell is probed." : "Arrastra la consulta y aumenta nprobe. El anillo señala al vecino exacto; observa si su celda está sondeada."} onReset={()=>{setQ([0.05,0.1]);setProbe(1);}} controls={<Slider label={en ? "Probed cells" : "Celdas sondeadas"} value={probe} min={1} max={4} step={1} onChange={setProbe}/>} readouts={<><Readout label={en ? "Candidates" : "Candidatos"} value={`${candidates} / ${points.length}`}/><Readout label={en ? "Exact neighbor" : "Vecino exacto"} value={selected.includes(cell(points[exact]))?(en ? 'included' : 'incluido'):(en ? 'outside' : 'fuera')}/></>}>
    <Legend items={[{label:(en ? 'Points in probed cells' : 'Puntos en celdas sondeadas'),color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Query' : 'Consulta'),color:'var(--viz-5)',kind:'dot'}]}/>
    <div style={{maxWidth:500,margin:'0 auto'}}><Plot x={[-3,3]} y={[-3,3]} height={320} ariaLabel={en ? "IVF cells and query" : "Celdas IVF y consulta"}>
      <Cells selected={selected}/>
      {points.map((p,i)=><PointMark key={i} at={p} color={selected.includes(cell(p))?'var(--viz-1)':'var(--ink-3)'} r={3.5}/>)}
      <PointMark at={points[exact]} color="var(--viz-8)" r={8} hollow/>
      {centers.map((c,i)=><g key={i}><PointMark at={c} color="var(--ink)" r={5}/><Label at={c} text={`C${i+1}`} offset={[8,-10]}/></g>)}
      <Draggable value={q} onChange={p=>setQ([clamp(p[0],-3,3),clamp(p[1],-3,3)])} color="var(--viz-5)" name={en ? "query" : "consulta"} label="q"/>
    </Plot></div>
  </Widget>;
}
