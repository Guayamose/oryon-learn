import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Readout,num} from '@/widgets/kit';
import data from './grammar_data.json';
export default function Grammar({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [prefix,P]=useState(''),[ended,E]=useState(false);
 const state=data.states.findIndex(x=>x.prefix===prefix),row=state>=0?data.states[state]:null;
 function add(text:string){if(text==='<EOS>')E(true);else{P(prefix+text);E(false);}}
 return <Widget locale={locale} hint={tr("Escribe un prefijo ASCII o pulsa un token permitido. Cada botón representa bytes reales del vocabulario; un token puede atravesar varios estados. EOS solo se permite en un estado final.")} onReset={()=>{P('');E(false);}}
 controls={<label>{""}{tr("Prefijo")}{" "}<input value={prefix} onChange={e=>{P(e.target.value);E(false);}} aria-label={tr("Prefijo parcial")} style={{width:'100%'}}/></label>}
 readouts={<><Readout label={tr("Estado")} value={state<0?tr("Inválido"):num(state,0)}/><Readout label={tr("Tokens permitidos")} value={num(row?.allowed.length??0,0)}/><Readout label={tr("Aceptación")} value={ended?tr("EOS aceptado"):row?.accept?tr("Puede terminar"):tr("Aún no")}/></>}>
 <div style={{padding:'1rem'}}><p>{""}{tr("Gramática finita:")}{" "}<code>{'\\{"ok":(true|false),"n":[0-9]\\}'}</code>{""}{tr(". Modelo:")}{" "}{data.model}{""}{tr("; se excluyen tokens especiales salvo EOS.")}{""}</p>{!row?<p role="status">{""}{tr("El prefijo no pertenece a ningún camino de la gramática.")}{""}</p>:ended?<p role="status">{""}{tr("Salida terminada:")}{" "}<code>{prefix}</code></p>:<><p>{""}{tr("Tokens permitidos desde este estado (ID y bytes decodificados):")}{""}</p><div style={{display:'flex',flexWrap:'wrap',gap:6,maxHeight:300,overflowY:'auto'}}>{row.allowed.map(token=><button key={token.id} onClick={()=>add(token.text)} title={`${en ? "Next state " : "Estado siguiente "}${token.next}`}>{token.id}: {JSON.stringify(token.text)}</button>)}</div><p>{""}{tr("Los tokens no mostrados quedan enmascarados. Esta tabla se generó recorriendo el vocabulario completo sobre el autómata.")}{""}</p></>}</div>
 </Widget>;
}
