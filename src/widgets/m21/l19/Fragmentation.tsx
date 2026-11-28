import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
const lengths=[180,270,320,530,610,440,225,360,550,210,470,380];
export default function Fragmentation({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [b,B]=useState(16),[max,M]=useState(1024),capacity=4096,valid=lengths.filter(x=>x<=max);
 const admit=(paged:boolean)=>{let used=0,actual=0,n=0;for(const length of valid){const size=paged?Math.ceil(length/b)*b:max;if(used+size>capacity)break;used+=size;actual+=length;n++;}return {used,actual,n};};
 const fixed=admit(false),page=admit(true);
 return <Widget locale={locale} hint={tr("Se conocen retrospectivamente las longitudes de la traza; se admiten en orden hasta llenar 4096 posiciones. El modo contiguo reserva el máximo por petición y el paginado redondea a bloques. No modela fragmentación externa.")} onReset={()=>{B(16);M(1024);}} controls={<><Slider label={tr("Bloque (tokens)")} value={b} min={4} max={128} step={4} onChange={B}/><Slider label={tr("Reserva máxima (tokens)")} value={max} min={640} max={2048} step={128} onChange={M}/></>} readouts={<><Readout label={tr("Peticiones con reserva")} value={num(fixed.n,0)}/><Readout label={tr("Peticiones paginadas")} value={num(page.n,0)}/><Readout label={tr("Desperdicio de reserva")} value={`${num(100*(fixed.used-fixed.actual)/fixed.used,1)} %`}/><Readout label={tr("Desperdicio en bloques")} value={`${num(100*(page.used-page.actual)/page.used,1)} %`}/></>}>
 <div style={{padding:'1rem'}}>{[[tr("Reserva contigua"),fixed],[tr("Bloques"),page]].map(([label,data])=>{const x=data as typeof page;return <div key={String(label)} style={{margin:'1.2rem 0'}}><strong>{String(label)}</strong><div style={{height:32,display:'flex',background:'var(--surface-2)',marginTop:8}}><div title={tr("Tokens útiles")} style={{width:`${100*x.actual/capacity}%`,background:'var(--viz-1)'}}/><div title={tr("Reserva no utilizada")} style={{width:`${100*(x.used-x.actual)/capacity}%`,background:'var(--viz-2)'}}/></div><p>{num(x.actual,0)} {" "}{tr("útiles ·")}{" "}{num(x.used-x.actual,0)} {" "}{tr("reservados sin usar ·")}{" "}{num(capacity-x.used,0)} {" "}{tr("libres")}{""}</p></div>})}<p>{""}{tr("Azul: tokens útiles; naranja: espacio interno sin usar; gris: posiciones libres. La diferencia de peticiones depende de esta traza y del presupuesto, no de una garantía general.")}{""}</p></div></Widget>;
}
