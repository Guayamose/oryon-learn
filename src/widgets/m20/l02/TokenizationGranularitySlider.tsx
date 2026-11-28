import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Select, Slider, Widget, num, pct } from '@/widgets/kit';
import data from './granularity-data.json';

type Metrics={mean_tokens:number;mean_attention_quadratic:number;unknown_word_fraction:number};
type Unit={id:string;label:string;vocab_size:number;by_language:Record<string,Metrics>};
const sourceUnits=data.units as Unit[];
const units=['bytes','caracteres','bpe-512','bpe-1024','bpe-2048','palabras'].map(id=>sourceUnits.find(unit=>unit.id===id)!);
const names:Record<string,string>={eng_Latn:'Inglés',spa_Latn:'Español',zho_Hans:'Chino simplificado',arb_Arab:'Árabe estándar',hin_Deva:'Hindi'};
const languages=Object.keys(units[0].by_language);
export default function TokenizationGranularitySlider({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [language,setLanguage]=useState('eng_Latn'),[index,setIndex]=useState(0);
 const unit=units[index], m=unit.by_language[language], base=units[0].by_language[language];
 const maxTokens=Math.max(...units.map(u=>u.by_language[language].mean_tokens));
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia la unidad y el idioma para comparar cobertura y longitud en frases retenidas.")} onReset={()=>{setLanguage('eng_Latn');setIndex(0);}} controls={<>
  <Select label={tr("Idioma")} value={language} onChange={setLanguage} options={languages.map(id=>({value:id,label:tr(names[id]??id)}))}/>
  <Slider label={tr("Granularidad")} value={index} min={0} max={units.length-1} step={1} onChange={setIndex} format={i=>tr(units[i].label)}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Vocabulario real")}{""}</span><br/><strong>{num(unit.vocab_size,0)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Tokens por frase")}{""}</span><br/><strong>{num(m.mean_tokens,2)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Fragmentos irreproducibles")}{""}</span><br/><strong>{pct(m.unknown_word_fraction,2)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Media de T² / bytes")}{""}</span><br/><strong>{num(m.mean_attention_quadratic/base.mean_attention_quadratic,3)} ×</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Cada barra resume el mismo conjunto retenido: longitud media por frase. Pulsa una fila para seleccionar su granularidad.")}{""}</p>
  <div style={{display:'grid',gap:'.45rem'}}>{units.map((u,i)=>{const n=u.by_language[language].mean_tokens;return <button type="button" key={u.id} onClick={()=>setIndex(i)} aria-pressed={index===i} style={{textAlign:'left',background:'var(--surface)',color:'var(--ink)',border:`1px solid ${index===i?'var(--viz-1)':'var(--line)'}`,borderRadius:'.5rem',padding:'.55rem',cursor:'pointer'}}><div style={{display:'flex',justifyContent:'space-between',gap:'.4rem',flexWrap:'wrap'}}><strong>{tr(u.label)}</strong><span>{num(n,2)} {" "}{tr("tokens / frase")}{""}</span></div><div style={{background:'var(--surface-3)',height:'.55rem',borderRadius:'.3rem',marginTop:'.35rem'}}><div style={{background:'var(--viz-1)',height:'100%',width:`${100*n/maxTokens}%`,borderRadius:'.3rem'}}/></div></button>})}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("La lectura T² compara la media de los cuadrados de las longitudes frase a frase frente a bytes. Es un indicador de trabajo cuadrático de atención completa, no una medición de tiempo ni el coste total de un modelo.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Entrenamiento con las primeras 256 frases de cada idioma en FLORES-200 dev y evaluación en las primeras 256 de devtest. Los BPE ByteLevel se entrenaron realmente sobre el conjunto de cinco idiomas y parten de los 256 bytes; sus vocabularios reales pueden diferir del tamaño solicitado. Caracteres y palabras también usan un vocabulario conjunto de los cinco idiomas, con UNK. «Fragmento» significa secuencia separada por espacios: es una aproximación, especialmente deficiente para chino.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Un fragmento es irreproducible si contiene un carácter ausente en el vocabulario de caracteres o si no figura íntegro en el vocabulario de palabras. El control de palabras descarta los separadores: no es un códec reversible. Bytes y BPE tienen cobertura de bytes, incluso para fragmentos nunca vistos; cobertura no equivale a haber aprendido su significado. Véase")}{" "}<a href="https://github.com/facebookresearch/flores">FLORES-200</a>{""}{tr(", licencia CC BY-SA 4.0; el script y las particiones de la medición acompañan los datos del interactivo.")}{""}</p>
 </Widget>;
}
