import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Draggable, Readout, Select, Toggle, useNarrow, rng, num } from '@/widgets/kit';

type Datum = { x:number; y:number; included:boolean };
const initial = [1,0,1,1,0,1,0,0].map((y,x) => ({x,y,included:true}));

function fit(data: Datum[]): [number,number] | null {
  if (data.length < 3 || data.every(d => d.y === data[0].y)) return null;
  const positive=data.filter(d=>d.y===1).map(d=>d.x), negative=data.filter(d=>d.y===0).map(d=>d.x);
  if (Math.max(...positive)<=Math.min(...negative) || Math.max(...negative)<=Math.min(...positive)) return null;
  let a=0, b=0;
  for (let step=0; step<80; step++) {
    let g0=0,g1=0,h00=0,h01=0,h11=0;
    for (const d of data) {
      const z=Math.max(-30,Math.min(30,a+b*d.x)), p=1/(1+Math.exp(-z)), w=p*(1-p);
      g0+=d.y-p; g1+=d.x*(d.y-p); h00+=w; h01+=d.x*w; h11+=d.x*d.x*w;
    }
    const determinant=h00*h11-h01*h01;
    if (determinant<1e-9) return null;
    let da=(h11*g0-h01*g1)/determinant, db=(h00*g1-h01*g0)/determinant;
    const scale=Math.max(1,Math.abs(da)/2,Math.abs(db)/2); da/=scale; db/=scale;
    a+=da; b+=db;
    if (Math.max(Math.abs(da),Math.abs(db))<1e-7) return Math.abs(b)<1e-9 ? null : [a,b];
    if (Math.abs(a)>50 || Math.abs(b)>50) return null;
  }
  return null;
}

/** Ajuste logístico y bootstrap de tareas sobre un ejemplo sintético explícito. */
export default function HorizonFit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [data,setData]=useState<Datum[]>(initial);
  const [selected,setSelected]=useState('0');
  const narrow=useNarrow();
  const result=useMemo(() => {
    const sample=data.filter(d=>d.included), coeff=fit(sample), random=rng(28), horizons:number[]=[];
    for(let i=0;i<200 && sample.length;i++) {
      const boot=sample.map(()=>sample[Math.floor(random.uniform()*sample.length)]);
      const c=fit(boot);
      if(c && c[1]<0) {
        const logH=-c[0]/c[1];
        if(Number.isFinite(logH) && Math.abs(logH)<100) horizons.push(logH);
      }
    }
    horizons.sort((x,y)=>x-y);
    const interval=horizons.length>=20 ? [horizons[Math.floor(.025*(horizons.length-1))],horizons[Math.floor(.975*(horizons.length-1))]] : null;
    return {coeff,interval,kept:horizons.length};
  },[data]);
  const logH=result.coeff && result.coeff[1]<0 ? -result.coeff[0]/result.coeff[1] : null;
  const shown=(x:number) => x>30 ? '> 10⁹' : x<Math.log2(0.01) ? '< 0.01' : num(2**x,2);
  const curve = result.coeff ? Array.from({length:81},(_,i)=>{
    const x=i*7/80; return [x,1/(1+Math.exp(-(result.coeff![0]+result.coeff![1]*x)))] as [number,number];
  }) : [];
  const chosen=Number(selected), item=data[chosen];
  const update=(index:number, patch:Partial<Datum>)=>setData(old=>old.map((d,i)=>i===index?{...d,...patch}:d));
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag a point or choose a task and change its outcome or inclusion. The initial set is synthetic." : "Arrastra un punto o elige una tarea y cambia su resultado o inclusión. El conjunto inicial es sintético."}
    onReset={()=>{setData(initial);setSelected('0');}}
    controls={<><Select label={en ? "Task" : "Tarea"} value={selected} onChange={setSelected} options={data.map((d,i)=>({value:String(i),label:`${en ? "Task" : "Tarea"} ${i+1}: ${shown(d.x)} min`}))}/>
      <Toggle label={en ? "Include task" : "Incluir tarea"} checked={item.included} onChange={v=>update(chosen,{included:v})}/>
      <Toggle label={en ? "Success" : "Éxito"} checked={item.y===1} onChange={v=>update(chosen,{y:v?1:0})}/></>}
    readouts={<><Readout label={en ? "50% horizon (min)" : "Horizonte al 50 % (min)"} value={logH===null ? (en ? 'not estimable' : 'no estimable') : shown(logH)}/>
      <Readout label={en ? "95% conditional bootstrap" : "Bootstrap condicional 95 %"} value={result.interval ? `${shown(result.interval[0])} ${en ? "to" : "a"} ${shown(result.interval[1])}` : (en ? 'not estimable' : 'no estimable')}/>
      <Readout label={en ? "Retained decreasing fits" : "Ajustes decrecientes conservados"} value={`${result.kept} / 200`}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}>
      <Plot x={[-.3,7.3]} y={[-.15,1.15]} equal={false} height={240} grid="major" xStep={narrow?2:1} yStep={0.5} margin={{left:35,bottom:25,right:15,top:15}} xLabel={en ? "log₂ minutes" : "log₂ minutos"} yLabel={en ? "success" : "éxito"} ariaLabel={en ? "Synthetic results and logistic fit" : "Resultados sintéticos y ajuste logístico"}>
        {curve.length>0 && <Curve points={curve} color="var(--viz-1)" width={2}/>}
        {result.interval && result.interval[1] >= 0 && result.interval[0] <= 7 &&
          <Curve points={[[Math.max(0,result.interval[0]),0.14],[Math.min(7,result.interval[1]),0.14]]} color="var(--viz-3)" width={5}/>}
        {data.map((d,i)=>d.included && <Draggable key={i} value={[d.x,d.y]} onChange={p=>update(i,{x:Math.max(0,Math.min(7,Math.round(p[0]*10)/10)),y:p[1]>=0.5?1:0})} color="var(--viz-2)" r={6} name={`${en ? "task" : "tarea"} ${i+1}`}/>)}
      </Plot>
      <p>{en ? "The lower band shows the horizon interval, clipped to the visible axis. It discards resamples without a finite fit or with non-decreasing slope; the discarded proportion signals instability. The horizon may lie outside the observed range." : "La banda inferior representa el intervalo del horizonte, recortado al eje visible. Descarta remuestras sin ajuste finito o con pendiente no decreciente; la proporción descartada es una señal de inestabilidad. El horizonte puede quedar fuera del rango observado."}</p>
    </div>
  </Widget>;
}
