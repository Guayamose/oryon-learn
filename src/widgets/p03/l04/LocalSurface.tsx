import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, num, useNarrow, useThemeTokens, type Vec2 } from '@/widgets/kit';
import { Scene3D, Surface } from '@/widgets/kit/Scene3D';
import type { Locale } from '@/lib/i18n';

/** Superpone una SSVI sin arbitraje y la volatilidad local analítica que induce. */
export default function LocalSurface({ locale = 'es' }: { locale?: Locale }) {
  const english=locale==='en';
  const [rho,setRho]=useState(-.5); const tokens=useThemeTokens(); const narrow=useNarrow();
  const compute=useMemo(()=> (k:number,T:number) => {
    const theta=.04*T, phi=2/(1+theta), dphi=-2/(1+theta)**2, z=phi*k;
    const R=Math.sqrt((z+rho)**2+1-rho*rho), q=rho+(z+rho)/R;
    const w=theta*(1+rho*z+R)/2, wk=theta*phi*q/2, wkk=theta*phi*phi*(1-rho*rho)/(2*R**3);
    const wt=.04*((1+rho*z+R)/2+theta*q*k*dphi/2);
    const g=(1-k*wk/(2*w))**2-wk*wk*(1/w+.25)/4+wkk/2;
    return {iv:Math.sqrt(w/T),local:Math.sqrt(wt/g)};
  },[rho]);
  const implied=useMemo(()=> (x:number,y:number)=>5*compute(x/4,.55+.225*y).iv,[compute]);
  const local=useMemo(()=> (x:number,y:number)=>5*compute(x/4,.55+.225*y).local,[compute]);
  const lines=useMemo(()=>{
    const iv:Vec2[]=[],loc:Vec2[]=[];
    for(let i=0;i<=120;i++){const k=-.5+i/120;const v=compute(k,.1);iv.push([k,v.iv]);loc.push([k,v.local]);}
    const h=.0001,p=compute(h,.1),m=compute(-h,.1);
    return {iv,loc,ivSlope:(p.iv-m.iv)/(2*h),localSlope:(p.local-m.local)/(2*h)};
  },[compute]);
  return <Widget layout="bottom" hint={english?'Rotate the scene and change ρ. The lower slice uses T = 0.1: near k = 0 compare measured slopes, not only heights.':'Gira la escena y cambia ρ. El corte inferior usa T = 0.1: cerca de k = 0 compara las pendientes medidas, no solo alturas.'} onReset={()=>setRho(-.5)}
    controls={<Slider label={english?'Skew ρ':'Asimetría ρ'} min={-.8} max={.8} step={.05} value={rho} onChange={setRho} format={v=>num(v,2)}/>}
    readouts={<><Readout label={english?'ATM implied slope':'Pendiente implícita ATM'} value={num(lines.ivSlope,4)}/><Readout label={english?'ATM local slope':'Pendiente local ATM'} value={num(lines.localSlope,4)}/></>}>
    <Legend items={[{label:english?'Implied (solid slice)':'Implícita (corte continuo)',color:'var(--viz-1)',kind:'line'},{label:english?'Local (dashed slice)':'Local (corte discontinuo)',color:'var(--viz-8)',kind:'dash'}]}/>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',padding:'0.4rem'}}>{english?'Scene: x = 4k, y = (T − 0.55)/0.225, height = 5 × volatility.':'Escena: x = 4k, y = (T − 0.55)/0.225, altura = 5 × volatilidad.'}</div>
    <Scene3D height={narrow?300:380} extent={2} camera={narrow?[6,-8,6]:[6,-8,5]} axisLabels={false} ariaLabel={english?'Implied and local volatility surfaces':'Superficies de volatilidad implícita y local'}>
      <Surface f={implied} x={[-2,2]} y={[-2,2]} resolution={36} colors={[tokens.viz[0],tokens.viz[0]]} opacity={.62}/>
      <Surface f={local} x={[-2,2]} y={[-2,2]} resolution={36} colors={[tokens.viz[7],tokens.viz[7]]} wireframe/>
    </Scene3D>
    <strong>{english?'Slice for T = 0.1':'Corte para T = 0.1'}</strong>
    <Plot x={[-.5,.5]} y={[.08,.36]} equal={false} height={210} xLabel="k" yLabel={english?'volatility':'volatilidad'} ariaLabel={english?'Local and implied volatility slice':'Corte de volatilidad local e implícita'}>
      <Curve points={lines.iv} color="var(--viz-1)"/><Curve points={lines.loc} color="var(--viz-8)" dashed/>
    </Plot>
  </Widget>;
}
