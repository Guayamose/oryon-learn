import CascadeEnglish from './Cascade.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,ScatterPlot,num} from '@/widgets/kit';
import {cascadeData as data} from './cascadeData';
import {llmDepths} from './llmDepths';

/** Una consulta seleccionada, reordenaciones medidas y costes hipotéticos editables. */
function CascadeSpanish(){
  const [n,setN]=useState(20),[crossCost,setCrossCost]=useState(4),[llmCost,setLlmCost]=useState(300);
  const [depth,setDepth]=useState('0'),[order,setOrder]=useState('cross');
  function evaluate(size:number,llmDepth:number,inputOrder:string){
    const selected=data.candidates.slice(0,size);
    const ranked=[...selected].sort((a,b)=>b.cross-a.cross||a.id.localeCompare(b.id));
    const measurement=llmDepth && size===100 ? llmDepths.find(x=>x.depth===llmDepth && x.order===inputOrder) : undefined;
    if(measurement){
      const top=measurement.top.map(id=>ranked.find(d=>d.id===id)).filter((x):x is typeof ranked[number]=>!!x);
      const seen=new Set(top.map(d=>d.id));
      ranked.splice(0,ranked.length,...top,...ranked.filter(d=>!seen.has(d.id)));
    }
    const recall=selected.filter(d=>d.relevant).length/data.totalRelevant;
    const dcg=ranked.slice(0,10).reduce((s,d,i)=>s+(d.relevant?1/Math.log2(i+2):0),0);
    const ideal=Array.from({length:Math.min(10,data.totalRelevant)},(_,i)=>1/Math.log2(i+2)).reduce((a,b)=>a+b,0);
    const windows=measurement?.windows ?? 0;
    return {size,llmDepth:measurement?.depth ?? 0,recall,ndcg:dcg/ideal,cost:size*crossCost+windows*llmCost};
  }
  const current=evaluate(n,Number(depth),order);
  const all=[10,20,50,100].map(size=>evaluate(size,0,order));
  for(const d of [4,8,12]) all.push(evaluate(100,d,order));
  const frontier=all.filter(p=>!all.some(q=>q!==p&&q.cost<=p.cost&&q.ndcg>=p.ndcg&&(q.cost<p.cost||q.ndcg>p.ndcg)));
  return <Widget layout="bottom" hint="Las órdenes del LLM se midieron con 100 candidatos BM25. Los costes son supuestos editables." onReset={()=>{setN(20);setCrossCost(4);setLlmCost(300);setDepth('0');setOrder('cross');}}
    controls={<><Slider label="Candidatos al cross-encoder" value={n} min={10} max={100} step={10} onChange={v=>{setN(v);if(v!==100)setDepth('0');}}/><Slider label="Coste por par (ms)" value={crossCost} min={1} max={20} step={1} onChange={setCrossCost}/><Slider label="Coste por ventana LLM (ms)" value={llmCost} min={100} max={2000} step={100} onChange={setLlmCost}/><Segmented label="Candidatos al LLM" value={depth} onChange={v=>{setDepth(v);if(v!=='0')setN(100);}} options={[{value:'0',label:'Ninguno'},{value:'4',label:'4'},{value:'8',label:'8'},{value:'12',label:'12'}]}/><Segmented label="Orden de entrada del LLM" value={order} onChange={setOrder} options={[{value:'cross',label:'Cross-encoder'},{value:'inverso',label:'Invertido'}]}/></>}
    readouts={<><Readout label="Recall de candidatos" value={num(current.recall,3)}/><Readout label="nDCG@10" value={num(current.ndcg,3)}/><Readout label="Coste supuesto (ms)" value={String(current.cost)}/></>}>
    <p style={{padding:'1rem',color:'var(--ink)'}}>SciFact consulta {data.qid}: {data.query} Es un ejemplo seleccionado, no una media. Los seis órdenes corresponden a Qwen2.5-7B NF4 y ventanas de cuatro con paso dos. La frontera compara solo estas configuraciones; el coste supuesto suma pares y ventanas, sin recuperación inicial ni sobrecargas.</p>
    <ScatterPlot points={all.map(p=>({x:p.cost,y:p.ndcg,group:frontier.includes(p)?1:0,label:`${p.size} candidatos${p.llmDepth?` + LLM ${p.llmDepth}`:''}, recall ${num(p.recall,2)}`}))} groups={['Otras','Frontera para estos costes']} x={{label:'Coste supuesto (ms)'}} y={{label:'nDCG@10',domain:[0,1]}} height={260}/>
  </Widget>;
}


export default function Cascade({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <CascadeEnglish /> : <CascadeSpanish />;
}
