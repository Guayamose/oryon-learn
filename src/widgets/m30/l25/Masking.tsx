import MaskingEnglish from './Masking.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './defenses.json';
const methods=['PGD','BPDA','BPDA + EOT','Transferencia','Puntuaciones'] as const;
function MaskingSpanish(){
 const [i,setI]=useState(0),[j,setJ]=useState(0),row=data.results[i],method=methods[j],value=row.methods[method],signal=row.methods.Puntuaciones<row.methods.PGD;
 return <Widget hint="Selecciona defensa y ataque. Son resultados medidos previamente, no una ejecución nueva." onReset={()=>{setI(0);setJ(0)}} controls={<><Slider label="Defensa (índice)" min={0} max={4} step={1} value={i} onChange={setI}/><Slider label="Ataque (índice)" min={0} max={4} step={1} value={j} onChange={setJ}/></>} readouts={<><Readout label="Defensa" value={row.name}/><Readout label="Ataque" value={method} emphasis/><Readout label="Exactitud limpia" value={`${num(row.clean*100,1)} %`}/><Readout label="Exactitud conjunta" value={`${num(value*100,1)} %`}/><Readout label="Alerta de gradiente" value={signal?'sí':'no detectada'}/></>}>
 <div style={{padding:'1rem'}}><p>Exactitud conjunta por ataque: limpia y atacada deben acertar en cada realización.</p>{methods.map((name,k)=>{const v=row.methods[name];return <div key={name} style={{display:'grid',gridTemplateColumns:'6.8rem 1fr 3.6rem',gap:'.5rem',alignItems:'center',margin:'.45rem 0',fontSize:'.8rem'}}><span>{name}</span><span style={{height:'.8rem',background:'var(--surface-2)',borderRadius:4}}><span style={{display:'block',height:'100%',width:`${r2(v*100)}%`,background:k===j?'var(--viz-2)':'var(--viz-1)',borderRadius:4}}/></span><span>{num(v*100,1)} %</span></div>})}<p style={{color:'var(--ink-2)'}}>40 imágenes de dígitos, ε = 0.15 en L∞, 12 pasos; evaluación con ocho realizaciones emparejadas. La alerta compara puntuaciones con PGD ingenuo: es una señal, no un diagnóstico definitivo. JPEG y redimensionado convierten a enteros; BPDA sustituye su derivada por identidad.</p></div></Widget>
}


export default function Masking({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <MaskingEnglish /> : <MaskingSpanish />;
}
