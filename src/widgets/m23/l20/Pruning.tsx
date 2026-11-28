import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout,Plot,Segment,PointMark,Draggable,Legend,clamp} from '@/widgets/kit';
import {points,dist,knnGraph,search,type V} from './graph';

/** Selección por diversidad sobre candidatos ordenados y búsqueda voraz. */
export default function Pruning({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [rule,setRule]=useState('knn'),[alpha,setAlpha]=useState(1.2),[q,setQ]=useState<V>([1.8,-1.5]);
  const graph=useMemo(()=>knnGraph(6,rule as 'knn'|'diverse'|'alpha',alpha),[rule,alpha]);
  const result=search(q,0,graph,1),exact=points.map((p,i)=>({i,d:dist(p,q)})).sort((a,b)=>a.d-b.d||a.i-b.i)[0].i;
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the query. Search always starts at the blue node and ends at the orange point." : "Arrastra la consulta. La búsqueda parte siempre del nodo azul y termina en el punto naranja."} onReset={()=>{setRule('knn');setAlpha(1.2);setQ([1.8,-1.5]);}}
    controls={<><Segmented label={en ? "Edge rule" : "Regla de aristas"} value={rule} onChange={setRule} options={[{value:'knn',label:(en ? '6 neighbors' : '6 vecinos')},{value:'diverse',label:(en ? 'Diversity' : 'Diversidad')},{value:'alpha',label:(en ? 'Alpha' : 'Alfa')}]}/><Slider label={en ? "Alpha" : "Alfa"} value={alpha} min={1} max={2} step={0.1} onChange={setAlpha}/></>}
    readouts={<><Readout label={en ? "Result" : "Resultado"} value={result.best[0]===exact?(en ? 'exact neighbor' : 'vecino exacto'):(en ? 'local minimum' : 'mínimo local')}/><Readout label={en ? "Distances calculated" : "Distancias calculadas"} value={String(result.visited.length)}/><Readout label={en ? "Directed edges" : "Aristas dirigidas"} value={String(graph.reduce((s,a)=>s+a.length,0))}/></>}>
    <Legend items={[{label:(en ? 'Entry' : 'Entrada'),color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Result' : 'Resultado'),color:'var(--viz-2)',kind:'dot'},{label:(en ? 'Query' : 'Consulta'),color:'var(--viz-5)',kind:'dot'}]}/>
    <div style={{maxWidth:330,margin:'auto'}}><Plot x={[-3,3]} y={[-3,3]} height={330} ariaLabel={en ? "Edge pruning and greedy search" : "Poda de aristas y búsqueda voraz"}>
      {graph.flatMap((neighbors,i)=>neighbors.map(j=><Segment key={i+'-'+j} from={points[i]} to={points[j]} color="var(--ink-3)" width={1} opacity={0.22}/>))}
      {points.map((p,i)=><PointMark key={i} at={p} r={3} color={result.visited.includes(i)?'var(--viz-2)':'var(--ink-3)'}/>)}
      <PointMark at={points[exact]} hollow r={8} color="var(--viz-8)"/><PointMark at={points[0]} r={6} color="var(--viz-1)"/><PointMark at={points[result.best[0]]} r={6} color="var(--viz-2)"/>
      <Draggable value={q} onChange={p=>setQ([clamp(p[0],-3,3),clamp(p[1],-3,3)])} color="var(--viz-5)" name={en ? "query" : "consulta"} label="q"/>
    </Plot></div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "The ring marks exact ground truth. Diversity and alpha inspect the nearest 30 candidates and keep up to six; the alpha rule is a local illustration, not a full DiskANN construction." : "El anillo señala la verdad exacta. Diversidad y alfa examinan los 30 candidatos más próximos y guardan hasta seis; la regla alfa es una ilustración local, no una construcción DiskANN completa."}</p>
  </Widget>;
}
