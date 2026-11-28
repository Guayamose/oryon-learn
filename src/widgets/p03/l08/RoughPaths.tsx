import { useMemo,useState } from 'react';
import { Widget,Slider,Readout,Plot,Curve,num,rng,type Vec2 } from '@/widgets/kit';
import type {Locale} from '@/lib/i18n';

/** Trayectoria fBm exacta en una rejilla pequeña y exponente teórico de skew. */
export default function RoughPaths({locale='es'}:{locale?:Locale}){
 const english=locale==='en';
 const [H,setH]=useState(.1);
 const data=useMemo(()=>{
  const n=64, L=Array.from({length:n},()=>Array<number>(n).fill(0)), gen=rng(13), z=Array.from({length:n},()=>gen.normal());
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
   const t=(i+1)/n,s=(j+1)/n;let x=.5*(t**(2*H)+s**(2*H)-Math.abs(t-s)**(2*H));
   for(let k=0;k<j;k++)x-=L[i][k]*L[j][k];
   L[i][j]=i===j?Math.sqrt(Math.max(x,0)):x/L[j][j];
  }
  const path:Vec2[]=[[0,1]];
  for(let i=0;i<n;i++){let w=0;for(let j=0;j<=i;j++)w+=L[i][j]*z[j];const t=(i+1)/n;path.push([t,Math.exp(.8*w-.32*t**(2*H))]);}
  const vals=path.map(p=>p[1]),lo=Math.min(...vals),hi=Math.max(...vals),pad=Math.max(.1,(hi-lo)*.1);
  const slope=H-.5,skew:Vec2[]=Array.from({length:81},(_,i)=>{const logT=-4+i/20;return [logT,slope*logT]});
  return {path,skew,domain:[Math.max(0,lo-pad),hi+pad] as [number,number],slope};
 },[H]);
 return <Widget layout="bottom" hint={english?'Change H with the same underlying normals. Above is lognormal volatility driven by fBm on a small grid; below is the normalized asymptotic law, not a fit to data.':'Cambia H con las mismas normales de base. Arriba se dibuja una volatilidad lognormal impulsada por fBm en una rejilla pequeña; abajo, la ley asintótica normalizada, no un ajuste a datos.'} onReset={()=>setH(.1)}
  controls={<Slider label="Hurst H" min={.05} max={.45} step={.05} value={H} onChange={setH} format={v=>num(v,2)}/>}
  readouts={<Readout label={english?'Theoretical exponent H − 1/2':'Exponente teórico H − 1/2'} value={num(data.slope,2)}/> }>
  <strong>{english?'Illustrative normalized volatility':'Volatilidad ilustrativa, normalizada'}</strong>
  <Plot x={[0,1]} y={data.domain} equal={false} height={210} margin={{left:45,bottom:30}} xLabel={english?'time':'tiempo'} yLabel={english?'volatility':'volatilidad'} ariaLabel={english?'Fractional volatility path':'Trayectoria de volatilidad fraccionaria'}><Curve points={data.path}/></Plot>
  <div style={{marginTop:'1.2rem'}}><strong>{english?'Asymptotic relative skew scaling':'Escalado relativo asintótico del skew'}</strong></div>
  <Plot x={[-4,0]} y={[0,2]} equal={false} height={210} margin={{left:45,right:78,bottom:30}} xLabel="log T" yLabel={english?'log ratio':'log razón'} ariaLabel={english?'Skew exponent':'Exponente de la asimetría'}><Curve points={data.skew}/></Plot>
 </Widget>;
}
