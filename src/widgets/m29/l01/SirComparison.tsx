import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Legend, Slider, Segmented, Readout, rng, num } from '@/widgets/kit';

/** SIR por saltos exactos y EDO integradas con RK4, con semilla fija. */
export default function SirComparison({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [N, setN] = useState(100);
  const [r, setR] = useState(2);
  const [initial, setInitial] = useState<'one'|'fraction'>('one');
  const {series, extinct} = useMemo(() => {
    const random = rng(471); const h = 0.05; const end = 12;
    const i0 = initial === 'one' ? 1 : Math.max(1, Math.round(0.05*N));
    const deriv = ([s,i]: number[]) => [-r*s*i, r*s*i-i];
    let y = [(N-i0)/N, i0/N]; const det = [{x:0,y:y[1]}];
    for(let k=1;k<=end/h;k++) {
      const k1=deriv(y), k2=deriv(y.map((v,j)=>v+h*k1[j]/2)), k3=deriv(y.map((v,j)=>v+h*k2[j]/2)), k4=deriv(y.map((v,j)=>v+h*k3[j]));
      y=y.map((v,j)=>v+h*(k1[j]+2*k2[j]+2*k3[j]+k4[j])/6); det.push({x:k*h,y:y[1]});
    }
    let early=0;
    const paths = Array.from({length: 24}, (_,j) => {
      let s=N-i0, i=i0, t=0; const points=[{x:0,y:i/N}];
      while(i>0 && t<end) {
        const infection=r*s*i/N, recovery=i, rate=infection+recovery;
        const next=t-Math.log(Math.max(random.uniform(), 1e-12))/rate;
        if(next>end) break;
        points.push({x:next,y:i/N}); t=next;
        if(random.uniform()*rate<infection) {s--;i++;} else i--;
        points.push({x:t,y:i/N});
      }
      if(s===N-i0 && i===0) early++;
      points.push({x:end,y:i/N});
      return {name:`Trayectoria ${j+1}`,points,color:'var(--viz-2)'};
    });
    return {series:[...paths,{name:'EDO',points:det,color:'var(--viz-1)'}],extinct:early};
  },[N,r,initial]);
  const i0 = initial === 'one' ? 1 : Math.max(1, Math.round(0.05*N));
  const ymax = Math.min(1, Math.max(0.1, Math.ceil(Math.max(...series.flatMap(s => s.points.map(p => p.y))) * 11) / 10));
  return <Widget layout="bottom" hint={en?'Change N, R₀ and the initial state. Each calculation uses the same seed.':'Cambia N, R₀ y el estado inicial. Cada cálculo usa la misma semilla.'} onReset={() => {setN(100);setR(2);setInitial('one');}}
    controls={<><Slider label={en?'Population $N$':'Población $N$'} value={N} min={20} max={1000} step={20} onChange={setN}/><Slider label={en?'Reproduction number $R_0$':'Número reproductivo $R_0$'} value={r} min={0.5} max={4} step={0.1} onChange={setR}/><Segmented label={en?'Initial state':'Estado inicial'} value={initial} onChange={setInitial} options={[{value:'one',label:en?'One infected':'Un infectado'},{value:'fraction',label:en?'5% infected':'5% infectado'}]} /></>}
    readouts={<><Readout label={en?'No secondary infections':'Sin infecciones secundarias'} value={`${extinct}/24`} /><Readout label={en?'Initial infected fraction':'Fracción infectada inicial'} value={num(i0/N, 3)} /></>}>
    <Legend items={[{label:en?'24 jump trajectories':'24 trayectorias de saltos',color:'var(--viz-2)',kind:'line'},{label:en?'ODE':'EDO',color:'var(--viz-1)',kind:'line'}]} />
    <Plot x={[-0.7,12]} y={[-ymax*0.04,ymax]} equal={false} height={280} xLabel={en?'time τ':'tiempo τ'} yLabel={en?'infected fraction':'fracción infectada'} ariaLabel={en?'SIR trajectories and deterministic solution':'Trayectorias SIR y solución determinista'}>
      {series.map((s,j) => <Curve key={j} points={s.points.map(p => [p.x,p.y] as [number,number])} color={s.color} width={j === 24 ? 2.5 : 1} opacity={j === 24 ? 1 : 0.38} />)}
    </Plot>
  </Widget>;
}
