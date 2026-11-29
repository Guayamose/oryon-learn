import EncodersEnglish from './Encoders.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import {encoderData} from './modelData';
import {vectors} from './vectors';
import {Heat} from './Heat';
/** Puntuaciones y atención reales de dos modelos publicados sobre tres variantes explícitas. */
function EncodersSpanish(){
  const [variant,setVariant]=useState('0'),d=encoderData[Number(variant)];
  return <Widget layout="bottom" hint="Cambia el pasaje; el coseno y el logit se midieron con modelos distintos. La atención no es una explicación causal." onReset={()=>setVariant('0')}
    controls={<Segmented label="Variante del pasaje" value={variant} onChange={setVariant} options={[{value:'0',label:'Afirmación'},{value:'1',label:'Negación'},{value:'2',label:'Entidad'}]}/>}
    readouts={<><Readout label="Coseno del bi-encoder" value={num(d.cosine,3)}/><Readout label="Logit del cross-encoder" value={num(d.logit,3)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Consulta: Does aspirin reduce heart attack risk?</p><p>Pasaje: {d.passage}</p><p>Un bi-encoder codifica por separado; el cross-encoder procesa cada par junto. Para 1000 candidatos, el primero reutiliza 1000 vectores precalculados y el segundo evalúa 1000 pares.</p><p>Primeras ocho de 384 componentes normalizadas del bi-encoder; el coseno usa las 384:</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 19rem),1fr))',gap:'0.6rem'}}>
        {[['Consulta',vectors[0]],['Pasaje',vectors[Number(variant)+1]]].map(([label,v])=><div key={String(label)} style={{padding:'0.6rem',background:'var(--surface-2)',overflowWrap:'anywhere'}}><strong>{String(label)}</strong><br/>{(v as number[]).map(x=>num(x,3)).join('  ')}</div>)}
      </div>
      <p>Atención media de cabezas de la última capa: de tokens de consulta a tokens del pasaje. Cada fila también atiende a otros tokens que no se muestran, por lo que su suma visible no tiene por qué ser uno.</p></div>
    <Heat rows={d.queryTokens} cols={d.docTokens} values={d.attention} scale={5}/>
  </Widget>;
}


export default function Encoders({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <EncodersEnglish /> : <EncodersSpanish />;
}
