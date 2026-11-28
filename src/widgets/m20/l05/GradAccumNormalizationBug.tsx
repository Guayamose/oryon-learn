import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Segmented, Slider, Widget, num } from '@/widgets/kit';

type Mode='micro'|'global';
export default function GradAccumNormalizationBug({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [n1,setN1]=useState(1),[n2,setN2]=useState(9),[mode,setMode]=useState<Mode>('micro');
 const loss1=-Math.log(.75),loss2=-Math.log(.25),g1=-.25,g2=.75,total=n1+n2;
 const meanMicro=(loss1+loss2)/2,meanGlobal=(n1*loss1+n2*loss2)/total;
 const gradMicro=(g1+g2)/2,gradGlobal=(n1*g1+n2*g2)/total;
 const w1=mode==='micro'?1/(2*n1):1/total,w2=mode==='micro'?1/(2*n2):1/total,max=Math.max(w1,w2);
 const loss=mode==='micro'?meanMicro:meanGlobal,gradient=mode==='micro'?gradMicro:gradGlobal;
 const rows=[{label:tr("Token del micro-lote 1"),n:n1,w:w1,color:'var(--viz-1)'},{label:tr("Token del micro-lote 2"),n:n2,w:w2,color:'var(--viz-2)'}];
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia los tamaños y compara cuánto pesa cada token en la actualización.")} onReset={()=>{setN1(1);setN2(9);setMode('micro');}} controls={<>
  <Slider label={tr("Tokens válidos en micro-lote 1")} value={n1} min={1} max={100} step={1} onChange={setN1} format={v=>String(v)}/>
  <Slider label={tr("Tokens válidos en micro-lote 2")} value={n2} min={1} max={100} step={1} onChange={setN2} format={v=>String(v)}/>
  <Segmented label={tr("Normalización")} value={mode} onChange={setMode} options={[{value:'micro',label:tr("Media de micro-lotes")},{value:'global',label:tr("Media por token")}]}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Pérdida elegida")}{""}</span><br/><strong>{num(loss,4)} nats / token</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Gradiente elegido")}{""}</span><br/><strong>{num(gradient,4)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Gradiente del lote completo")}{""}</span><br/><strong>{num(gradGlobal,4)}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Dos micro-lotes comparten un parámetro escalar θ = ln 3: el modelo Bernoulli asigna p(1) = 0,75. En el primero todos los objetivos son 1; en el segundo son 0. Sus gradientes por token son −0,25 y +0,75 respectivamente.")}{""}</p>
  <div style={{display:'grid',gap:'.7rem'}}>{rows.map(row=><div key={row.label} style={{border:'1px solid var(--line)',borderRadius:'.45rem',padding:'.6rem'}}><div style={{display:'flex',justifyContent:'space-between',gap:'.5rem',flexWrap:'wrap'}}><strong>{row.label}</strong><span>{row.n} {row.n===1?'token':'tokens'} {" "}{tr("· peso individual")}{" "}{num(row.w,5)}</span></div><div style={{height:'.6rem',background:'var(--surface-3)',borderRadius:'.3rem',marginTop:'.35rem'}}><div style={{width:`${100*row.w/max}%`,height:'100%',background:row.color,borderRadius:'.3rem'}}/></div></div>)}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Las barras comparan el peso de un token individual con el mayor peso de los dos grupos; su tamaño no representa el número total de tokens del micro-lote.")}{""}</p>
  <div style={{overflowX:'auto'}} tabIndex={0} aria-label={tr("Comparación de las normalizaciones")}><table style={{borderCollapse:'collapse',width:'100%',minWidth:'420px',fontSize:'var(--text-sm)'}}><thead><tr><th style={{textAlign:'left',padding:'.4rem',borderBottom:'1px solid var(--line)'}}>{""}{tr("Cálculo")}{""}</th><th style={{textAlign:'right',padding:'.4rem',borderBottom:'1px solid var(--line)'}}>{""}{tr("Pérdida")}{""}</th><th style={{textAlign:'right',padding:'.4rem',borderBottom:'1px solid var(--line)'}}>{""}{tr("Gradiente")}{""}</th></tr></thead><tbody><tr><th scope="row" style={{textAlign:'left',padding:'.4rem'}}>{""}{tr("Media de dos medias")}{""}</th><td style={{textAlign:'right',padding:'.4rem'}}>{num(meanMicro,4)}</td><td style={{textAlign:'right',padding:'.4rem'}}>{num(gradMicro,4)}</td></tr><tr><th scope="row" style={{textAlign:'left',padding:'.4rem'}}>{""}{tr("Media de todos los tokens")}{""}</th><td style={{textAlign:'right',padding:'.4rem'}}>{num(meanGlobal,4)}</td><td style={{textAlign:'right',padding:'.4rem'}}>{num(gradGlobal,4)}</td></tr></tbody></table></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("La primera opción asigna peso 1/(2n₁) o 1/(2n₂) a cada token; la segunda asigna 1/(n₁+n₂) a todos. Para acumular correctamente, suma las pérdidas de tokens válidos de ambos micro-lotes y divide por el número global de tokens; después acumula sus gradientes con ese denominador común. La comparación supone el mismo θ en ambos cálculos y ninguna actualización intermedia.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Aquí, con 1 y 9 tokens, la media de medias da pérdida")}{" "}{num((loss1+loss2)/2,4)} {" "}{tr("y gradiente 0,2500; la media global da pérdida")}{" "}{num((loss1+9*loss2)/10,4)} {" "}{tr("y gradiente 0,6500. Con tamaños iguales las dos coinciden. La diferencia depende también de los gradientes de los grupos: longitudes desiguales por sí solas no garantizan un error distinto de cero.")}{""}</p>
 </Widget>;
}
