import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Segmented, Slider, Widget, fmtBytes, fmtCount, num, pct } from '@/widgets/kit';

type Family='GPT-2'|'Llama 3';
type Tying='atados'|'separados';
type Settings={v:number;d:number;layers:number;context:number;batch:number;tying:Tying};
const configs:Record<Family,Settings>={
 'GPT-2':{v:50257,d:768,layers:12,context:1024,batch:1,tying:'atados'},
 'Llama 3':{v:128256,d:4096,layers:32,context:8192,batch:1,tying:'separados'},
};
export default function VocabCostCalculator({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [family,setFamily]=useState<Family>('GPT-2'),[cfg,setCfg]=useState<Settings>(configs['GPT-2']);
 const choose=(f:Family)=>{setFamily(f);setCfg({...configs[f]});};
 const set=(name:keyof Settings,value:number|Tying)=>setCfg(old=>({...old,[name]:value}));
 const {v,d,layers,context,batch,tying}=cfg;
 // GPT-2: 4d² atención + 8d² MLP. Llama 3 8B: 2d² + 2d(d/4) + 3d(3.5d).
 const block=family==='GPT-2'?12*d*d:13*d*d;
 const vocab=(tying==='atados'?1:2)*v*d, blocks=layers*block;
 const headFlops=2*v*d, blockFlops=2*blocks, attentionFlops=2*layers*d*(context+1);
 const logitBytes=batch*context*v*2;
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia vocabulario, ancho y contexto para observar dónde crecen los parámetros, el cómputo y los logits.")} onReset={()=>choose('GPT-2')} controls={<>
  <Segmented label={tr("Arquitectura de referencia")} value={family} onChange={choose} options={[{value:'GPT-2',label:tr("GPT-2 pequeño")},{value:'Llama 3',label:'Llama 3 8B'}]}/>
  <Slider label={tr("Vocabulario V")} value={v} min={256} max={256000} step={1} onChange={x=>set('v',x)} format={x=>num(x,0)}/>
  <Slider label={tr("Ancho d")} value={d} min={256} max={8192} step={64} onChange={x=>set('d',x)} format={x=>fmtCount(x)}/>
  <Slider label={tr("Capas")} value={layers} min={1} max={64} step={1} onChange={x=>set('layers',x)} format={x=>String(x)}/>
  <Slider label={tr("Longitud T")} value={context} min={128} max={8192} step={128} onChange={x=>set('context',x)} format={x=>fmtCount(x)}/>
  <Slider label={tr("Secuencias por lote B")} value={batch} min={1} max={16} step={1} onChange={x=>set('batch',x)} format={x=>String(x)}/>
  <Segmented label={tr("Pesos de entrada y salida")} value={tying} onChange={x=>set('tying',x)} options={[{value:'atados',label:tr("Atados")},{value:'separados',label:tr("Separados")}]}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Parámetros del vocabulario")}{""}</span><br/><strong>{fmtCount(vocab)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Fracción estimada")}{""}</span><br/><strong>{pct(vocab/(vocab+blocks),1)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Logits BF16 del lote")}{""}</span><br/><strong>{fmtBytes(logitBytes)}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("El vocabulario introduce una tabla V × d y una proyección d × V. Atar pesos ahorra parámetros, pero la multiplicación de salida sigue calculándose. Las barras siguientes comparan costes de avance por token; no miden tiempo real.")}{""}</p>
  {[{label:tr("Proyección de salida"),value:headFlops,color:'var(--viz-1)'},{label:tr("Proyecciones y MLP de los bloques"),value:blockFlops,color:'var(--viz-2)'},{label:tr("Productos QK y atención × V"),value:attentionFlops,color:'var(--viz-3)'}].map(item=>{const total=headFlops+blockFlops+attentionFlops;return <div key={item.label} style={{marginBottom:'.65rem'}}><div style={{display:'flex',justifyContent:'space-between',gap:'.5rem',flexWrap:'wrap'}}><strong>{item.label}</strong><span>{fmtCount(item.value)} FLOPs · {pct(item.value/total,1)}</span></div><div style={{background:'var(--surface-3)',height:'.65rem',borderRadius:'.4rem',marginTop:'.2rem'}}><div style={{width:`${100*item.value/total}%`,height:'100%',background:item.color,borderRadius:'.4rem'}}/></div></div>})}
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Con esta configuración:")}{" "}{fmtCount(vocab)} {" "}{tr("parámetros de vocabulario y")}{" "}{fmtCount(blocks)} {" "}{tr("en matrices de bloques; el tensor completo de logits contiene B × T × V =")}{" "}{fmtCount(batch*context*v)} {" "}{tr("elementos.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Estimación: una multiplicación y una suma cuentan como 2 FLOPs. Por capa, GPT-2 usa 12d² parámetros matriciales; Llama 3 8B usa 13d² con atención agrupada (ancho KV d/4) y MLP SwiGLU de ancho 3,5d. Al mover d se mantienen esas proporciones. Las matrices de bloques cuestan 2L·P por token; los dos productos de atención causal cuestan 2Ld(T+1) por token al promediar todos los T prefijos. La cabeza cuesta 2Vd. Se excluyen normalizaciones, activaciones, softmax, sesgos, embeddings posicionales, almacenamiento temporal y backward. Es un modelo de operaciones, no la cuenta exacta ni el pico de memoria real.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Logits BF16: 2BTV bytes si se materializan todos; algunas implementaciones fusionadas evitan esa matriz, y al generar solo el último token se necesita menos. Valores iniciales:")}{" "}<a href="https://huggingface.co/openai-community/gpt2/blob/main/config.json">{""}{tr("GPT-2 pequeño")}{""}</a> y <a href="https://arxiv.org/html/2407.21783">Llama 3</a>{""}{tr("; sus matrices siguen el")}{" "}<a href="https://github.com/meta-llama/llama3/blob/main/llama/model.py">{""}{tr("código oficial")}{""}</a> {" "}{tr("y los tamaños del")}{" "}<a href="https://huggingface.co/NousResearch/Meta-Llama-3-8B/blob/main/config.json">{""}{tr("archivo de configuración de Llama 3 8B")}{""}</a>{""}{tr(". Tras mover controles, los valores son hipotéticos y pueden superar el contexto admitido por el checkpoint.")}{""}</p>
 </Widget>;
}
