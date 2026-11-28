import {useMemo,useState} from 'react';
import {Widget,Slider,Toggle,Readout,LineChart} from '@/widgets/kit';
import {N,C,chol,solve,normal,matvec,points,positions,sensorIndices} from './lib';
const priorL=chol(C),z1=normal(11,N),z2=normal(27,N),noiseZ=normal(71,6),sampleNoise1=normal(19,6),sampleNoise2=normal(37,6);
const truth=positions.map(t=>Math.sin(2*Math.PI*t)+.4*Math.cos(4*Math.PI*t));
/** Condicionamiento gaussiano exacto con sensores puntuales y muestras condicionadas. */
export default function PosteriorField({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [selected,setSelected]=useState([true,false,true,true,false,true]),[noise,setNoise]=useState(.2);
 const result=useMemo(()=>{
  const inds=sensorIndices.filter((_,i)=>selected[i]), ids=selected.flatMap((v,i)=>v?[i]:[]);
  const K=inds.map(i=>inds.map(j=>C[i][j]+(i===j?noise*noise:0))),L=chol(K);
  const y=inds.map((i,j)=>truth[i]+noise*noiseZ[ids[j]]);
  const weights=solve(L,y),mean=positions.map((_,i)=>inds.reduce((sum,j,k)=>sum+C[i][j]*weights[k],0));
  const sd=positions.map((_,i)=>{const column=inds.map(j=>C[j][i]),v=solve(L,column);return Math.sqrt(Math.max(0,C[i][i]-column.reduce((sum,c,k)=>sum+c*v[k],0)));});
  const draw=(z:number[],eps:number[])=>{const x=matvec(priorL,z),innovation=inds.map((j,k)=>y[k]-x[j]-noise*eps[ids[k]]),w=solve(L,innovation);return x.map((v,i)=>v+inds.reduce((sum,j,k)=>sum+C[i][j]*w[k],0));};
  return {mean,sd,a:draw(z1,sampleNoise1),b:draw(z2,sampleNoise2),inds};
 },[selected.join(','),noise]);
 const band=positions.map((x,i)=>[x,result.mean[i]-1.95996398454*result.sd[i],result.mean[i]+1.95996398454*result.sd[i]] as [number,number,number]);
 return <Widget layout="bottom" hint={en?'Activate sensors and change noise. Bands are 95% marginal intervals, not a simultaneous band over the whole field.':'Activa sensores y cambia el ruido. Las bandas son intervalos marginales del 95 %, no una banda simultánea sobre todo el campo.'} onReset={()=>{setSelected([true,false,true,true,false,true]);setNoise(.2);}} controls={<><Slider label={en?'Noise deviation':'Desviación del ruido'} value={noise} min={.05} max={.8} step={.05} onChange={setNoise}/><div style={{display:'flex',flexWrap:'wrap',gap:'.5rem 1rem'}}>{sensorIndices.map((index,i)=><Toggle key={index} label={'Sensor '+positions[index].toFixed(2)} checked={selected[i]} onChange={v=>setSelected(old=>old.map((x,j)=>j===i?v:x))}/>)}</div></>} readouts={<><Readout label={en?'Sensors':'Sensores'} value={String(result.inds.length)}/><Readout label={en?'Mean posterior deviation':'Desviación posterior media'} value={(result.sd.reduce((a,b)=>a+b,0)/N).toFixed(3)}/></>}>
 <LineChart height={300} x={{label:en?'position':'posición'}} series={[{name:en?'Mean and 95% marginal':'Media y 95 % marginal',points:points(result.mean),band,color:'var(--viz-1)'},{name:en?'Sample 1':'Muestra 1',points:points(result.a),color:'var(--viz-5)'},{name:en?'Sample 2':'Muestra 2',points:points(result.b),color:'var(--viz-2)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Matérn 3/2 Gaussian prior with variance one and scale 0.18. Synthetic sensor data are generated from a known function and fixed-seed noise; the exact linear-Gaussian posterior is shown.':'Prior gaussiano Matérn 3/2 con varianza uno y escala 0.18. Datos sintéticos en sensores, generados desde una función conocida y ruido con semilla fija; se muestra la posterior lineal gaussiana exacta.'}</p>
 </Widget>;
}
