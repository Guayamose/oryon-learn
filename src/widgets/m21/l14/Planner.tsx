import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Toggle,Readout,num} from '@/widgets/kit';
type Config={dp:number,tp:number,pp:number,cp:number,ep:number};
const degrees=[1,2,4,8,16,32,64,128,256];
const models={tiny:{name:'Denso 1 B',dense:1e9,expert:0,active:1e9,layers:24,heads:16,h:2048},small:{name:'Denso 7 B',dense:7e9,expert:0,active:7e9,layers:32,heads:32,h:4096},big:{name:'Denso 70 B',dense:70e9,expert:0,active:70e9,layers:80,heads:64,h:8192},giant:{name:'Denso 175 B',dense:175e9,expert:0,active:175e9,layers:96,heads:96,h:12288},moe:{name:'MoE 330 B, 20 B activos',dense:10e9,expert:320e9,active:20e9,layers:80,heads:64,h:8192}};
type Model=typeof models.small;
const node=8, seq=2048,batch=512,mem=80*2**30,peak=312e12,eff=.45,local=200e9,net=25e9,alpha=10e-6;
function error(c:Config,m:Model,micro:number,world:number){
 if(c.dp*c.tp*c.pp*c.cp!==world)return `DP × TP × PP × CP debe ser ${world}.`;
 if(c.tp>node||node%c.tp||m.heads%c.tp)return 'TP debe caber en el nodo y dividir las cabezas.';
 if(m.layers%c.pp||seq%c.cp)return 'PP debe dividir capas y CP la secuencia.';
 if(c.dp%c.ep||(!m.expert&&c.ep!==1)||(m.expert&&(c.ep>64||64%c.ep)))return 'EP debe dividir DP y los 64 expertos; para un modelo denso EP es 1.';
 if(batch%(c.dp*micro))return 'El lote debe dividirse en micro-lotes enteros por DP.';
 return '';
}
function estimate(c:Config,m:Model,micro:number,zero:number,sp:boolean,recompute:boolean,world:number){
 const {dp,tp,pp,cp,ep}=c, mb=batch/(dp*micro), dense=m.dense/(tp*pp),expert=m.expert/(tp*pp*ep), dpex=dp/ep;
 const coeff=(d:number)=>[16,4+12/d,2+14/d,16/d][zero];
 const states=dense*coeff(dp)+expert*coeff(dpex);
 let act=micro*seq/cp*m.h*(sp?34/tp:10+24/tp)*m.layers/pp*Math.min(mb,pp);if(recompute)act*=.5;
 const ideal=6*m.active*batch*seq/(world*peak),compute=ideal/eff*(recompute?4/3:1),bubble=compute*(pp-1)/mb, tensor=micro*seq/cp*m.h*2;
 const tpTime=4*m.layers/pp*mb*(2*(tp-1)*alpha+2*(tp-1)/tp*tensor/local);
 const dpTime=2*(dp-1)*alpha+2*(dp-1)/dp*(2*dense)/net+2*(dpex-1)/dpex*(2*expert)/net;
 const cpTime=m.layers/pp*mb*((cp-1)*alpha+2*tensor*(cp-1)/net);
 const ppTime=2*mb*(pp-1)/pp*(alpha+tensor/net);
 const epTime=m.expert?2*m.layers/pp*mb*(2*(ep-1)*alpha+2*tensor*(ep-1)/ep/net):0;
 const comm=tpTime+dpTime+cpTime+ppTime+epTime,total=compute+bubble+comm;
 return {states,act,memory:states+act,compute,bubble,comm,total,mfu:ideal/total,mb};
}
export default function Planner({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [key,K]=useState<keyof typeof models>('big'),[world,W]=useState(64),[c,C]=useState<Config>({dp:4,tp:4,pp:4,cp:1,ep:1}),[micro,M]=useState(2),[zero,Z]=useState(1),[sp,S]=useState(true),[rec,R]=useState(false),[message,A]=useState('');
 const m=models[key],issue=error(c,m,micro,world),v=issue?null:estimate(c,m,micro,zero,sp,rec,world);
 function search(){let best:{c:Config;time:number}|null=null;
  for(const tp of degrees)for(const pp of degrees)for(const cp of degrees)for(const ep of degrees){const dp=world/(tp*pp*cp);if(!degrees.includes(dp))continue;const x={dp,tp,pp,cp,ep};if(error(x,m,micro,world))continue;const r=estimate(x,m,micro,zero,sp,rec,world);if(r.memory<=mem&&(!best||r.total<best.time))best={c:x,time:r.total};}
  if(best){C(best.c);A(tr("Se eligió el menor tiempo del modelo entre configuraciones válidas que caben."));}else A(tr("Ninguna configuración explorada cabe con estos ajustes."));
 }
 return <Widget locale={locale} hint={tr("EP se modela como subgrupo de DP, no como otro factor del mundo. Los tiempos son un modelo simplificado sin solapamiento; no predicen rendimiento de una máquina real.")} onReset={()=>{K('big');W(64);C({dp:4,tp:4,pp:4,cp:1,ep:1});M(2);Z(1);S(true);R(false);A('');}}
 controls={<><label>{""}{tr("Modelo")}{" "}<select value={key} onChange={e=>{K(e.target.value as keyof typeof models);A('');}}>{Object.entries(models).map(([k,v])=><option key={k} value={k}>{tr(v.name)}</option>)}</select></label><label>{""}{tr("GPU del clúster")}{" "}<select value={world} onChange={e=>{W(Number(e.target.value));A('');}}>{[16,64,256].map(x=><option key={x} value={x}>{x}</option>)}</select></label>{(['dp','tp','pp','cp','ep'] as const).map(axis=><label key={axis}>{axis.toUpperCase()} <select value={c[axis]} onChange={e=>{C({...c,[axis]:Number(e.target.value)});A('');}}>{degrees.map(x=><option key={x} value={x}>{x}</option>)}</select></label>)}<label>ZeRO <select value={zero} onChange={e=>{Z(Number(e.target.value));A('');}}>{[0,1,2,3].map(x=><option key={x} value={x}>{x}</option>)}</select></label><Slider label={tr("Micro-lote")} value={micro} min={1} max={8} step={1} onChange={x=>{M(x);A('');}}/><Toggle label={tr("Secuencia repartida")} checked={sp} onChange={x=>{S(x);A('');}}/><Toggle label={tr("Recomputación")} checked={rec} onChange={x=>{R(x);A('');}}/><button onClick={search}>{""}{tr("Buscar configuración")}{""}</button></>}
 readouts={<><Readout label={tr("Memoria estimada (GiB)")} value={v?num(v.memory/2**30,1):'—'}/><Readout label={tr("Tiempo estimado (s)")} value={v?num(v.total,2):'—'}/><Readout label={tr("MFU estimada")} value={v?num(v.mfu*100,1)+' %':'—'}/></>}>
 <div style={{padding:'1rem'}}><p>{""}{tr("Clúster hipotético:")}{" "}{world} {" "}{tr("GPU, ocho por nodo, 80 GiB por GPU, 312 TFLOP/s pico; secuencia 2048, lote global 512. El MoE hipotético tiene 64 expertos y top-2.")}{""}</p>{issue?<p role="status">{en && issue.startsWith("DP × TP × PP × CP debe ser ") ? issue.replace("debe ser", "must be") : tr(issue)}</p>:v&&<><p>{v.memory>mem?tr("La estimación supera la memoria disponible."):tr("La estimación cabe, antes de buffers y fragmentación.")} {" "}{tr("Micro-lotes por réplica:")}{" "}{v.mb}.</p><ul><li>{""}{tr("Estados:")}{" "}{num(v.states/2**30,2)} {" "}{tr("GiB; activaciones:")}{" "}{num(v.act/2**30,2)} GiB.</li><li>{""}{tr("Cómputo")}{" "}{num(v.compute,2)} {" "}{tr("s; burbuja")}{" "}{num(v.bubble,2)} {" "}{tr("s; comunicación")}{" "}{num(v.comm,2)} s.</li></ul></>}{message&&<p role="status">{message}</p>}<p>{""}{tr("El modelo no incluye buffers, desbalance, atención cuadrática ni todas las colectivas. Los estados densos siguen la etapa ZeRO sobre DP; los de expertos usan sus réplicas DP/EP.")}{""}</p></div>
 </Widget>;
}
