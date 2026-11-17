import {useMemo,useState} from 'react';
import {Widget,Select,Toggle,Readout,LineChart} from '@/widgets/kit';
const normal=(x:number,m:number,s:number)=>Math.exp(-.5*((x-m)/s)**2)/(s*Math.sqrt(2*Math.PI));
const betaNorm=24/(1.5*2.5*3.5*4.5*5.5);
export default function LaplaceFit(){
 const [kind,setKind]=useState('gamma'),[transform,setTransform]=useState(false);
 const result=useMemo(()=>{
  const density=(x:number)=>kind==='gamma'?(x>0?x*Math.exp(-x):0):kind==='beta'?(x>0&&x<1?Math.sqrt(x)*(1-x)**4/betaNorm:0):.5*normal(x,-2,.65)+.5*normal(x,2,.65);
  let mode=kind==='gamma'?1:kind==='beta'?1/9:-2,sd=kind==='gamma'?1:kind==='beta'?1/Math.sqrt(.5/(mode*mode)+4/(1-mode)**2):.65;
  const approximation=(x:number)=>{
   if(!transform||kind==='mezcla')return normal(x,mode,sd);
   if(kind==='gamma'){if(x<=0)return 0;return normal(Math.log(x),Math.log(2),1/Math.sqrt(2))/x;}
   if(x<=0||x>=1)return 0;const q=1.5/6.5;return normal(Math.log(x/(1-x)),Math.log(q/(1-q)),1/Math.sqrt(6.5*q*(1-q)))/(x*(1-x));
  };
  const lo=kind==='mezcla'?-5:kind==='beta'?.001:.001,hi=kind==='mezcla'?5:kind==='beta'?.999:8;
  const x=Array.from({length:301},(_,i)=>lo+(hi-lo)*i/300);
  return {truth:x.map(v=>[v,density(v)] as [number,number]),fit:x.map(v=>[v,approximation(v)] as [number,number]),mode,sd};
 },[kind,transform]);
 return <Widget layout="bottom" hint="Compara la aproximación en la coordenada original con la transformación, incluyendo su jacobiano. La mezcla conserva dos modos." onReset={()=>{setKind('gamma');setTransform(false);}} controls={<><Select label="Densidad" value={kind} onChange={setKind} options={[{value:'gamma',label:'Gamma asimétrica'},{value:'beta',label:'Beta cerca de cero'},{value:'mezcla',label:'Mezcla bimodal'}]}/><Toggle label="Transformar soporte" checked={transform} onChange={setTransform}/></>} readouts={<><Readout label="Modo original" value={result.mode.toFixed(3)}/><Readout label="Desviación local original" value={result.sd.toFixed(3)}/></>}>
 <LineChart height={270} x={{label:'parámetro'}} y={{label:'densidad'}} series={[{name:'Densidad exacta',points:result.truth,color:'var(--viz-1)'},{name:transform&&kind!=='mezcla'?'Laplace transformada':'Laplace local',points:result.fit,color:'var(--viz-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Gamma(2, tasa 1), Beta(1.5, 5), o mezcla equiponderada de normales con medias ±2 y desviación 0.65. Se usa log para Gamma y logit para Beta. En la mezcla se muestra una sola aproximación local, incluso con el interruptor activo.</p>
 </Widget>;
}
