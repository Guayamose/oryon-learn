import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
const names=['Embedding','Bloque 1','Bloque 2','Bloque 3','Bloque 4','Bloque 5','Bloque 6','Cabeza'];
function optimum(cost:number[],p:number){
 const n=cost.length, dp=Array.from({length:p+1},()=>Array(n+1).fill(Infinity)), prev=Array.from({length:p+1},()=>Array(n+1).fill(-1));dp[0][0]=0;
 for(let k=1;k<=p;k++)for(let i=k;i<=n;i++)for(let j=k-1;j<i;j++){const val=Math.max(dp[k-1][j],cost.slice(j,i).reduce((a,b)=>a+b,0));if(val<dp[k][i]){dp[k][i]=val;prev[k][i]=j;}}
 let i=n;const cuts:number[]=[];for(let k=p;k>1;k--){i=prev[k][i];cuts.unshift(i);}return {time:dp[p][n],cuts};
}
export default function Balancer({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [a,A]=useState(2),[b,B]=useState(4),[c,C]=useState(6),[head,H]=useState(4);
 const costs=[2,2,2,2,2,2,2,head], cuts=[0,a,b,c,8], loads=cuts.slice(0,4).map((x,i)=>costs.slice(x,cuts[i+1]).reduce((u,v)=>u+v,0)), best=optimum(costs,4), slow=Math.max(...loads);
 return <Widget locale={locale} hint={tr("Mueve las tres fronteras; cada etapa debe contener al menos una capa. La programación dinámica minimiza el coste de la etapa más lenta entre particiones contiguas.")} onReset={()=>{A(2);B(4);C(6);H(4);}}
 controls={<><Slider label={tr("Frontera 1")} value={a} min={1} max={b-1} step={1} onChange={A}/><Slider label={tr("Frontera 2")} value={b} min={a+1} max={c-1} step={1} onChange={B}/><Slider label={tr("Frontera 3")} value={c} min={b+1} max={7} step={1} onChange={C}/><Slider label={tr("Coste de la cabeza")} value={head} min={1} max={8} step={1} onChange={H}/></>}
 readouts={<><Readout label={tr("Etapa más lenta")} value={num(slow,0)}/><Readout label={tr("Óptimo contiguo")} value={num(best.time,0)}/><Readout label={tr("Micro-lotes/tick")} value={num(1/slow,3)}/></>}>
 <div style={{padding:'1rem'}}>{names.map((name,i)=>{const stage=cuts.findIndex((x,j)=>j<4&&i>=x&&i<cuts[j+1]);return <div key={name} style={{display:'flex',gap:8,alignItems:'center',marginBottom:6}}><span style={{width:95}}>{tr(name)}</span><div style={{height:23,width:`${costs[i]*8}%`,maxWidth:'60%',background:`var(--viz-${stage+1})`}}/><span>{costs[i]} {" "}{tr("· etapa")}{" "}{stage+1}</span></div>})}<p>{""}{tr("Costes por micro-lote, sin comunicación. Cargas:")}{" "}{loads.join(' / ')}{""}{tr(". Fronteras óptimas tras las capas")}{" "}{best.cuts.join(', ')}{""}{tr(". El throughput supone régimen estable y no mide el vaciado.")}{""}</p></div>
 </Widget>;
}
