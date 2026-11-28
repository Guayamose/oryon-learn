import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget, Slider, Segmented, Readout, num} from '@/widgets/kit';
import {simulate} from './model';

export default function Gantt({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [p,P]=useState(4),[m,M]=useState(8),[mode,S]=useState('gpipe'),[f,F]=useState(2),[b,B]=useState(1),[w,W]=useState(1);
 const v=mode==='intercalada'?2:1, count=mode==='ingenua'?1:mode==='intercalada'?p*Math.ceil(m/p):mode==='zero'?Math.max(m,2*p-1):m;
 const result=simulate(p,count,mode==='ingenua'?'gpipe':mode,v,f,b,w);
 const colors={F:'var(--viz-1)',B:'var(--viz-2)',W:'var(--viz-3)'};
 return <Widget locale={locale} hint={tr("Compara las filas. F calcula activaciones; B propaga la derivada de entrada; W calcula la de pesos. Con F=B=W, el calendario sin huecos internos mantiene ocupada cada GPU desde su inicio hasta su fin.")} onReset={()=>{P(4);M(8);S('gpipe');F(2);B(1);W(1);}}
 controls={<><Segmented label={tr("Planificación")} value={mode} onChange={S} options={[{value:'ingenua',label:tr("Ingenua")},{value:'gpipe',label:'GPipe'},{value:'1f1b',label:'1F1B'},{value:'intercalada',label:tr("Intercalada")},{value:'zero',label:tr("Sin huecos internos")},{value:'diferida',label:tr("B/W voraz")}]}/><Slider label="GPU" value={p} min={2} max={6} step={1} onChange={P}/><Slider label={tr("Micro-lotes")} value={m} min={2} max={12} step={1} onChange={M}/><Slider label={tr("Duración F")} value={f} min={1} max={4} step={1} onChange={F}/><Slider label={tr("Duración B")} value={b} min={1} max={4} step={1} onChange={B}/><Slider label={tr("Duración W")} value={w} min={1} max={4} step={1} onChange={W}/></>}
 readouts={<><Readout label={tr("Micro-lotes efectivos")} value={num(count,0)}/><Readout label={tr("Duración (ticks)")} value={num(result.time,0)}/><Readout label={tr("Fracción ociosa")} value={num(100*result.bubble,1)+' %'}/><Readout label={tr("Pico por etapa virtual")} value={num(Math.max(...result.peaks),0)}/></>}>
 <div style={{padding:'1rem',overflowX:'auto'}}><div style={{minWidth:540}}>{Array.from({length:p},(_,gpu)=><div key={gpu} style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}><strong style={{width:55}}>GPU {gpu}</strong><div style={{position:'relative',flex:1,height:32,background:'var(--surface-2)',borderRadius:4}}>{result.trace.filter(x=>x.gpu===gpu).map((x,i)=><div key={i} role="img" aria-label={`${x.kind}${en ? " stage " : " etapa "}${x.stage}${en ? ", microbatch " : ", micro-lote "}${x.micro}, ${x.start}–${x.end}`} title={`${x.kind}${en ? " stage " : " etapa "}${x.stage}${en ? ", microbatch " : ", micro-lote "}${x.micro}, ${x.start}–${x.end}`} style={{position:'absolute',left:`${100*x.start/result.time}%`,width:`${100*(x.end-x.start)/result.time}%`,height:'100%',background:colors[x.kind],border:'1px solid var(--surface)',overflow:'hidden',color:'var(--surface)',fontWeight:700,textAlign:'center',fontSize:11,whiteSpace:'nowrap'}}>{x.kind}{(x.end-x.start)/result.time>=0.04?x.micro:''}</div>)}</div></div>)}</div><p>{""}{tr("Desliza horizontalmente para ver todo el calendario. Colores: F (activación), B (gradiente de entrada), W (gradiente de pesos). Los huecos son tiempo ocioso; pasa el cursor sobre un bloque para ver etapa y tiempos. Intercalada redondea los micro-lotes a un múltiplo de GPU; sin huecos internos usa al menos 2p−1 micro-lotes. Las duraciones desiguales pueden abrir huecos.")}{""}</p></div>
 </Widget>;
}
