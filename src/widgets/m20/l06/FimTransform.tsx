import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Button, Segmented, Slider, Widget, rng } from '@/widgets/kit';
import { fim, type FimMode } from './lib';

type Unit='lineas'|'caracteres';
const CODE='def saludo(nombre):\n    mensaje = "Hola, " + nombre\n    return mensaje\n\nprint(saludo("Ana"))\n';
const splitUnits=(u:Unit)=>u==='caracteres'?Array.from(CODE):(CODE.match(/[^\n]*\n|[^\n]+$/g)??[]);
const box={whiteSpace:'pre-wrap' as const,overflowWrap:'anywhere' as const,padding:'.6rem',border:'1px solid var(--line)',borderRadius:'.4rem',background:'var(--surface-2)',fontFamily:'monospace'};
export default function FimTransform({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [unit,setUnit]=useState<Unit>('lineas'),[mode,setMode]=useState<FimMode>('PSM'),[start,setStart]=useState(1),[end,setEnd]=useState(3),[seed,setSeed]=useState(601);
 const pieces=splitUnits(unit),a=Math.min(start,pieces.length),b=Math.max(a,Math.min(end,pieces.length)),prefix=pieces.slice(0,a).join(''),middle=pieces.slice(a,b).join(''),suffix=pieces.slice(b).join('');
 const out=fim({prefix,middle,suffix},mode),count=b-a,unitLabel=unit==='lineas'?(count===1?tr("línea"):tr("líneas")):(count===1?tr("punto de código"):tr("puntos de código"));
 const changeUnit=(u:Unit)=>{setUnit(u);if(u==='lineas'){setStart(1);setEnd(3);}else{setStart(12);setEnd(32);}};
 const sample=()=>{const next=seed+1,r=rng(next),x=r.int(0,pieces.length),y=r.int(0,pieces.length);setSeed(next);setStart(Math.min(x,y));setEnd(Math.max(x,y));};
 return <Widget locale={locale} layout="bottom" hint={tr("Corta el documento, cambia el orden y compara lo que se entrega con lo que se debe completar.")} onReset={()=>{setUnit('lineas');setMode('PSM');setStart(1);setEnd(3);setSeed(601);}} controls={<>
  <Segmented label={tr("Formato")} value={mode} onChange={setMode} options={[{value:'PSM',label:'PSM'},{value:'SPM',label:'SPM'}]}/>
  <Segmented label={tr("Unidad de corte")} value={unit} onChange={changeUnit} options={[{value:'lineas',label:tr("Líneas")},{value:'caracteres',label:tr("Puntos de código")}]}/>
  <Slider label={tr("Inicio del medio")} value={a} min={0} max={pieces.length} step={1} onChange={x=>{setStart(x);if(x>b)setEnd(x);}} format={v=>String(v)}/>
  <Slider label={tr("Fin del medio")} value={b} min={0} max={pieces.length} step={1} onChange={x=>{setEnd(x);if(x<a)setStart(x);}} format={v=>String(v)}/>
  <Button onClick={sample}>{""}{tr("Otros cortes")}{""}</Button>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Medio")}{""}</span><br/><strong>{count} {unitLabel}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Semilla de cortes")}{""}</span><br/><strong>{seed}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Reconstrucción")}{""}</span><br/><strong>{out.reconstructed===CODE?tr("Exacta"):'Error'}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Los cortes marcan el contenido a completar en el documento original. Un punto de código no divide una pareja sustituta UTF-16; aun así, puede separar un grafema compuesto.")}{""}</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:'.6rem'}}>{[{name:tr("Prefijo"),value:prefix,color:'var(--viz-1)'},{name:tr("Medio"),value:middle,color:'var(--viz-2)'},{name:tr("Sufijo"),value:suffix,color:'var(--viz-3)'}].map(x=><div key={x.name} style={{border:`1px solid ${x.color}`,borderRadius:'.4rem',padding:'.6rem',minWidth:0}}><strong>{x.name}</strong><pre style={box}>{x.value||'∅'}</pre></div>)}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Contexto de inferencia entregado al modelo:")}{""}</p><pre style={box}>{out.prompt}</pre>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Continuación objetivo, no una generación medida:")}{""}</p><pre style={box}>{out.target}</pre>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("PSM usa PRE, prefijo, SUF, sufijo, MID y medio. En la variante SPM del")}{" "}<a href="https://arxiv.org/html/2207.14255#A4">{""}{tr("apéndice D de FIM")}{""}</a>{""}{tr(", PRE y SUF preceden al sufijo, MID precede al prefijo y el medio se concatena después del prefijo. El límite entre ambos se conoce porque el prefijo forma parte del contexto; el flujo por sí solo no lo marca. EOT indica el final de la continuación.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Aquí las cadenas PRE, SUF, MID y EOT representan tokens especiales distintos del texto; la reconstrucción usa las tres partes y su límite conocido. Los cortes por línea preservan sus saltos y los cortes por punto de código no se presentan como cortes reales de un tokenizador.")}{""}</p>
 </Widget>;
}
