import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout,num,r2} from '@/widgets/kit';
import rows from './curves.json';

/** Rejilla calculada con gaussiano analítico, RDP entera y FFT aproximada. */
export default function CompositionCurves({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [q,setQ]=useState('0.05'),[sigma,setS]=useState('1.3'),[delta,setD]=useState('0.00001');
 const values=rows.filter(x=>x.q===Number(q)&&x.sigma===Number(sigma)&&x.delta===Number(delta)).sort((a,b)=>a.steps-b.steps);
 const keys=['basic','advanced','rdp','numerical'] as const;
 const max=Math.max(...values.flatMap(v=>keys.map(key=>v[key]))),height=Math.log10(1+max);
 const X=(k:number)=>10+280*(k-10)/190,Y=(n:number)=>130-120*Math.log10(1+n)/height;
 return <Widget locale={locale} layout="bottom" hint={en ? "The FFT curve is an approximation without a certified numerical bound. It cannot serve as a production guarantee." : "La línea FFT es una aproximación sin cota numérica certificada; no la uses como garantía de producción."} onReset={()=>{setQ('0.05');setS('1.3');setD('0.00001');}}
  controls={<><Select label={en ? "Rate q" : "Tasa q"} value={q} onChange={setQ} options={[{value:'0.02',label:(en ? "0.02" : '0,02')},{value:'0.05',label:(en ? "0.05" : '0,05')},{value:'0.1',label:(en ? "0.10" : '0,10')}]}/><Select label={en ? "σ / sensitivity" : "σ / sensibilidad"} value={sigma} onChange={setS} options={[{value:'1',label:(en ? "1.0" : '1,0')},{value:'1.3',label:(en ? "1.3" : '1,3')},{value:'1.6',label:(en ? "1.6" : '1,6')}]}/><Select label={en ? "Final δ" : "δ final"} value={delta} onChange={setD} options={[{value:'0.00001',label:'10⁻⁵'},{value:'0.000001',label:'10⁻⁶'}]}/></>}
  readouts={<><Readout label={en ? "Basic, 100 steps" : "Básica, 100 pasos"} value={num(values[2].basic,3)}/><Readout label={en ? "Advanced, 100 steps" : "Avanzada, 100 pasos"} value={num(values[2].advanced,3)}/><Readout label={en ? "RDP, 100 steps" : "RDP, 100 pasos"} value={num(values[2].rdp,3)}/><Readout label={en ? "Approximate FFT, 100 steps" : "FFT aproximada, 100 pasos"} value={num(values[2].numerical,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>{en ? "Floating-point grid for a Gaussian mechanism with Poisson sampling and add/remove adjacency. Basic composition uses δ/2. Advanced composition reserves an extra δ/2. RDP uses standard conversion at integer orders 2 to 24." : "Rejilla calculada en punto flotante para un gaussiano con Poisson y vecindad añadir/quitar. La básica usa δ/2; la avanzada reserva δ/2 adicional. RDP usa la conversión estándar y órdenes enteros 2 a 24."}</div>
   <svg viewBox="0 0 300 145" role="img" aria-label={en ? "Four privacy accounting methods versus step count" : "Cuatro contabilidades frente al número de pasos"} style={{width:'100%',maxWidth:'36rem'}}><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/><line x1="10" y1="10" x2="10" y2="130" stroke="var(--ink-2)"/>{keys.map((key,j)=><path key={key} d={values.map((v,i)=>`${i?'L':'M'} ${r2(X(v.steps))} ${r2(Y(v[key]))}`).join(' ')} fill="none" stroke={`var(--viz-${j+1})`} strokeWidth="2"/>)}</svg>
   <div>{en ? "Steps: 10, 50, 100, and 200. Vertical axis: log₁₀(1 + ε). Blue is basic, orange is advanced, green is RDP, and amber is FFT. Advanced composition can give a looser bound than basic composition. Both give bounds on the true privacy cost." : "Pasos: 10, 50, 100, 200. Vertical: log₁₀(1 + ε). Azul básica, naranja avanzada, verde RDP, ámbar FFT. La avanzada puede ser peor que la básica; ambas son cotas, no costes exactos."}</div>
   <div>{en ? "FFT rounds the privacy-loss distribution into 16,384 bins over [−30,30] and uses circular convolution in both directions. The grid values are approximations without rigorous controls for tails, aliasing, or rounding." : "FFT: distribución de pérdida redondeada en 16384 intervalos de [−30,30], convolución circular y ambas direcciones; sin control riguroso de colas, aliasing ni redondeo. Los puntos son aproximaciones para esta rejilla."}</div></div>
 </Widget>;
}
