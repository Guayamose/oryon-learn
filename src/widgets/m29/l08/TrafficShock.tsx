import { useMemo, useState } from 'react';
import { Widget, LineChart, Plot, Curve, Draggable, Segment, Slider, Segmented, Readout, num } from '@/widgets/kit';
import { traffic, trafficFromArray } from './lib';

/** Godunov para tráfico; el perfil dibujado muestra características que pueden cruzarse. */
export default function TrafficShock({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [left,setLeft]=useState(.2),[right,setRight]=useState(.8),[steps,setSteps]=useState(60);
  const [mode,setMode]=useState<'riemann'|'profile'>('riemann');
  const [anchors,setAnchors]=useState([.2,.2,.5,.8,.8]);
  const initial=useMemo(()=>Array.from({length:120},(_,i)=>{
    if(mode==='riemann')return i<60?left:right;
    const p=(i+.5)/120*4,j=Math.min(3,Math.floor(p)),w=p-j;
    return anchors[j]*(1-w)+anchors[j+1]*w;
  }),[mode,left,right,anchors]);
  const exact=useMemo(()=>traffic(left,right,steps),[left,right,steps]);
  const result=useMemo(()=>mode==='riemann'?exact:trafficFromArray(initial,steps),[mode,exact,initial,steps]);
  const series=[{name:en?'Godunov, averages':'Godunov, medias',points:result.u.map((y,i)=>[(i+.5)/120,y] as [number,number]),color:'var(--viz-1)'},...(mode==='riemann'?[{name:en?'Riemann, point value':'Riemann, valor puntual',points:exact.exact.map((y,i)=>[(i+.5)/120,y] as [number,number]),color:'var(--ink-2)',dashed:true}]:[])];
  return <Widget layout="bottom" hint={en?'In profile mode, drag points to draw densities; in Riemann mode compare with the exact solution.':'En perfil, arrastra los puntos para dibujar densidades; en Riemann compara con la solución exacta.'} onReset={()=>{setLeft(.2);setRight(.8);setSteps(60);setMode('riemann');setAnchors([.2,.2,.5,.8,.8]);}}
    controls={<><Segmented label={en?'Initial state':'Estado inicial'} value={mode} onChange={setMode} options={[{value:'riemann',label:'Riemann'},{value:'profile',label:en?'Draw profile':'Dibujar perfil'}]}/>{mode==='riemann'&&<><Slider label={en?'Left density':'Densidad izquierda'} value={left} min={0} max={1} step={.05} onChange={setLeft}/><Slider label={en?'Right density':'Densidad derecha'} value={right} min={0} max={1} step={.05} onChange={setRight}/></>}<Slider label={en?'Steps':'Pasos'} value={steps} min={0} max={100} step={5} onChange={setSteps}/></>}
    readouts={<><Readout label={en?'Time':'Tiempo'} value={num(result.time,3)}/><Readout label={en?'Regime':'Régimen'} value={mode==='profile'?(en?'drawn profile':'perfil dibujado'):left<right?(en?'shock':'choque'):left>right?(en?'rarefaction':'rarefacción'):(en?'constant':'constante')}/></>}>
    {mode==='profile'&&<Plot x={[-.1,1.1]} y={[-.1,1.1]} equal={false} height={200} xLabel={en?'position':'posición'} yLabel={en?'initial density':'densidad inicial'} ariaLabel={en?'Editable initial profile':'Perfil inicial editable'}>
      <Curve points={anchors.map((y,i)=>[i/4,y] as [number,number])} color="var(--viz-2)"/>
      {anchors.map((y,i)=><Draggable key={i} value={[i/4,y]} color="var(--viz-2)" name={en?`density ${i+1}`:`densidad ${i+1}`} onChange={p=>setAnchors(a=>a.map((v,j)=>j===i?Math.max(0,Math.min(1,p[1])):v))}/>)}
    </Plot>}
    <LineChart series={series} x={{label:en?'position':'posición'}} y={{label:en?'density':'densidad',domain:[0,1]}} height={240}/>
    <Plot x={[-.1,1.1]} y={[-.03,.38]} equal={false} height={170} xLabel={en?'position':'posición'} yLabel={en?'time':'tiempo'} ariaLabel={en?'Initial traffic characteristics':'Características iniciales del tráfico'}>
      {Array.from({length:11},(_,j)=>{const x=.05+.09*j, i=Math.min(119,Math.floor(x*120)), end=x+(1-2*initial[i])*result.time;return <Segment key={j} from={[x,0]} to={[end,result.time]} color="var(--viz-2)" width={1.5}/>;})}
    </Plot>
    <p>{en?'Lines are characteristics extended from the initial profile; after crossing they do not represent a classical solution. The numerical curve uses finite volumes.':'Las rectas son características prolongadas desde el perfil inicial; tras cruzarse no representan una solución clásica. La curva numérica usa volúmenes finitos.'}</p>
  </Widget>;
}
