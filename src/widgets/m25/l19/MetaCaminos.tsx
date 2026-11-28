import { useState } from 'react';
import { Widget, Segmented, Readout, useNarrow } from '@/widgets/kit';

type Path = 'apa' | 'apcpa' | 'aptpa';
type Author = 'Ada' | 'Beto' | 'Cora';
const authors: Author[]=['Ada','Beto','Cora'];
// Tres autores, cuatro artículos, dos congresos y dos temas.
const A=[[1,1,0,0],[0,1,1,0],[0,0,0,1]];
const C=[[1,0],[0,1],[1,0],[0,1]];
const T=[[1,0],[1,1],[0,1],[0,1]];
const tr=(m:number[][])=>m[0].map((_,j)=>m.map(row=>row[j]));
const mul=(a:number[][],b:number[][])=>a.map(row=>b[0].map((_,j)=>row.reduce((s,v,k)=>s+v*b[k][j],0)));
const data:Record<Path,{label:string,matrix:number[][]}>={
  apa:{label:'Autor → artículo → autor',matrix:mul(A,tr(A))},
  apcpa:{label:'Autor → artículo → congreso → artículo → autor',matrix:mul(mul(mul(A,C),tr(C)),tr(A))},
  aptpa:{label:'Autor → artículo → tema → artículo → autor',matrix:mul(mul(mul(A,T),tr(T)),tr(A))},
};
export default function MetaCaminos({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [path,setPath]=useState<Path>('apa'); const [author,setAuthor]=useState<Author>('Ada');
  const narrow=useNarrow();
  const row=authors.indexOf(author), matrix=data[path].matrix;
  return <Widget locale={locale} hint={en?"Choose a metapath and author; the matrix counts walks, not normalized similarity.":"Elige un metacamino y un autor; la matriz cuenta recorridos, no similitud normalizada."} onReset={()=>{setPath('apa');setAuthor('Ada');}}
    controls={<><Segmented label={en?"Metapath":"Metacamino"} value={path} onChange={setPath} options={[{value:'apa',label:en?'Coauthorship':'Coautoría'}, {value:'apcpa',label:en?'Conference':'Congreso'}, {value:'aptpa',label:en?'Topic':'Tema'}]} /><Segmented label={en?"Starting author":"Autor inicial"} value={author} onChange={setAuthor} options={authors.map(value=>({value,label:value}))} /></>}
    readouts={<>{authors.map((name,j)=><Readout key={name} label={`${author} → ${name}`} value={String(matrix[row][j])} />)}</>}
  >
    <div style={{padding:'1rem',color:'var(--ink)'}}><p style={{margin:'0 0 0.8rem'}}>{en?({apa:'Author → paper → author',apcpa:'Author → paper → conference → paper → author',aptpa:'Author → paper → topic → paper → author'} as Record<Path,string>)[path]:data[path].label}</p>
      <svg viewBox="0 0 460 120" role="img" aria-label={en?"Schema: author writes paper, paper appears at conference and covers topic":"Esquema: autor escribe artículo, artículo aparece en congreso y trata un tema"} style={{width:'100%',height:'auto',maxHeight:'10rem'}}>
        <path d="M 110 60 L 165 60 M 260 55 L 325 28 M 260 65 L 325 92" stroke="var(--ink-2)" strokeWidth="2" fill="none" />
        {[[15,40,'Autor'],[165,40,'Artículo'],[325,8,'Congreso'],[325,72,'Tema']].map(([x,y,label])=><g key={String(label)}><rect x={x} y={y} width="95" height="40" rx="8" fill="var(--viz-surface)" stroke="var(--ink-2)" /><text x={Number(x)+47.5} y={Number(y)+27} textAnchor="middle" fontSize={narrow?20:16} fill="var(--ink)">{en?({'Autor':'Author','Artículo':'Paper','Congreso':'Conference','Tema':'Topic'} as Record<string,string>)[String(label)]||label:label}</text></g>)}
      </svg>
      <table style={{width:'100%',borderCollapse:'collapse',textAlign:'center'}} aria-label={en?"Number of walks per author pair":"Número de recorridos por par de autores"}><thead><tr><th>{en?'From / to':'Desde / hasta'}</th>{authors.map(a=><th key={a}>{a}</th>)}</tr></thead><tbody>{matrix.map((values,i)=><tr key={authors[i]}><th>{authors[i]}</th>{values.map((v,j)=><td key={j} style={{padding:'0.5rem',background:i===row?'var(--surface-2)':'transparent',fontWeight:i===row?700:400}}>{v}</td>)}</tr>)}</tbody></table>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?"Toy data: Ada writes P0 and P1; Beto P1 and P2; Cora P3. P0 and P2 go to conference X, P1 and P3 to Y. P0 covers topic U; P1 U and V; P2 and P3 V. The diagonal includes walks returning to the same author.":"Datos de juguete: Ada escribe P0 y P1; Beto P1 y P2; Cora P3. P0 y P2 van al congreso X, P1 y P3 a Y. P0 trata el tema U; P1 U y V; P2 y P3 V. La diagonal incluye recorridos que vuelven al mismo autor."}</p>
    </div>
  </Widget>;
}
