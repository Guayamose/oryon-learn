import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {track1} from './lib';
export default function Tracking1D(){
 const [q,setQ]=useState(.01),[r,setR]=useState(.42),v=useMemo(()=>track1(q,r),[q,r]);
 const band=v.mean.map((m,i)=>[i+1,m-1.96*v.sd[i],m+1.96*v.sd[i]] as [number,number,number]);
 const points=(a:number[])=>a.map((x,i)=>[i+1,x] as [number,number]);
 return <Widget layout="bottom" hint="Cambia las varianzas de proceso y de medida; el movimiento y las observaciones sintéticas permanecen fijos." onReset={()=>{setQ(.01);setR(.42);}} controls={<><Slider label="Varianza de proceso Q" min={.001} max={.3} step={.001} value={q} format={x=>x.toFixed(3)} onChange={setQ}/><Slider label="Varianza de medida R" min={.05} max={2} step={.01} value={r} onChange={setR}/></>} readouts={<><Readout label="Q/R" value={(q/r).toFixed(3)}/><Readout label="Desviación final" value={v.sd.at(-1)!.toFixed(3)}/></>}>
 <LineChart height={270} x={{label:'tiempo'}} y={{label:'posición'}} series={[{name:'Posición verdadera',points:points(v.truth),color:'var(--viz-3)'},{name:'Medidas',points:points(v.obs),color:'var(--ink-3)'},{name:'Filtro ±1.96 σ',points:points(v.mean),band,color:'var(--viz-1)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Movimiento sintético por tramos con giros y ruido de medida de desviación 0.65, semilla 91. El filtro supone un paseo aleatorio; la banda es condicional a Q y R elegidos, no una garantía de cobertura si el modelo es incorrecto.</p>
 </Widget>;
}
