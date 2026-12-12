import {useState} from 'react';
import {Widget,Plot,Polygon,Arrow,Draggable,Select,Readout,PointMark,Legend} from '@/widgets/kit';
type Choice='00'|'10'|'11'|'01'|'inside';
const opts=[{value:'00' as Choice,label:'(0,0)'},{value:'10' as Choice,label:'(1,0)'},{value:'11' as Choice,label:'(1,1)'},{value:'01' as Choice,label:'(0,1)'},{value:'inside' as Choice,label:'Interior'}];
/** Cono normal de un vértice del cuadrado para minimización lineal. */
export default function InversePolytope({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [choice,setChoice]=useState<Choice>('00'),[cost,setCost]=useState<[number,number]>([.8,-.6]);
 const sx=choice==='00'||choice==='01'?1:-1,sy=choice==='00'||choice==='10'?1:-1;
 const projected:[number,number]=choice==='inside'?[0,0]:[sx*Math.max(0,sx*cost[0]),sy*Math.max(0,sy*cost[1])];
 const distance=Math.hypot(projected[0]-cost[0],projected[1]-cost[1]);
 const poly:[number,number][]=choice==='inside'?[]:[[0,0],[2*sx,0],[2*sx,2*sy],[0,2*sy]];
 return <Widget hint={en?'Choose a decision and drag the observed cost. Compare it with the closest compatible cost in Euclidean distance.':'Elige una decisión y arrastra el coste observado. Compáralo con el coste compatible más cercano en distancia euclídea.'} onReset={()=>{setChoice('00');setCost([.8,-.6]);}} controls={<Select label={en?'Observed decision':'Decisión observada'} value={choice} options={opts} onChange={setChoice}/>} readouts={<><Readout label={en?'Observed cost':'Coste observado'} value={'('+cost[0].toFixed(2)+', '+cost[1].toFixed(2)+')'}/><Readout label={en?'Projected cost':'Coste proyectado'} value={'('+projected[0].toFixed(2)+', '+projected[1].toFixed(2)+')'}/><Readout label={en?'Minimum distance':'Distancia mínima'} value={distance.toFixed(3)}/><Readout label={en?'Optimal at observed cost':'Óptima con coste observado'} value={distance<1e-9?(en?'yes':'sí'):'no'}/></>}>
 <Legend items={[{label:en?'Observed cost':'Coste observado',color:'var(--viz-2)',kind:'dash'},{label:en?'Projected cost':'Coste proyectado',color:'var(--viz-5)',kind:'line'}]}/>
 <Plot x={[-2,2]} y={[-2,2]} grid axes ariaLabel={en?'Cost cone making the decision optimal on a square':'Cono de costes que hacen óptima la decisión en un cuadrado'}>
  {poly.length>0&&<Polygon points={poly} fill="var(--viz-1)" fillOpacity={.15} stroke="var(--viz-1)"/>}
  <Arrow to={cost} color="var(--viz-2)" dashed/><Draggable value={cost} onChange={setCost} color="var(--viz-2)" name={en?'observed cost':'coste observado'}/>
  <Arrow to={projected} color="var(--viz-5)"/><PointMark at={projected} color="var(--viz-5)" r={4}/>
 </Plot><p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Feasible square [0,1]² and minimized objective cᵀx. The shaded region contains compatible costs. The arrows may coincide or vanish at zero; their coordinates remain in the readouts. In the interior only c=0 permits an exact optimum.':'Cuadrado factible [0,1]² y objetivo minimizado cᵀx. La zona sombreada contiene los costes compatibles. Las flechas pueden coincidir o desaparecer en cero; sus coordenadas permanecen en las lecturas. En el interior solo c=0 admite óptimo exacto.'}</p>
 </Widget>;
}
