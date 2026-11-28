import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, Select, num } from '@/widgets/kit';

type Node = { probability: number; depth: number };
/** Compara masa cubierta usando un modelo explícito o un perfil medido limitado. */
export default function TreeBudget({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [mode,setMode]=useState<'toy'|'measured'>('toy');
  const [p,setP]=useState(0.7), [budget,setBudget]=useState(8);
  // Cuatro prefijos de test, antes del ajuste de las cabezas del laboratorio.
  const profile = [[4/4,0/4],[1/4,0/4],[0/1,0/1]];
  const children=(node:Node):Node[] => {
    if(mode==='measured' && node.depth>=profile.length) return [];
    const rates=mode==='toy' ? [p,1-p] : profile[node.depth];
    return rates.map(rate=>({probability:node.probability*rate,depth:node.depth+1}));
  };
  const root={probability:1,depth:0};
  const dynamic=[root]; let frontier=children(root);
  while(dynamic.length<budget && frontier.length){frontier.sort((a,b)=>b.probability-a.probability);const x=frontier.shift()!;dynamic.push(x);frontier.push(...children(x));}
  const breadth=[root]; let queue=children(root);
  while(breadth.length<budget && queue.length){const x=queue.shift()!;breadth.push(x);queue.push(...children(x));}
  const chain=[root];
  while(chain.length<budget){const next=children(chain[chain.length-1]);if(!next.length)break;chain.push(next[0]);}
  const covered=(nodes:Node[])=>nodes.slice(1).reduce((sum,node)=>sum+node.probability,0);
  return <Widget locale={locale} hint={tr("Cambia el modelo y el presupuesto. Cada nodo aporta su probabilidad de camino a la longitud cubierta.")} onReset={()=>{setMode('toy');setP(0.7);setBudget(8);}}
    controls={<><Select label={tr("Probabilidades")} value={mode} onChange={v=>{setMode(v);setBudget(8);}} options={[{value:'toy',label:tr("Modelo binario")},{value:'measured',label:tr("Perfil de cuatro prefijos")}]}/>{mode==='toy' && <Slider label={tr("Probabilidad de la rama más probable")} min={0.5} max={0.95} step={0.05} value={p} onChange={setP}/>}<Slider label={tr("Nodos incluido raíz")} min={2} max={mode==='toy'?20:15} step={1} value={budget} onChange={setBudget}/></>}
    readouts={<><Readout label={tr("Cadena")} value={num(covered(chain),2)}/><Readout label={tr("Por niveles")} value={num(covered(breadth),2)}/><Readout label={tr("Por probabilidad")} value={num(covered(dynamic),2)} emphasis/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Longitud esperada del prefijo cubierto")}{""}</p>{[[tr("Cadena"),covered(chain)],[tr("Por niveles"),covered(breadth)],[tr("Por probabilidad"),covered(dynamic)]].map(([name,v])=><div key={String(name)} style={{marginBottom:'.8rem'}}><div>{name}: {num(Number(v),2)}</div><div style={{height:14,background:'var(--surface-3)'}}><div style={{height:14,width:`${Math.min(100,Number(v)/budget*100)}%`,background:'var(--viz-1)'}}/></div></div>)}<p style={{color:'var(--ink-2)'}}>{mode==='toy' ? tr("Modelo binario independiente por nivel, sin coste de verificación ni token adicional. La barra se escala por el presupuesto.") : tr("Perfil antes del ajuste: intentos por profundidad 4, 4, 1; aciertos por rango (4, 0), (1, 0), (0, 0). Se reutilizan esas proporciones en cada contexto del nivel y se limita a tres niveles. Solo cuatro prefijos: es una ilustración, no una predicción fiable.")}</p></div>
  </Widget>;
}
