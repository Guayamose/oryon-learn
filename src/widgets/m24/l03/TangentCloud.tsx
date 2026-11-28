import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, ScatterPlot, rng, num, r2 } from '@/widgets/kit';

/** Muestra la diferencia entre ruido en el álgebra de SE(2) y ruido en coordenadas. */
export default function TangentCloud({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [sigma,setSigma]=useState(0.5);
  const points=useMemo(()=>{
    const g=rng(21), out:{x:number;y:number;group:number}[]=[];
    for(let i=0;i<160;i++){
      const vx=2+g.normal(0,0.1),vy=g.normal(0,0.1),theta=g.normal(0,sigma);
      const A=Math.abs(theta)<1e-8?1:Math.sin(theta)/theta, B=Math.abs(theta)<1e-8?0:(1-Math.cos(theta))/theta;
      out.push({x:r2(A*vx-B*vy),y:r2(B*vx+A*vy),group:0});
      out.push({x:r2(vx),y:r2(vy),group:1});
    }
    return out;
  },[sigma]);
  return <Widget layout="bottom" hint={english ? 'Increase angular uncertainty: the exponential couples rotation and translation. The Cartesian cloud uses the same v without transforming translation.' : 'Aumenta la incertidumbre angular: el exponencial acopla giro y traslación. La nube cartesiana usa los mismos v y no transforma la traslación.'} onReset={()=>setSigma(0.5)}
    controls={<Slider label={english ? 'Angular deviation (rad)' : 'Desviación angular (rad)'} value={sigma} min={0} max={1.5} step={0.05} onChange={setSigma}/>} readouts={<Readout label={english ? 'Angular deviation' : 'Desviación angular'} value={num(sigma,2)}/> }>
    <ScatterPlot points={points} groups={[(english ? 'SE(2) exponential' : 'Exponencial SE(2)'),(english ? 'Direct coordinates' : 'Coordenadas directas')]} x={{label:'x',domain:[-1,3]}} y={{label:'y',domain:[-3,3]}} height={300}/>
  </Widget>;
}
