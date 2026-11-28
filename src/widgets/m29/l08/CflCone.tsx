import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Segment, LineChart, Slider, Readout, num } from '@/widgets/kit';

/** Relaciona la característica física con la dependencia del stencil upwind. */
export default function CflCone({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [nu,setNu]=useState(.7);
  const points=useMemo(()=>{
    let u:number[]=Array.from({length:60},(_,i)=>i>=15&&i<25?1:0);
    for(let k=0;k<20;k++)u=u.map((v,i)=>v-nu*(v-u[(i+59)%60]));
    return u.map((v,i)=>[i,v] as [number,number]);
  },[nu]);
  const peak=Math.max(...points.map(p=>Math.abs(p[1])));
  return <Widget layout="bottom" hint={en?'Increase ν: the characteristic leaves the cone and the same scheme loses stability.':'Aumenta ν: la característica abandona el cono y el mismo esquema pierde estabilidad.'} onReset={()=>setNu(.7)}
    controls={<Slider label="Courant $\nu$" value={nu} min={.1} max={1.4} step={.1} onChange={setNu}/>}
    readouts={<Readout label={en?'Maximum absolute value after 20 steps':'Máximo absoluto tras 20 pasos'} value={num(peak,3)} />}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 20rem),1fr))',gap:'1rem',minWidth:0}}>
      <div style={{minWidth:0}}><Plot x={[-1.6,1.6]} y={[-.1,1.1]} equal={false} height={220} xLabel={en?'initial position':'posición inicial'} yLabel={en?'time':'tiempo'} ariaLabel={en?'Dependence cone and characteristic':'Cono de dependencia y característica'}>
        <Polygon points={[[-1,0],[1,0],[0,1]]} fill="var(--viz-1)" fillOpacity={.12} stroke="var(--viz-1)" />
        <Segment from={[0,1]} to={[-nu,0]} color="var(--viz-8)" width={3}/>
      </Plot><p>{en?'Blue: three-point stencil dependence; red: characteristic.':'Azul: dependencia de un stencil de tres puntos; rojo: característica.'}</p></div>
      <div style={{minWidth:0}}><LineChart series={[{name:en?'Periodic upwind':'Upwind periódico',points,color:'var(--viz-1)'}]} x={{label:en?'cell':'celda'}} y={{label:en?'value':'valor'}} height={220}/></div>
    </div>
  </Widget>;
}
