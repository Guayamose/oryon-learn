import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Readout,pct} from '@/widgets/kit';
type View='A'|'B'|'both';
const cells=[{a:0,b:0,n:10,ok:4},{a:0,b:1,n:90,ok:81},{a:1,b:0,n:90,ok:81},{a:1,b:1,n:810,ok:729}];
function wilson(s:number,n:number){const z=1.96,p=s/n,d=1+z*z/n,center=(p+z*z/(2*n))/d,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [center-half,center+half];}
/** Frecuencias sintéticas e intervalos Wilson calculados a partir de los conteos. */
export default function Intersection({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [view,setView]=useState<View>('both');
 const subsets=view==='both'?cells.map(c=>({label:`A${c.a}, B${c.b}`,n:c.n,ok:c.ok})):[0,1].map(v=>{const rows=cells.filter(c=>c[view==='A'?'a':'b']===v);return {label:`${view}${v}`,n:rows.reduce((s,c)=>s+c.n,0),ok:rows.reduce((s,c)=>s+c.ok,0)};});
 return <Widget locale={locale} layout="bottom" hint={en ? "The metrics and intervals describe this synthetic table. A wide interval indicates low precision." : "Las métricas e intervalos describen esta tabla artificial; un intervalo amplio refleja poca precisión."} onReset={()=>setView('both')}
  controls={<Segmented label={en ? "Break down by" : "Desagregar por"} value={view} onChange={setView} options={[{value:'A',label:'A'},{value:'B',label:'B'},{value:'both',label:(en ? "A and B" : 'A y B')}]}/>}
  readouts={<Readout label={en ? "Overall accuracy" : "Exactitud global"} value={pct(cells.reduce((s,c)=>s+c.ok,0)/1000)}/>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}><div>{en ? "The synthetic counts are fixed. Crossing the attributes reveals a cell with 10 examples and four correct predictions." : "Conteos sintéticos fijos: al cruzar atributos aparece una celda de 10 ejemplos con cuatro aciertos."}</div>{subsets.map(c=>{const [lo,hi]=wilson(c.ok,c.n);return <div key={c.label} style={{border:'1px solid var(--line)',borderRadius:'4px',padding:'0.65rem'}}><strong>{c.label}: {pct(c.ok/c.n)}</strong><div>n={c.n} · {en ? 'correct' : 'aciertos'}={c.ok} · {en ? '95% Wilson CI' : 'IC Wilson 95 %'} [{pct(lo)}, {pct(hi)}]</div></div>})}</div>
 </Widget>;
}
