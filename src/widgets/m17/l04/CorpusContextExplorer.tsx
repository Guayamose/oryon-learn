import { useMemo, useState } from 'react';
import { Readout, Segmented, Select, Slider, Widget, num, r2 } from '@/widgets/kit';
import corpus from './quijote-capitulo-i.json';

type Mode = 'recuento' | 'pmi' | 'ppmi';
type Counts = { rows:Map<string,Map<string,number>>; columns:Map<string,number>; total:number };
const compareText=(a:string,b:string)=>a<b?-1:a>b?1:0;

function countPairs(window:string):Counts {
  const rows=new Map<string,Map<string,number>>(), columns=new Map<string,number>();
  let total=0;
  for (const doc of corpus.documents) for(let i=0;i<doc.length;i++) {
    const radius=window==='documento'?doc.length:Number(window);
    for(let j=Math.max(0,i-radius);j<=Math.min(doc.length-1,i+radius);j++) if(i!==j) {
      const row=rows.get(doc[i])??new Map<string,number>();
      row.set(doc[j],(row.get(doc[j])??0)+1); rows.set(doc[i],row);
      columns.set(doc[j],(columns.get(doc[j])??0)+1); total++;
    }
  }
  return {rows,columns,total};
}

function vectors(counts:Counts,mode:Mode,alpha:number) {
  const z=[...counts.columns.values()].reduce((sum,c)=>sum+Math.pow(c,alpha),0);
  const result=new Map<string,Map<string,number>>();
  for(const [word,row] of counts.rows){
    const rowTotal=[...row.values()].reduce((sum,c)=>sum+c,0), values=new Map<string,number>();
    for(const [context,count] of row){
      const pmi=Math.log((count/rowTotal)/(Math.pow(counts.columns.get(context)!,alpha)/z));
      const value=mode==='recuento'?count:mode==='pmi'?pmi:Math.max(0,pmi);
      if(value!==0) values.set(context,value);
    }
    result.set(word,values);
  }
  return result;
}

function neighborRanking(word:string, embeddings:Map<string,Map<string,number>>) {
  const selected=embeddings.get(word)??new Map<string,number>();
  const magnitude=(row:Map<string,number>)=>Math.sqrt([...row.values()].reduce((sum,x)=>sum+x*x,0));
  const base=magnitude(selected); if(base===0)return [];
  const scores:{word:string;score:number}[]=[];
  for(const [candidate,row] of embeddings){
    if(candidate===word)continue;
    const norm=magnitude(row); if(norm===0)continue;
    let dot=0; for(const [key,value] of selected)dot+=value*(row.get(key)??0);
    scores.push({word:candidate,score:dot/(base*norm)});
  }
  return scores.sort((a,b)=>b.score-a.score||compareText(a.word,b.word)).slice(0,10);
}

export default function CorpusContextExplorer(){
  const [window,setWindow]=useState('2'), [mode,setMode]=useState<Mode>('ppmi'), [alpha,setAlpha]=useState(.75);
  const [word,setWord]=useState('mancha'), [context,setContext]=useState('');
  const counts=useMemo(()=>countPairs(window),[window]);
  const embeddings=useMemo(()=>vectors(counts,mode,alpha),[counts,mode,alpha]);
  const neighbors=useMemo(()=>neighborRanking(word,embeddings),[word,embeddings]);
  const vocabulary=useMemo(()=>[...counts.rows.keys()].sort(compareText),[counts]);
  const row=counts.rows.get(word)??new Map<string,number>();
  const contexts=[...row.entries()].sort((a,b)=>b[1]-a[1]||compareText(a[0],b[0]));
  const chosen=row.has(context)?context:(contexts[0]?.[0]??'');
  const totalRow=[...row.values()].reduce((sum,c)=>sum+c,0);
  const z=[...counts.columns.values()].reduce((sum,c)=>sum+Math.pow(c,alpha),0);
  const points=contexts.map(([name,count])=>({name,count,frequency:counts.columns.get(name)!,
    pmi:Math.log((count/totalRow)/(Math.pow(counts.columns.get(name)!,alpha)/z))}));
  const minX=Math.min(...points.map(p=>Math.log10(p.frequency))),maxX=Math.max(...points.map(p=>Math.log10(p.frequency)));
  const minY=Math.min(0,...points.map(p=>p.pmi)),maxY=Math.max(0,...points.map(p=>p.pmi));
  const x=(v:number)=>r2(46+276*(Math.log10(v)-minX)/(maxX-minX||1));
  const y=(v:number)=>r2(153-120*(v-minY)/(maxY-minY||1));
  const selected=points.find(point=>point.name===chosen);
  const reset=()=>{setWindow('2');setMode('ppmi');setAlpha(.75);setWord('mancha');setContext('');};
  return <Widget layout="bottom" ariaLabel="Vecinos y PMI en un capítulo real" onReset={reset}
    hint="Cambia la ventana, el peso y la palabra; compara sus vecinos y el efecto de la marginal suavizada.">
    <div style={{display:'grid',gap:10}}>
      <Select<string> label="Ventana a cada lado" value={window} onChange={setWindow} options={[
        ...Array.from({length:10},(_,i)=>({value:String(i+1),label:String(i+1)})),{value:'documento',label:'Párrafo entero'}]}/>
      <Segmented<Mode> label="Representación de las filas" value={mode} onChange={setMode} options={[
        {value:'recuento',label:'Recuento'},{value:'pmi',label:'PMI observada'},{value:'ppmi',label:'PPMI'}]}/>
      <Slider label="Exponente de contexto α" min={.5} max={1} step={.05} value={alpha} onChange={setAlpha} format={value=>num(value,2)}/>
      <Select<string> label="Palabra focal" value={word} onChange={setWord} options={vocabulary.map(value=>({value,label:value}))}/>
      <Select<string> label="Contexto para inspeccionar" value={chosen} onChange={setContext} options={contexts.map(([value])=>({value,label:value}))}/>
    </div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Primera parte, capítulo I de <a href={corpus.source}>El Quijote, Gutenberg 2000</a>: {corpus.documents.length} párrafos, {corpus.documents.reduce((sum,doc)=>sum+doc.length,0)} tokens y {vocabulary.length} tipos en esta representación. Los párrafos son documentos separados, no se forman pares entre ellos; los signos también son tokens. La selección y el hash se explican en la lección.</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:10}}><Readout label="Pares de la ventana" value={String(counts.total)}/><Readout label="Pareja elegida" value={selected?`${selected.count} veces`:'Sin pares'}/><Readout label="PMI de la pareja" value={selected?num(selected.pmi,3):'Indefinida'} emphasis/></div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Cada punto es un contexto observado de «{word}». El eje horizontal muestra su frecuencia como contexto, en escala logarítmica; el vertical muestra PMI con la marginal suavizada.</p>
    {points.length>0&&<svg viewBox="0 0 350 190" role="img" aria-label="PMI frente a frecuencia para los contextos observados; el selector y la tabla muestran valores" style={{width:'100%',height:'auto',display:'block',maxWidth:600}}>
      <line x1="46" x2="322" y1="153" y2="153" stroke="var(--line)"/><line x1="46" x2="46" y1="33" y2="153" stroke="var(--line)"/>
      {minY<0&&maxY>0&&<line x1="46" x2="322" y1={y(0)} y2={y(0)} stroke="var(--line)" strokeDasharray="4 3"/>}
      {points.map(point=><circle key={point.name} cx={x(point.frequency)} cy={y(point.pmi)} r={point.name===chosen?5:3} fill={point.name===chosen?'var(--viz-3)':'var(--viz-1)'}><title>{`${point.name}: ${point.count} pares, PMI ${num(point.pmi,3)}`}</title></circle>)}
      <text x="46" y="171" fill="var(--ink-2)" fontSize="10">{num(10**minX,0)}</text><text x="322" y="171" textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(10**maxX,0)}</text><text x="5" y="35" fill="var(--ink-2)" fontSize="10">{num(maxY,2)}</text><text x="5" y="153" fill="var(--ink-2)" fontSize="10">{num(minY,2)}</text><text x="184" y="187" textAnchor="middle" fill="var(--ink-2)" fontSize="11">Frecuencia de contexto, escala log</text>
    </svg>}
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>Vecino por coseno</th><th scope="col" style={{textAlign:'right'}}>Coseno</th></tr></thead><tbody>{neighbors.map(item=><tr key={item.word} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left'}}>{item.word}</th><td style={{textAlign:'right'}}>{num(item.score,3)}</td></tr>)}</tbody></table>{!neighbors.length&&<p>La fila no tiene norma positiva; el coseno no está definido.</p>}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Se excluye la posición focal, pero otras apariciones del mismo token sí cuentan. Para PMI solo se almacenan pares observados y las coordenadas ausentes se representan como cero en el vector de características; eso no convierte su PMI empírica en cero. PPMI recorta valores negativos. La marginal qα se recalcula al cambiar la ventana. Los vecinos de un único capítulo no garantizan sinonimia ni categoría gramatical.</p>
  </Widget>;
}
