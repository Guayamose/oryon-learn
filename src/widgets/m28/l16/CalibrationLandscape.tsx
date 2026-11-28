import type { Locale } from '@/lib/i18n';
import {useMemo,useState,useCallback} from 'react';
import {Widget,Slider,Readout,Legend,useThemeTokens} from '@/widgets/kit';
import {Scene3D,Surface,Label3D,Points3D} from '@/widgets/kit/Scene3D';
import {base,cosPrice} from './math';
const strikes=[85,100,115],times=[.5,1,2], quotes=times.flatMap(T=>strikes.map(K=>cosPrice(100,K,.03,T,base,128,10)));
export default function CalibrationLandscape({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [kappa,setKappa]=useState(1.5),[theta,setTheta]=useState(.04),theme=useThemeTokens();
 const loss=useCallback((k:number,t:number)=>{const p={...base,kappa:k,theta:t};let sum=0,i=0;for(const T of times)for(const K of strikes){const d=cosPrice(100,K,.03,T,p,96,10)-quotes[i++];sum+=d*d;}return Math.sqrt(sum/quotes.length);},[]);
 const mesh=useMemo(()=>Array.from({length:21},(_,i)=>Array.from({length:21},(_,j)=>loss(.5+i*.1,.02+j*.003))),[loss]);
 const surface=useCallback((x:number,y:number)=>{const i=Math.max(0,Math.min(20,(x+1)*10)),j=Math.max(0,Math.min(20,(y+1)*10)),i0=Math.floor(i),j0=Math.floor(j),i1=Math.min(i0+1,20),j1=Math.min(j0+1,20),a=i-i0,b=j-j0;return Math.min(2,((1-a)*(1-b)*mesh[i0][j0]+a*(1-b)*mesh[i1][j0]+(1-a)*b*mesh[i0][j1]+a*b*mesh[i1][j1])*.8);},[mesh]);
 const x=kappa-1.5,y=(theta-.05)/.03;
 return <Widget locale={locale} layout="bottom" hint={en ? "RMSE over nine synthetic prices, with v₀, ξ, and ρ fixed at their generating values. The surface shows a slice of an inverse problem. Establishing global identification would require considering the remaining parameters." : "RMSE de nueve precios sintéticos, con v₀, ξ y ρ fijados al valor generador. El paisaje es una proyección de un problema inverso, no demuestra identificación global."} onReset={()=>{setKappa(1.5);setTheta(.04);}} controls={<><Slider label="κ" value={kappa} min={.5} max={2.5} step={.1} onChange={setKappa}/><Slider label="θ" value={theta} min={.02} max={.08} step={.003} onChange={setTheta}/></>} readouts={<Readout label={en ? "Price RMSE at the selected point" : "RMSE en precio en el punto seleccionado"} value={loss(kappa,theta).toFixed(4)}/>}><Legend items={[{label:(en ? "Height: price RMSE, capped at 2.5" : "Altura: RMSE de precios, saturada en 2.5"),color:'var(--viz-1)',kind:'line'}]}/><Scene3D height={330} camera={[4,-6,4]} extent={2} axes={false} grid={false} ariaLabel={en ? "Calibration error surface" : "Paisaje del error de calibración"}><Surface f={surface} x={[-1,1]} y={[-1,1]} resolution={30}/><Points3D points={[[x,y,surface(x,y)+.04]]} color={theme.viz[7]} size={.08}/><Label3D at={[1.2,-1,0]} text="κ →"/><Label3D at={[-1,1.2,0]} text="θ →"/></Scene3D></Widget>;
}
