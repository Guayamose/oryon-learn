import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout,Plot,PointMark,Segment,Draggable,Label,Legend,clamp} from '@/widgets/kit';
import {build,query,points,dist,type V} from './graph';

/** Construcción incremental sobre puntos con semilla y descenso por capas. */
export default function Layers({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [m,setM]=useState('4'),[ef,setEf]=useState(8),[layer,setLayer]=useState(0),[step,setStep]=useState(999),[q,setQ]=useState<V>([0.1,0.2]);
  const index=useMemo(()=>build(Number(m)),[m]), result=query(index,q,ef), active=Math.min(layer,index.layers.length-1);
  const exact=points.map((p,i)=>({i,d:dist(p,q)})).sort((a,b)=>a.d-b.d||a.i-b.i)[0].i;
  const visibleStep=Math.min(step,result.base.states.length), state=visibleStep?result.base.states[visibleStep-1]:null;
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the query; choose a layer, increase ef, and step through the base layer." : "Arrastra la consulta; selecciona una capa, amplía ef y recorre los pasos de la capa base."} onReset={()=>{setM('4');setEf(8);setLayer(0);setStep(999);setQ([0.1,0.2]);}}
    controls={<><Segmented label={en ? "M at construction" : "M al construir"} value={m} onChange={setM} options={[{value:'4',label:'4'},{value:'8',label:'8'}]}/><Slider label={en ? "Search ef" : "ef de búsqueda"} value={ef} min={1} max={40} step={1} onChange={setEf}/><Slider label={en ? "Displayed layer" : "Capa mostrada"} value={active} min={0} max={index.layers.length-1} step={1} onChange={setLayer}/><Slider label={en ? "Base-layer step" : "Paso en capa base"} value={visibleStep} min={0} max={result.base.states.length} step={1} onChange={setStep}/></>}
    readouts={<><Readout label={en ? "Layers" : "Capas"} value={String(index.layers.length)}/><Readout label={en ? "Distances computed per layer" : "Distancias calculadas por capa"} value={String(result.count)}/><Readout label={en ? "Exact neighbor in result" : "Vecino exacto en resultado"} value={result.base.best.includes(exact)?(en ? 'yes' : 'sí'):(en ? 'no' : 'no')}/></>}>
    <Legend items={[{label:(en ? 'Nodes' : 'Nodos'),color:'var(--ink-3)',kind:'dot'},{label:(en ? 'Visited in base layer' : 'Visitados en capa base'),color:'var(--viz-2)',kind:'dot'},{label:(en ? 'Query' : 'Consulta'),color:'var(--viz-5)',kind:'dot'}]}/>
    <div style={{maxWidth:330,margin:'auto'}}><Plot x={[-3,3]} y={[-3,3]} height={330} ariaLabel={en ? "Hierarchical graph and query" : "Grafo jerárquico y consulta"}>
      {index.layers[active].flatMap((neighbors,i)=>neighbors.map(j=><Segment key={i+'-'+j} from={points[i]} to={points[j]} color="var(--ink-3)" opacity={0.3}/>))}
      {points.map((p,i)=>index.levels[i]>=active?<PointMark key={i} at={p} r={i===exact?7:3} hollow={i===exact} color={active===0&&state?.visited.includes(i)?'var(--viz-2)':'var(--ink-3)'}/>:null)}
      {active===0&&state&&<><PointMark at={points[state.node]} r={6} color="var(--viz-7)"/><Label at={points[state.node]} text={String(state.node)} offset={[8,-10]}/></>}
      <PointMark at={points[index.entry]} r={7} color="var(--viz-1)"/><Draggable value={q} onChange={p=>setQ([clamp(p[0],-3,3),clamp(p[1],-3,3)])} color="var(--viz-5)" name={en ? "query" : "consulta"} label="q"/>
    </Plot></div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Blue: top entry. Ring: exact neighbor. Search descends through all layers, though one is shown at a time. Step" : "Azul: entrada superior. Anillo: vecino exacto. La búsqueda desciende por todas las capas, aunque aquí se muestra una cada vez. Paso"} {visibleStep}: {en ? "pending candidates" : "candidatos pendientes"} {state?.queue.slice(0,8).join(", ")||(en ? "none" : "ninguno")}{(state?.queue.length??0)>8?"…":""}; {en ? "retained results" : "resultados retenidos"} {state?.best.slice(0,8).join(", ")||(en ? "none" : "ninguno")}{(state?.best.length??0)>8?"…":""}.</p>
  </Widget>;
}
