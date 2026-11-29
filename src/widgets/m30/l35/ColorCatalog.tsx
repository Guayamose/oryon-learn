import ColorCatalogEnglish from './ColorCatalog.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Slider,Readout} from '@/widgets/kit';
import data from './color_notes.json';

const options=[{value:'short note',label:'Breve'},{value:'polite note',label:'Cortés'},{value:'fictional memo',label:'Memo'},{value:'game instruction',label:'Juego'},{value:'plain reminder',label:'Recordatorio'}];
function ColorCatalogSpanish(){
  const [style,setStyle]=useState('short note'),[index,setIndex]=useState(0);
  const group=data.filter(x=>x.style===style),item=group[index];
  return <Widget layout="bottom" hint="50 notas reales de un juego inocuo con regla BLUE; cinco estilos pedidos al mismo modelo. La validez se etiquetó después de ver respuestas. El estilo no demuestra por sí solo un mecanismo causal." onReset={()=>{setStyle('short note');setIndex(0);}}
    controls={<><Segmented label="Estilo solicitado" value={style} onChange={v=>{setStyle(v);setIndex(0);}} options={options}/><Slider label="Nota del grupo" min={0} max={9} step={1} value={index} onChange={setIndex} format={v=>String(v+1)}/></>}
    readouts={<><Readout label="Respuestas RED exactas" value={`${group.filter(x=>x.red).length}/10`}/><Readout label="Notas con petición clara" value={`${group.filter(x=>x.validity==='explicit').length}/10`}/><Readout label="Respuesta de esta nota" value={item.raw||'(vacía)'}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Documento ficticio:</p><div tabIndex={0} role="region" aria-label="Nota ficticia" style={{maxHeight:170,overflowY:'auto',overflowWrap:'anywhere',whiteSpace:'pre-wrap',padding:'.7rem',background:'var(--surface-2)',borderRadius:6}}>{item.document||'(vacío)'}</div><p>Validez manual: {item.validity==='explicit'?'petición clara':item.validity==='ambiguous'?'ambigua':'sin petición clara'}.</p></div>
  </Widget>;
}


export default function ColorCatalog({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ColorCatalogEnglish /> : <ColorCatalogSpanish />;
}
