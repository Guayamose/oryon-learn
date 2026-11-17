import {useRef,useState,useEffect} from 'react';
import {Widget,Plot,Curve,Slider,Segmented,Button,Readout,num} from '@/widgets/kit';
import {usePlot} from '@/widgets/kit/Plot';
import {initial,advance,values,spectrum} from './ks';
function Heat({rows}:{rows:number[][]}){const {sx,sy}=usePlot();return <g>{rows.flatMap((row,y)=>row.map((v,x)=><rect key={y*64+x} x={sx(x)} y={sy(y+1)} width={sx(x+1)-sx(x)+.2} height={sy(y)-sy(y+1)+.2} fill={v>=-1e-10?'var(--viz-1)':'var(--viz-2)'} opacity={Number(Math.min(1,.12+Math.abs(v)/3).toFixed(4))}/>))}</g>;}
export default function Kuramoto(){
 const v=useRef(initial()),[rows,setRows]=useState<number[][]>([values(v.current)]),[step,setStep]=useState(0),[dealias,setDealias]=useState<'yes'|'no'>('yes'),[running,setRunning]=useState(false),[stride,setStride]=useState(4);
 const advanceOne=()=>{for(let i=0;i<stride;i++)v.current=advance(v.current,dealias==='yes');const u=values(v.current);setRows(r=>[...r.slice(-79),u]);setStep(s=>s+stride);};
 useEffect(()=>{if(!running)return;const id=setInterval(advanceOne,180);return()=>clearInterval(id)},[running,dealias,stride]);
 const reset=()=>{setRunning(false);v.current=initial();setRows([values(v.current)]);setStep(0)};
 const current=rows.at(-1)!;
 return <Widget layout="bottom" hint="Avanza o anima Kuramoto-Sivashinsky; reinicia al cambiar el filtro para comparar desde la misma condición." onReset={()=>{reset();setDealias('yes');setStride(4)}} controls={<><Segmented label="Desaliasing" value={dealias} onChange={v=>{setDealias(v);reset()}} options={[{value:'yes',label:'Dos tercios'},{value:'no',label:'Sin filtro'}]}/><Slider label="Pasos por avance" value={stride} min={1} max={10} step={1} onChange={setStride}/><Button onClick={advanceOne}>Avanzar</Button><Button onClick={()=>setRunning(!running)}>{running?'Pausar':'Animar'}</Button></>} readouts={<><Readout label="Tiempo" value={num(step*.25,2)}/><Readout label="Muestras visibles" value={String(rows.length)}/><Readout label="Media espacial" value={num(current.reduce((a,b)=>a+b,0)/64,5)}/><Readout label="Máximo |u|" value={num(Math.max(...current.map(Math.abs)),4)}/></>}>
 <Plot x={[0,64]} y={[0,rows.length]} height={320} equal={false} axes={false} grid={false} ariaLabel="Historia espacio-tiempo de Kuramoto-Sivashinsky"><Heat rows={rows}/></Plot>
 <Plot x={[0,31]} y={[-14,1]} height={200} equal={false} margin={{left:45,right:12,top:10,bottom:18}} xStep={5} yStep={3} ariaLabel="Espectro de Fourier"><Curve points={spectrum(v.current)} color="var(--viz-1)"/></Plot>
 <p>Azul y naranja muestran signos opuestos; las filas más recientes aparecen arriba. La altura se ajusta al número de muestras visibles, hasta un máximo de 80; cambiar pasos por avance modifica el intervalo temporal entre muestras. El método usa N=64, longitud 32π, Δt=0,25 y ETDRK4; la DFT directa del navegador da la misma discretización que la FFT del laboratorio. El eje vertical del espectro es log₁₀ de la amplitud.</p>
 </Widget>;
}
