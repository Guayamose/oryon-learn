import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Legend, Slider, Readout, num } from '@/widgets/kit';

/** Compara Euler con rebote al final del paso y vuelo exacto con evento. */
export default function BouncingBall({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [h,setH]=useState(.5), [e,setE]=useState(.7), [bisect,setBisect]=useState(0);
  const {exact, coarse, impacts} = useMemo(() => {
    const exact: [number,number][] = [], impacts: [number,number][] = [];
    let start=0, height=1, velocity=0;
    while(start < 6 && impacts.length < 16) {
      const flight=velocity+Math.sqrt(velocity*velocity+2*height);
      const end=Math.min(6,start+flight);
      const count=Math.max(1,Math.ceil((end-start)/.03));
      for(let i=0;i<=count;i++){const t=start+(end-start)*i/count, dt=t-start;exact.push([t,Math.max(0,height+velocity*dt-dt*dt/2)]);}
      if(start+flight>=6 || flight<.001) break;
      impacts.push([start+flight,0]);
      velocity=e*(flight-velocity); height=0; start+=flight;
    }
    if(impacts.length >= 16 || (start < 6 && exact[exact.length-1]?.[0] < 6)) exact.push([6,0]);
    let y=1,v=0; const coarse: [number,number][]=[[0,y]];
    for(let t=h;t<=6+1e-9;t+=h){y+=h*v;v-=h;if(y<0 && v<0)v=-e*v;coarse.push([t,y]);}
    return {exact,coarse,impacts};
  },[h,e]);
  let a=Math.floor(Math.sqrt(2)/h)*h, b=a+h;
  for(let k=0;k<bisect;k++){const m=(a+b)/2;if(1-m*m/2>0)a=m;else b=m;}
  return <Widget layout="bottom" hint={en ? 'Change step and restitution; advance bisection of the first impact on the exact interpolant.' : 'Cambia paso y restitución; avanza la bisección del primer impacto sobre el interpolante exacto.'} onReset={()=>{setH(.5);setE(.7);setBisect(0);}}
    controls={<><Slider label={en ? 'Step $h$' : 'Paso $h$'} value={h} min={.1} max={.8} step={.1} onChange={setH}/><Slider label={en ? 'Restitution $e$' : 'Restitución $e$'} value={e} min={.4} max={.9} step={.1} onChange={setE}/><Slider label={en ? 'Bisection steps' : 'Pasos de bisección'} value={bisect} min={0} max={8} step={1} onChange={setBisect}/></>}
    readouts={<><Readout label={en ? 'Exact impacts shown' : 'Impactos exactos mostrados'} value={String(impacts.length)}/><Readout label={en ? 'First root interval' : 'Intervalo de la primera raíz'} value={en ? `${num(a,4)} to ${num(b,4)}` : `${num(a,4)} a ${num(b,4)}`}/></> }>
    <Legend items={[{label:en ? 'Exact flight and event' : 'Vuelo y evento exactos',color:'var(--viz-1)',kind:'line'},{label:en ? 'Euler, bounce at step end' : 'Euler, rebote al final del paso',color:'var(--viz-2)',kind:'dash'},{label:en ? 'Bisection interval' : 'Intervalo de bisección',color:'var(--viz-7)',kind:'line'}]}/>
    <Plot x={[-.3,6]} y={[-1,1.3]} equal={false} height={260} xLabel={en ? 'time' : 'tiempo'} yLabel={en ? 'height' : 'altura'} ariaLabel={en ? 'Ball height with and without event' : 'Altura de la pelota con y sin evento'}>
      <Curve points={exact} color="var(--viz-1)" width={2.5}/><Curve points={coarse} color="var(--viz-2)" width={2} dashed/>
      <Segment from={[a,-.22]} to={[b,-.22]} color="var(--viz-7)" width={4}/><PointMark at={[(a+b)/2,-.22]} color="var(--viz-7)" r={4}/>
      {impacts.map((p,i)=><PointMark key={i} at={p} color="var(--viz-1)" r={4}/>)}
    </Plot>
  </Widget>;
}
