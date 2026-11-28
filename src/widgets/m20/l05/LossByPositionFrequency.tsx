import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Select, Widget, num } from '@/widgets/kit';
import report from './loss-data.json';

type Top = {id:number; piece:string; loss_sum:number; count:number};
type Group = {key:string; count:number; documents:number; mean_loss:number; loss_sum:number; top:Top[]};
type Model = {name:string; revision:string; tokens:number; bytes:number; bits_per_byte:number; groups:Record<string,Group[]>};
const models=report.models as Model[];
const names=report.corpora.map(c=>c.label);
const label=(mode:string,key:string, en = false) => mode==='position' ? `${en ? "Positions" : "Posiciones"} ${Number(key)*16+1} ${en ? "to" : "a"} ${Number(key)*16+16}` : mode==='domain' ? names[Number(key)] : `${en ? "Frequency" : "Frecuencia"} ${key}`;

export default function LossByPositionFrequency({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [modelId,setModelId]=useState('0');
 const [mode,setMode]=useState('position');
 const [selected,setSelected]=useState('0');
 const model=models[Number(modelId)];
 const groups=model.groups[mode];
 const current=groups.find(g=>g.key===selected) ?? groups[0];
 const max=useMemo(()=>Math.max(...groups.map(g=>g.mean_loss),1),[groups]);
 const chooseModel=(value:string)=>{setModelId(value);setSelected('0');};
 const chooseMode=(value:string)=>{setMode(value);setSelected('0');};
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia el modelo y la agrupación; selecciona una barra para inspeccionar sus tokens.")} onReset={()=>{setModelId('0');setMode('position');setSelected('0');}} controls={<>
  <Select label={tr("Modelo")} value={modelId} onChange={chooseModel} options={models.map((m,i)=>({value:String(i),label:m.name.startsWith('HuggingFaceTB/')?'SmolLM2-135M base':'Qwen2.5-0.5B instruct'}))}/>
  <Select label={tr("Agrupar por")} value={mode} onChange={chooseMode} options={[{value:'position',label:tr("Posición en el documento")},{value:'frequency',label:tr("Frecuencia de referencia")},{value:'domain',label:tr("Corpus y formato")}]}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Tokens puntuados")}{""}</span><br/><strong>{num(model.tokens,0)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Bytes del texto común")}{""}</span><br/><strong>{num(model.bytes,0)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Bits por byte")}{""}</span><br/><strong>{num(model.bits_per_byte,3)}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Cada barra representa la pérdida media por token en nats. El recuento y los ejemplos corresponden a una ejecución corta real; pulsa o enfoca una barra para examinarla.")}{""}</p>
  <div style={{display:'grid',gap:'.45rem'}}>{groups.map(g=><button type="button" key={g.key} onClick={()=>setSelected(g.key)} aria-pressed={current.key===g.key} title={`${en ? "Largest contributions: " : "Tokens que más suman: "}${g.top.map(t=>`${JSON.stringify(t.piece)} #${t.id}`).join(', ')}`} style={{textAlign:'left',border:`1px solid ${current.key===g.key?'var(--viz-1)':'var(--line)'}`,borderRadius:'.5rem',background:'var(--surface)',color:'var(--ink)',padding:'.5rem',cursor:'pointer'}}><span style={{display:'flex',justifyContent:'space-between',gap:'.4rem',flexWrap:'wrap'}}><strong>{label(mode,g.key,en)}</strong><span>{num(g.mean_loss,3)} nats/token · {num(g.count,0)} tokens</span></span><span style={{display:'block',height:'.55rem',background:'var(--surface-3)',borderRadius:'.3rem',marginTop:'.35rem'}}><span style={{display:'block',height:'100%',width:`${100*g.mean_loss/max}%`,background:'var(--viz-1)',borderRadius:'.3rem'}}/></span></button>)}</div>
  <div style={{marginTop:'1rem',padding:'.7rem',border:'1px solid var(--line)',borderRadius:'.5rem'}}><strong>{label(mode,current.key,en)}</strong><p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.4rem 0'}}>{""}{tr("Suma")}{" "}{num(current.loss_sum,2)} {" "}{tr("nats en")}{" "}{num(current.count,0)} {" "}{tr("tokens de")}{" "}{num(current.documents,0)} {" "}{tr("documentos. Estas piezas son las cinco que más contribuyen a la suma, no necesariamente las de mayor pérdida media.")}{""}</p><div style={{display:'grid',gap:'.35rem'}}>{current.top.map(t=><div key={t.id} style={{display:'flex',gap:'.4rem',justifyContent:'space-between',flexWrap:'wrap',fontSize:'var(--text-sm)'}}><span><code>{JSON.stringify(t.piece)}</code> #{t.id}</span><span>{num(t.loss_sum,2)} nats · {t.count} {" "}{tr("apariciones")}{""}</span></div>)}</div></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Posición empieza en uno y usa bloques de 16; los documentos cortos no contribuyen a las posiciones tardías, así que la curva no aísla el efecto del contexto. Frecuencia significa apariciones en una muestra separada de las particiones train, no frecuencia de preentrenamiento. Las piezas son representaciones internas del tokenizador: un fragmento aislado puede no ser UTF-8 completo.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Mismos textos y bytes tras NFC para ambos modelos, con cada documento puntuado por separado. HellaSwag conserva marcas como")}{" "}<code>[header]</code> {" "}{tr("y WikiText contiene marcas como")}{" "}<code>@-@</code>{""}{tr(": el formato también afecta a la pérdida. El inicio es BOS si existe y EOS en otro caso; Qwen es la variante instruct usada como continuación sin plantilla. Bits/byte es comparable sobre esta selección condicionada a esos inicios; las pérdidas por token usan vocabularios diferentes. Las particiones de validación no garantizan ausencia de los textos en el preentrenamiento. Revisa procedencia y semillas en el laboratorio.")}{""}</p>
 </Widget>;
}
