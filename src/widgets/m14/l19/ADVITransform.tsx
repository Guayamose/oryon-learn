import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,Plot,FunctionGraph,HeatmapImage,Polygon,Segmented,Slider,Readout,Legend,useThemeTokens,num } from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';

type Domain='positive'|'simplex'; type Form='correct'|'naive';
const normal=(u:number,mu:number,s:number)=>Math.exp(-.5*((u-mu)/s)**2)/(s*Math.sqrt(2*Math.PI));
/** Cambio de variables de una normal a una variable positiva o a un simplex de tres partes. */
export default function ADVITransform({ locale: localeOverride }: { locale?: Locale } = {}){
  const en=useWidgetLocale(localeOverride)==='en';
  const [domain,setDomain]=useState<Domain>('positive');
  const [form,setForm]=useState<Form>('correct');
  const [mu,setMu]=useState(0);
  const [sd,setSd]=useState(.8);
  const tokens=useThemeTokens();
  const positive=(x:number,correct:boolean)=>x<=0?0:normal(Math.log(x),mu,sd)/(correct?x:1);
  const simplex=useMemo(()=> (a:number,b:number)=>{
    const c=1-a-b;if(a<=0||b<=0||c<=0)return -Infinity;
    const u=Math.log(a/c),v=Math.log(b/c);
    const logq=-Math.log(2*Math.PI*sd*sd)-.5*(((u-mu)/sd)**2+(v/sd)**2);
    return logq-(form==='correct'?Math.log(a*b*c):0);
  },[mu,sd,form]);
  const color=useMemo(()=> (v:number)=>!Number.isFinite(v)?tokens.surface:tokens.seq[Math.max(0,Math.min(6,Math.floor((Math.max(-8,Math.min(4,v))+8)/12*6)))],[tokens]);
  const mass=useMemo(()=>{
    let sum=0;
    if(domain==='positive'){const n=800,dx=7/n;for(let i=0;i<n;i++)sum+=positive((i+.5)*dx,form==='correct')*dx;return sum;}
    const n=120;for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){const a=(i+.5)/n,b=(j+.5)/n;if(a+b<1)sum+=Math.exp(simplex(a,b))/(n*n);}return sum;
  },[domain,form,mu,sd,simplex]);
  return <Widget locale={localeOverride} hint={en?'Change domain and correction; numerical mass shows what is lost when the Jacobian is omitted.':'Cambia el dominio y la corrección; la masa numérica muestra qué se pierde al olvidar el jacobiano.'} onReset={()=>{setDomain('positive');setForm('correct');setMu(0);setSd(.8);}}
    controls={<><Segmented label={en?'Domain':'Dominio'} value={domain} onChange={setDomain} options={[{value:'positive',label:en?'Positive':'Positivo'},{value:'simplex',label:'Simplex'}]} /><Segmented label={en?'Density':'Densidad'} value={form} onChange={setForm} options={[{value:'correct',label:en?'With Jacobian':'Con jacobiano'},{value:'naive',label:en?'Without Jacobian':'Sin jacobiano'}]} /><Slider label={en?'Free-coordinate mean':'Media de coordenada libre'} min={-1} max={1} step={.1} value={mu} onChange={setMu} /><Slider label={en?'Free-coordinate standard deviation':'Desviación libre'} min={.4} max={1.5} step={.1} value={sd} onChange={setSd} /></>}
    readouts={<Readout label={domain==='positive'?(en?'Numerical integral on [0,7]':'Integral numérica en [0,7]'):(en?'Numerical integral on simplex':'Integral numérica en el simplex')} value={num(mass,3)} />}>
    {domain==='positive'?<><Legend items={[{label:en?'Selected density':'Densidad elegida',color:'var(--viz-1)',kind:'line'}]} /><Plot x={[0,7]} y={[0,4]} equal={false} height={270} xLabel={en?'Positive parameter':'Parámetro positivo'} yLabel={en?'Density':'Densidad'} ariaLabel={en?'Transformed positive density':'Densidad positiva transformada'}><FunctionGraph f={x=>positive(x,form==='correct')} color="var(--viz-1)" samples={250} /></Plot></>:<>
      <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',padding:'0.3rem'}}>{en?'Log density, clipped scale: ':'Log densidad, escala recortada: '}{[100,200,300,400,500,600,700].map(v=><span key={v} style={{display:'inline-block',width:'1rem',height:'.65rem',backgroundColor:`var(--seq-${v})`}} />)}{en?' from −8 to 4. Axes: first two proportions.':' de −8 a 4. Ejes: primeras dos proporciones.'}</div>
      <div style={{maxWidth:320,margin:'0 auto'}}><Plot x={[0,1]} y={[0,1]} equal grid={false} axes={false} ticks={false} ariaLabel={en?'Density on the simplex':'Densidad sobre el simplex'}><HeatmapImage f={simplex} color={color} resolution={120} /><Polygon points={[[0,0],[1,0],[0,1]]} fill="none" stroke="var(--ink-2)" width={1.5} /></Plot></div>
    </>}
  </Widget>;
}
