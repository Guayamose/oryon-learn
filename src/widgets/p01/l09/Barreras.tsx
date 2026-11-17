import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './aapl.json';
export default function Barreras(){
 const [index,setIndex]=useState(25),[pt,setPt]=useState(1),[sl,setSl]=useState(1),[h,setH]=useState(5);
 const events=useMemo(()=>{
  const list:{i:number;end:number;label:string}[]=[];
  for(let i=0;i<data.close.length-h;i++){
   const entry=data.open[i+1],sigma=data.vol[i];let end=i+h,label='horizonte';
   for(let j=i+1;j<=i+h;j++){
    const r=data.close[j]/entry-1;
    if(r>=pt*sigma){label='beneficio';end=j;break}
    if(r<=-sl*sigma){label='stop';end=j;break}
   }
   list.push({i,end,label})
  }
  return list;
 },[pt,sl,h]);
 const selected=events[index],entry=data.open[index+1],top=entry*(1+pt*data.vol[index]),bottom=entry*(1-sl*data.vol[index]);
 const count=(label:string)=>events.filter(e=>e.label===label).length;
 const overlap=events.filter(e=>e.i!==index&&e.i+1<=selected.end&&e.end>=index+1).length;
 const lo=Math.min(...data.close,bottom),hi=Math.max(...data.close,top),X=(i:number)=>r2(35+430*i/(data.close.length-1)),Y=(v:number)=>r2(200-170*(v-lo)/(hi-lo));
 const begin=Math.max(0,index-3),finish=Math.min(data.close.length-1,index+h+2),slice=data.close.slice(begin,finish+1);
 const zlo=Math.min(...slice,bottom,entry),zhi=Math.max(...slice,top,entry),ZX=(i:number)=>r2(35+430*(i-begin)/(finish-begin)),ZY=(v:number)=>r2(190-160*(v-zlo)/(zhi-zlo));
 return <Widget layout="bottom" hint="Los extremos cuentan como solapamiento. La figura solo observa cierres; no identifica el orden intradía." onReset={()=>{setIndex(25);setPt(1);setSl(1);setH(5)}} controls={<><Slider label="Índice de señal" min={0} max={100} step={1} value={index} onChange={setIndex}/><Slider label="Multiplicador de beneficio" min={.5} max={3} step={.5} value={pt} onChange={setPt}/><Slider label="Multiplicador de stop" min={.5} max={3} step={.5} value={sl} onChange={setSl}/><Slider label="Horizonte en sesiones" min={2} max={15} step={1} value={h} onChange={setH}/></>} readouts={<><Readout label="Resultado" value={selected.label}/><Readout label="Cierre de etiqueta" value={data.date[selected.end]}/><Readout label="Otras etiquetas solapadas" value={String(overlap)}/><Readout label="Beneficio / stop / plazo" value={[count('beneficio'),count('stop'),count('horizonte')].join(' / ')}/></>}>
 <p>AAPL, instantánea Yahoo ajustada retrospectivamente: {data.date[0]} a {data.date[data.date.length-1]}, {data.close.length} sesiones. Señal en cierre {data.date[index]}, entrada hipotética en apertura {data.date[index+1]}. Precios ajustados; no es una versión histórica point-in-time.</p>
 <p>Entrada {num(entry,2)}, barrera superior {num(top,2)}, inferior {num(bottom,2)}; volatilidad diaria previa a la entrada {num(data.vol[index]*100,2)} %. Rango vertical {num(lo,2)} a {num(hi,2)}.</p>
 <svg viewBox="0 0 500 220" style={{width:'100%',maxWidth:650}} role="img" aria-label="Cierres AAPL y barreras de la etiqueta seleccionada">
  <polyline points={data.close.map((v,i)=>X(i)+','+Y(v)).join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth="2"/>
  <line x1={X(index+1)} x2={X(selected.end)} y1={Y(top)} y2={Y(top)} stroke="var(--viz-1)" strokeWidth="3"/>
  <line x1={X(index+1)} x2={X(selected.end)} y1={Y(bottom)} y2={Y(bottom)} stroke="var(--viz-2)" strokeWidth="3"/>
  <circle cx={X(selected.end)} cy={Y(data.close[selected.end])} r="5" fill="var(--viz-3)"/>
 </svg>
 <p>Azul: beneficio; naranja: stop; punto: cierre de etiqueta. El recuento utiliza todas las entradas completas de esta muestra y cambia con horizonte y barreras.</p>
 <p>Detalle de {data.date[begin]} a {data.date[finish]}: las barreras se muestran desde la apertura hasta el cierre de etiqueta; un toque el mismo día se representa con un pequeño marcador.</p>
 <svg viewBox="0 0 500 210" style={{width:'100%',maxWidth:650}} role="img" aria-label="Detalle ampliado de entrada, barreras y cierre">
  <polyline points={slice.map((v,i)=>ZX(begin+i)+','+ZY(v)).join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth="2"/>
  <line x1={ZX(index+1)} x2={Math.max(ZX(index+1)+4,ZX(selected.end))} y1={ZY(top)} y2={ZY(top)} stroke="var(--viz-1)" strokeWidth="4"/>
  <line x1={ZX(index+1)} x2={Math.max(ZX(index+1)+4,ZX(selected.end))} y1={ZY(bottom)} y2={ZY(bottom)} stroke="var(--viz-2)" strokeWidth="4"/>
  <circle cx={ZX(index+1)} cy={ZY(entry)} r="4" fill="var(--ink-2)"/>
  <circle cx={ZX(selected.end)} cy={ZY(data.close[selected.end])} r="5" fill="var(--viz-3)"/>
 </svg>
 </Widget>
}
