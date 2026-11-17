import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';

// Ejemplo sintético: cada dimensión cuenta palabras de un tema conocido.
const vocabulary=[['café','té','bebida'],['reunión','martes','agenda'],['documento','ruta','archivo'],['música','violín','concierto']];
const memories=[
  {id:'A',text:'Laura prefiere té.',age:8,importance:7},
  {id:'B',text:'La reunión será el martes.',age:3,importance:6},
  {id:'C',text:'La ruta del documento está en el archivo.',age:6,importance:8},
  {id:'D',text:'Laura practica violín antes del concierto.',age:1,importance:4},
  {id:'E',text:'Laura ahora prefiere café.',age:0,importance:9},
];
function embed(text:string){const tokens=text.toLocaleLowerCase('es').match(/[\p{L}\p{N}]+/gu)??[];return vocabulary.map(group=>tokens.filter(t=>group.includes(t)).length);}
function cosine(a:number[],b:number[]){const x=Math.hypot(...a),y=Math.hypot(...b);return x&&y?a.reduce((s,v,i)=>s+v*b[i],0)/(x*y):0;}
function scale(x:number[]){const lo=Math.min(...x),hi=Math.max(...x);return x.map(v=>hi===lo?0:(v-lo)/(hi-lo));}
export default function MemoryScore(){
  const [query,setQuery]=useState('bebida'),[wr,setWr]=useState(1),[wi,setWi]=useState(1),[wv,setWv]=useState(1),[decay,setDecay]=useState(.9);
  const ranked=useMemo(()=>{
    const q=embed(query),recency=scale(memories.map(m=>decay**m.age)),importance=scale(memories.map(m=>m.importance)),relevance=scale(memories.map(m=>cosine(embed(m.text),q)));
    return memories.map((m,i)=>({...m,r:recency[i],u:importance[i],v:relevance[i],score:wr*recency[i]+wi*importance[i]+wv*relevance[i],i})).sort((a,b)=>b.score-a.score||a.i-b.i);
  },[query,wr,wi,wv,decay]);
  const recognized=embed(query).some(x=>x>0);
  return <Widget layout="bottom" hint="Datos sintéticos y vector de cuatro temas definido en la figura; no es una evaluación de embeddings entrenados." onReset={()=>{setQuery('bebida');setWr(1);setWi(1);setWv(1);setDecay(.9);}}
    controls={<><label style={{display:'grid',gap:8}}>Situación<input type="text" value={query} onChange={e=>setQuery(e.target.value)} style={{background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--border)',borderRadius:6,padding:8,font:'inherit'}}/></label><Slider label="Peso recencia" value={wr} min={0} max={2} step={.25} onChange={setWr}/><Slider label="Peso importancia" value={wi} min={0} max={2} step={.25} onChange={setWi}/><Slider label="Peso relevancia" value={wv} min={0} max={2} step={.25} onChange={setWv}/><Slider label="Decaimiento" value={decay} min={.5} max={1} step={.05} onChange={setDecay}/></>}
    readouts={<><Readout label="Primer recuerdo" value={ranked[0].id}/><Readout label="Puntuación" value={num(ranked[0].score,3)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Escribe palabras de los temas bebida, reunión, documento o música. El vector cuenta coincidencias con un vocabulario pequeño; no entiende sinónimos que no estén en él.</p>
      {!recognized&&<p>No hay términos del vocabulario: todos los cosenos valen cero y solo actúan los otros pesos.</p>}
      <ol>{ranked.map(m=><li key={m.id}><strong>{m.id}. {m.text}</strong> Edad {m.age}, importancia {m.importance}; recencia {num(m.r,2)}, importancia normalizada {num(m.u,2)}, relevancia {num(m.v,2)}; total {num(m.score,2)}.</li>)}</ol>
      <p>La preferencia antigua y la nueva compiten: elegir por puntuación no resuelve automáticamente la contradicción.</p>
    </div>
  </Widget>;
}
