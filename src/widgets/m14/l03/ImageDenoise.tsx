import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Button, Readout, rng, useNarrow } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
const L=10,N=L*L;
const initial=()=>Array.from({length:N},(_,i)=>{const x=i%L,y=Math.floor(i/L);return x===4 || y===5 || (x>=6&&x<=8&&y>=2&&y<=4)?1:-1;});
function corrupt(a:number[],p:number,seed:number){const r=rng(seed);return a.map(v=>r.uniform()<p?-v:v);}
function neighbor(a:number[],i:number){const x=i%L,y=Math.floor(i/L);return (x>0?a[i-1]:0)+(x<L-1?a[i+1]:0)+(y>0?a[i-L]:0)+(y<L-1?a[i+L]:0);}
/** ICM combina un prior Ising con ruido binario de inversión conocido. */
export default function ImageDenoise({ locale: localeOverride }: { locale?: Locale } = {}){
  const en=useWidgetLocale(localeOverride)==='en';
  const [truth,setTruth]=useState(initial),[noise,setNoise]=useState(.2),[j,setJ]=useState(.7),[observed,setObserved]=useState(()=>corrupt(initial(),.2,51)),[guess,setGuess]=useState(()=>corrupt(initial(),.2,51)),[seed,setSeed]=useState(51),[passes,setPasses]=useState(0);
  const narrow=useNarrow();
  const redraw=(a:number[],p:number,next:number)=>{const b=corrupt(a,p,next);setObserved(b);setGuess(b);setPasses(0);};
  const icm=()=>{const eta=.5*Math.log((1-noise)/noise);setGuess(old=>{const a=[...old];for(let i=0;i<N;i++){const field=j*neighbor(a,i)+eta*observed[i];if(field!==0)a[i]=field>0?1:-1;}return a;});setPasses(v=>v+1);};
  const accuracy=guess.reduce((s,v,i)=>s+(v===truth[i]?1:0),0)/N;
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Click cells to draw, add noise again and run ICM. Increase J to see fine details disappear.':'Pulsa celdas para dibujar, vuelve a añadir ruido y ejecuta ICM. Aumenta J para ver cómo se pierden detalles finos.'} onReset={()=>{const a=initial();setTruth(a);setNoise(.2);setJ(.7);setSeed(51);redraw(a,.2,51);}} controls={<><Slider label={en?'Flip probability':'Probabilidad de inversión'} value={noise} min={.05} max={.45} step={.05} onChange={setNoise}/><Slider label={en?'Coupling J':'Acoplamiento J'} value={j} min={0} max={2} step={.1} onChange={setJ}/><Button onClick={()=>{const next=seed+1;setSeed(next);redraw(truth,noise,next);}}>{en?'Add noise':'Añadir ruido'}</Button><Button onClick={icm}>{en?'One ICM sweep':'Un barrido ICM'}</Button></>} readouts={<><Readout label={en?'Accuracy against drawing':'Acierto respecto al dibujo'} value={(100*accuracy).toFixed(0)+' %'}/><Readout label={en?'ICM sweeps':'Barridos ICM'} value={String(passes)}/></>}>
    <div style={{display:'grid',gridTemplateColumns:narrow?'minmax(0,1fr)':'repeat(3,minmax(0,1fr))',gap:'.6rem'}}>{[{title:en?'Drawing':'Dibujo',data:truth},{title:en?'Observed':'Observado',data:observed},{title:en?'Estimate':'Estimación',data:guess}].map((panel,idx)=><div key={panel.title} style={{minWidth:0,width:'100%',maxWidth:320,margin:'0 auto'}}><p style={{textAlign:'center',color:'var(--ink-2)',fontSize:'.85rem'}}>{panel.title}</p><div style={{display:'grid',gridTemplateColumns:'repeat(10,minmax(0,1fr))',gap:1}}>{panel.data.map((v,i)=><button key={i} disabled={idx!==0} aria-label={panel.title+(en?' cell ':' celda ')+(i+1)} onClick={()=>{const a=[...truth];a[i]*=-1;setTruth(a);redraw(a,noise,seed);}} style={{aspectRatio:'1',minWidth:0,padding:0,border:0,background:v>0?'var(--viz-1)':'var(--surface-3)',cursor:idx===0?'pointer':'default'}}/>)}</div></div>)}</div>
  </Widget>;
}
