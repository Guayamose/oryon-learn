import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Segmented, Slider, Widget } from '@/widgets/kit';
import styles from './inputs.module.css';
import { clean, carryData } from './arithmetic';

type Direction='izquierda'|'derecha'|'digitos';
export default function DigitGroupingArithmetic({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [a,setA]=useState('12345'),[b,setB]=useState('678'),[direction,setDirection]=useState<Direction>('derecha'),[width,setWidth]=useState(3),[column,setColumn]=useState(0);
 const valid=a.length>0&&b.length>0, sum=valid?(BigInt(a)+BigInt(b)).toString():'', data=valid?carryData(a,b):[], cols=valid?Math.max(a.length,b.length,sum.length):1;
 const selected=Math.min(column,cols-1), k=direction==='digitos'?1:width, record=data[selected]??{a:0,b:0,carryIn:0,digit:0,carryOut:0};
 function row(label:string,text:string){return <div style={{display:'flex',alignItems:'center',width:'max-content',minWidth:'100%'}}><strong style={{width:'1.7rem',flex:'0 0 1.7rem'}}>{label}</strong>{Array.from({length:cols},(_,j)=>{const p=j-(cols-text.length), digit=p>=0?text[p]:'', group=p<0?0:direction==='izquierda'?Math.floor(p/k):Math.floor((text.length-1-p)/k);return <span key={j} style={{boxSizing:'border-box',display:'inline-flex',width:'2rem',height:'2.2rem',justifyContent:'center',alignItems:'center',fontFamily:'monospace',fontSize:'1rem',borderBottom:cols-1-j===selected?'3px solid var(--viz-3)':'3px solid transparent',background:digit?`color-mix(in srgb, ${group%2?'var(--viz-2)':'var(--viz-1)'} 18%, var(--surface))`:'var(--surface)',borderRadius:'.2rem'}}>{digit}</span>})}</div>;}
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia la agrupación y la columna para seguir el acarreo de derecha a izquierda.")} onReset={()=>{setA('12345');setB('678');setDirection('derecha');setWidth(3);setColumn(0);}} controls={<>
  <Segmented label={tr("Agrupación de los dígitos")} value={direction} onChange={setDirection} options={[{value:'izquierda',label:tr("Izquierda")},{value:'derecha',label:tr("Derecha")},{value:'digitos',label:tr("Un dígito")}]}/>
  <Slider label={tr("Dígitos por grupo")} value={width} min={1} max={4} step={1} onChange={setWidth} format={x=>String(x)} disabled={direction==='digitos'}/>
  <Slider label="Columna desde las unidades" value={selected} min={0} max={Math.max(1,cols-1)} step={1} onChange={setColumn} format={x=>String(Math.min(x,cols-1))} disabled={!valid||cols===1}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Resultado exacto")}{""}</span><br/><strong style={{overflowWrap:'anywhere'}}>{valid?sum:tr("Introduce ambos números")}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Columna desde unidades")}{""}</span><br/><strong>{valid?selected:tr("Sin dato")}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Acarreo de salida")}{""}</span><br/><strong>{valid?record.carryOut:tr("Sin dato")}</strong></div></>}>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,240px),1fr))',gap:'.7rem'}}><label>{""}{tr("Primer sumando")}{""}<input className={styles.field} inputMode="numeric" maxLength={32} value={a} onChange={e=>setA(clean(e.target.value))} aria-label={tr("Primer sumando")}/></label><label>{""}{tr("Segundo sumando")}{""}<input className={styles.field} inputMode="numeric" maxLength={32} value={b} onChange={e=>setB(clean(e.target.value))} aria-label={tr("Segundo sumando")}/></label></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Solo enteros decimales no negativos, hasta 32 dígitos por operando. Las cifras se alinean por valor posicional, independientemente de la agrupación.")}{""}</p>
  {valid?<><div tabIndex={0} aria-label={tr("Suma alineada, desplázate horizontalmente para ver todas las columnas")} style={{overflowX:'auto',padding:'.5rem',border:'1px solid var(--line)',borderRadius:'.5rem'}}>{row('',a)}{row('+',b)}{row('=',sum)}</div><p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Columna")}{" "}{selected}: {record.a} + {record.b} + {record.carryIn} {" "}{tr("de acarreo =")}{" "}{record.a+record.b+record.carryIn}{""}{tr("; escribes")}{" "}{record.digit} {" "}{tr("y llevas")}{" "}{record.carryOut}.</p></>:<p role="status">{""}{tr("Introduce al menos un dígito en cada sumando.")}{""}</p>}
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Los colores alternan grupos dentro de cada número; la raya inferior indica la columna examinada. «Izquierda» y «derecha» fijan los límites al inicio o al final de cada secuencia numérica, no son salidas de un tokenizador entrenado. Los ceros iniciales se conservan en los operandos y el resultado usa su escritura decimal canónica. El cálculo usa enteros exactos, sin coma flotante.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("La alineación ilustra una posible dificultad, no garantiza que un modelo aprenda a sumar. La influencia de la tokenización numérica depende del modelo y la tarea: véase")}{" "}<a href="https://arxiv.org/abs/2402.14903">Tokenization counts</a>.</p>
 </Widget>;
}
