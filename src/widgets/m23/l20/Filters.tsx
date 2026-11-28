import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
import {build,points,dist,search,type V} from './graph';

const index=build(4);
const queries:V[]=Array.from({length:16},(_,i)=>[-2+4*(i%4)/3,-2+4*Math.floor(i/4)/3]);
/** Compara tres estrategias sobre los mismos puntos, filtros y consultas deterministas. */
export default function Filters({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fraction,setFraction]=useState(0.2),[correlation,setCorrelation]=useState('independent'),[candidateCount,setCandidateCount]=useState(10);
  const result=useMemo(()=>{
    const order=points.map((p,i)=>({i,key:correlation==='geometry'?p[0]:((i*53)%97)})).sort((a,b)=>a.key-b.key||a.i-b.i);
    const allow=new Set(order.slice(0,Math.max(3,Math.round(points.length*fraction))).map(x=>x.i));
    let post=0,during=0,workPost=0,workDuring=0;
    for(const q of queries){
      const truth=[...allow].sort((a,b)=>dist(points[a],q)-dist(points[b],q)||a-b).slice(0,3);
      let ep=index.entry;
      for(let l=index.layers.length-1;l>0;l--)ep=search(q,ep,index.layers[l],1).best[0];
      const a=search(q,ep,index.layers[0],Math.max(candidateCount,3));
      const b=search(q,ep,index.layers[0],30,i=>allow.has(i));
      const ids=a.best.filter(i=>allow.has(i)).slice(0,3), filtered=b.best.slice(0,3);
      post+=ids.filter(i=>truth.includes(i)).length/3;during+=filtered.filter(i=>truth.includes(i)).length/3;
      workPost+=a.visited.length;workDuring+=b.visited.length;
    }
    return {n:allow.size,post:post/queries.length,during:during/queries.length,workPost:workPost/queries.length,workDuring:workDuring/queries.length};
  },[fraction,correlation,candidateCount]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Compare against exact search within the allowed set. The simulation uses 90 points and 16 fixed queries." : "Compara contra la búsqueda exacta dentro del conjunto permitido. La simulación tiene 90 puntos y 16 consultas fijas."} onReset={()=>{setFraction(.2);setCorrelation('independent');setCandidateCount(10);}}
    controls={<><Slider label={en ? "Allowed fraction" : "Fracción permitida"} value={fraction} min={.05} max={1} step={.05} onChange={setFraction}/><Slider label={en ? "Candidates for postfilter" : "Candidatos para posfiltro"} value={candidateCount} min={3} max={60} step={1} onChange={setCandidateCount}/><Segmented label={en ? "Metadata" : "Metadato"} value={correlation} onChange={setCorrelation} options={[{value:'independent',label:(en ? 'Dispersed' : 'Disperso')},{value:'geometry',label:(en ? 'Clustered' : 'Agrupado')}]}/></>}
    readouts={<><Readout label={en ? "Allowed documents" : "Documentos permitidos"} value={String(result.n)}/><Readout label={en ? "Queries" : "Consultas"} value="16"/></>}>
    <div style={{overflowX:'auto',padding:'1rem',color:'var(--ink)'}}><table style={{width:'100%',textAlign:'left',fontVariantNumeric:'tabular-nums'}}><thead><tr><th>{en ? "Strategy" : "Estrategia"}</th><th>Recall@3</th><th>{en ? "Base-layer distances" : "Distancias en capa base"}</th></tr></thead><tbody>
      <tr><td>{en ? "Exact prefilter" : "Prefiltro exacto"}</td><td>1.000</td><td>{result.n}</td></tr>
      <tr><td>{en ? "Postfilter" : "Posfiltro"}</td><td>{num(result.post,3)}</td><td>{num(result.workPost,1)}</td></tr>
      <tr><td>{en ? "Filter during traversal, ef 30" : "Filtro durante recorrido, ef 30"}</td><td>{num(result.during,3)}</td><td>{num(result.workDuring,1)}</td></tr>
    </tbody></table></div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Traversal may pass through disallowed nodes. Only base-layer distances are counted, not descent distances. A postfilter may return fewer than three results." : "El recorrido puede atravesar nodos no permitidos. Se cuentan solo distancias de la capa base, no las del descenso. Un posfiltro puede devolver menos de tres resultados."}</p>
  </Widget>;
}
