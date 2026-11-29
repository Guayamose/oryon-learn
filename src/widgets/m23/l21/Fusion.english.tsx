import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
const docs=['A','B','C','D','E'],relevance=[3,1,2,0,0],dense=[.2,.9,.8,.7,.1];
const ranks=(x:number[])=>x.map((v,i)=>({v,i})).sort((a,b)=>b.v-a.v||a.i-b.i).reduce((out,item,rank)=>(out[item.i]=rank+1,out),[] as number[]);
function normalize(x:number[],mode:string){
  if(mode==='minmax'){const lo=Math.min(...x),hi=Math.max(...x);return x.map(v=>hi===lo?0:(v-lo)/(hi-lo));}
  const mean=x.reduce((a,b)=>a+b,0)/x.length,std=Math.sqrt(x.reduce((s,v)=>s+(v-mean)**2,0)/x.length);
  return x.map(v=>std?(v-mean)/std:0);
}
/** Puntuaciones y relevancias de ejemplo explícitas; no son mediciones de corpus. */
export default function Fusion(){
  const [k,setK]=useState(10),[weight,setWeight]=useState(.5),[outlier,setOutlier]=useState(10),[method,setMethod]=useState('rrf');
  const result=useMemo(()=>{
    const lex=[9,outlier,1,7,0],lr=ranks(lex),dr=ranks(dense),a=normalize(lex,method),b=normalize(dense,method);
    const scores=docs.map((_,i)=>method==='rrf'?weight/(k+lr[i])+(1-weight)/(k+dr[i]):weight*a[i]+(1-weight)*b[i]);
    const ranking=docs.map((_,i)=>i).sort((x,y)=>scores[y]-scores[x]||x-y);
    const dcg=(r:number[])=>r.reduce((s,i,j)=>s+(2**relevance[i]-1)/Math.log2(j+2),0);
    const ideal=docs.map((_,i)=>i).sort((a,b)=>relevance[b]-relevance[a]);
    return {lex,lr,dr,scores,ranking,ndcg:dcg(ranking)/dcg(ideal)};
  },[k,weight,outlier,method]);
  return <Widget locale="en" layout="bottom" hint="The extreme score changes the lexical scale without altering its order. Relevances and scores are an explicit example." onReset={()=>{setK(10);setWeight(.5);setOutlier(10);setMethod('rrf');}}
    controls={<><Segmented label="Fusion" value={method} onChange={setMethod} options={[{value:'rrf',label:'RRF'},{value:'minmax',label:"Min-max"},{value:'z',label:'Z'}]}/><Slider label="k constant of RRF" value={k} min={1} max={60} step={1} onChange={setK}/><Slider label="Lexical weight" value={weight} min={0} max={1} step={.05} onChange={setWeight}/><Slider label="Lexical score of B" value={outlier} min={10} max={100} step={5} onChange={setOutlier}/></>}
    readouts={<><Readout label="Fused ranking" value={result.ranking.map(i=>docs[i]).join(' → ')}/><Readout label="nDCG@10 (five documents)" value={num(result.ndcg,3)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p style={{fontSize:'0.8rem',color:'var(--ink-2)'}}>Slide the table horizontally to see all columns.</p><div tabIndex={0} aria-label="Scrollable table" style={{overflowX:'auto'}}><table style={{display:'table',width:'100%',minWidth:480,maxWidth:'none',textAlign:'left',fontVariantNumeric:'tabular-nums'}}><thead><tr><th>Doc.</th><th>Relevance</th><th>Lexical / rank</th><th>Dense / rank</th><th>Fusion</th></tr></thead><tbody>{docs.map((d,i)=><tr key={d}><td>{d}</td><td>{relevance[i]}</td><td>{result.lex[i]} / {result.lr[i]}</td><td>{num(dense[i],2)} / {result.dr[i]}</td><td>{num(result.scores[i],3)}</td></tr>)}</tbody></table></div></div>
  </Widget>;
}
