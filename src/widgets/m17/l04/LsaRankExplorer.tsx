import { useMemo, useState } from 'react';
import { Readout, Select, Slider, Widget, num, r2 } from '@/widgets/kit';

// Tabla 2 de Deerwester et al. (1990): frecuencias término × documento.
// https://www.cs.csustan.edu/~mmartin/LDS/Deerwester-et-al.pdf
const terms = ['human', 'interface', 'computer', 'user', 'system', 'response', 'time', 'EPS', 'survey', 'trees', 'graph', 'minors'];
const documents = ['c1', 'c2', 'c3', 'c4', 'c5', 'm1', 'm2', 'm3', 'm4'];
const matrix = [
  [1,0,0,1,0,0,0,0,0], [1,0,1,0,0,0,0,0,0], [1,1,0,0,0,0,0,0,0],
  [0,1,1,0,1,0,0,0,0], [0,1,1,2,0,0,0,0,0], [0,1,0,0,1,0,0,0,0],
  [0,1,0,0,1,0,0,0,0], [0,0,1,1,0,0,0,0,0], [0,1,0,0,0,0,0,0,1],
  [0,0,0,0,0,1,1,1,0], [0,0,0,0,0,0,1,1,1], [0,0,0,0,0,0,0,1,1],
];

// Diagonalización de Jacobi de X Xᵀ para el ejemplo pequeño y fijo.
function factorize() {
  const n = terms.length;
  const a = matrix.map(row => matrix.map(other => row.reduce((sum, x, j) => sum + x * other[j], 0)));
  const v = Array.from({length:n}, (_, i) => Array.from({length:n}, (_, j) => Number(i === j)));
  for (let iteration = 0; iteration < 10000; iteration++) {
    let p=0, q=1;
    for (let i=0;i<n;i++) for(let j=i+1;j<n;j++) if(Math.abs(a[i][j])>Math.abs(a[p][q])) {p=i;q=j;}
    const off = a[p][q];
    if (Math.abs(off) < 1e-12) break;
    const tau=(a[q][q]-a[p][p])/(2*off), t=(tau>=0?1:-1)/(Math.abs(tau)+Math.sqrt(1+tau*tau));
    const c=1/Math.sqrt(1+t*t), s=t*c, app=a[p][p], aqq=a[q][q];
    a[p][p]=app-t*off; a[q][q]=aqq+t*off; a[p][q]=a[q][p]=0;
    for(let i=0;i<n;i++) {
      if(i!==p && i!==q) { const aip=a[i][p], aiq=a[i][q]; a[i][p]=a[p][i]=c*aip-s*aiq; a[i][q]=a[q][i]=s*aip+c*aiq; }
      const vip=v[i][p], viq=v[i][q]; v[i][p]=c*vip-s*viq; v[i][q]=s*vip+c*viq;
    }
  }
  const order=Array.from({length:n},(_,i)=>i).sort((i,j)=>a[j][j]-a[i][i]).filter(i=>a[i][i]>1e-10);
  const eigenvalues=order.map(i=>a[i][i]);
  const wordVectors=terms.map((_,i)=>order.map((column,j)=>v[i][column]*Math.pow(eigenvalues[j],.25)));
  const docVectors=documents.map((_,d)=>order.map((column,j)=>matrix.reduce((sum,row,i)=>sum+row[d]*v[i][column],0)/Math.pow(eigenvalues[j],.25)));
  return {eigenvalues,wordVectors,docVectors};
}

function cosine(a:number[],b:number[],k:number):number|null {
  let dot=0,aa=0,bb=0;
  for(let i=0;i<k;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}
  return aa>1e-20 && bb>1e-20 ? dot/Math.sqrt(aa*bb) : null;
}

export default function LsaRankExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const data=useMemo(factorize,[]);
  const [rank,setRank]=useState(2), [first,setFirst]=useState(0), [second,setSecond]=useState(3);
  const k=Math.min(rank,data.eigenvalues.length);
  const similarity=cosine(data.wordVectors[first],data.wordVectors[second],k);
  const shared=documents.filter((_,i)=>matrix[first][i]>0 && matrix[second][i]>0);
  const all=data.eigenvalues.reduce((a,b)=>a+b,0), kept=data.eigenvalues.slice(0,k).reduce((a,b)=>a+b,0);
  const coords=[...data.wordVectors,...data.docVectors];
  const maximum=Math.max(...coords.flatMap(row=>[Math.abs(row[0]),Math.abs(row[1])]));
  const x=(value:number)=>r2(200+160*value/maximum), y=(value:number)=>r2(155-120*value/maximum);
  const options=terms.map((term,i)=>({value:String(i),label:term}));
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Rango de la SVD y similitud en LSA", "SVD rank and similarity in LSA")} onReset={()=>{setRank(2);setFirst(0);setSecond(3);}}
    hint={tr("Cambia el rango y las dos palabras; compara su coseno con el número de documentos compartidos.", "Change the rank and two words; compare their cosine with the number of shared documents.")}
    controls={<><Slider label={tr("Rango retenido k", "Retained rank k")} min={1} max={data.eigenvalues.length} step={1} value={k} onChange={setRank}/>
      <Select<string> label={tr("Primera palabra", "First word")} value={String(first)} onChange={value=>setFirst(Number(value))} options={options}/>
      <Select<string> label={tr("Segunda palabra", "Second word")} value={String(second)} onChange={value=>setSecond(Number(value))} options={options}/></>}
    readouts={<><Readout label={tr("Coseno de las palabras", "Word cosine")} value={similarity===null?tr("Indefinido", "Undefined"):num(similarity,3)} emphasis/>
      <Readout label={tr("Documentos compartidos", "Shared documents")} value={String(shared.length)}/><Readout label={tr("Error relativo de reconstrucción", "Relative reconstruction error")} value={num(Math.sqrt(Math.max(0,(all-kept)/all)),3)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("La tabla 2 de ", "Table 2 of ")}<a href="https://www.cs.csustan.edu/~mmartin/LDS/Deerwester-et-al.pdf">{tr("Deerwester y colaboradores", "Deerwester and colleagues")}</a> {tr(" recoge 12 términos de nueve títulos reales: cinco sobre interacción persona-ordenador y cuatro sobre grafos. Cada celda es un recuento; el ejemplo fue seleccionado para ilustrar la técnica.", " contains 12 terms from nine real titles: five on human-computer interaction and four on graphs. Each cell is a count; the example was selected to illustrate the technique.")}</p>
    <svg viewBox="0 0 400 320" role="img" aria-label={tr("Primeras dos dimensiones de términos y documentos; los cosenos se calculan usando todas las dimensiones retenidas", "First two dimensions of terms and documents; cosines use all retained dimensions")} style={{width:'100%',height:'auto',display:'block',maxWidth:600}}>
      <line x1="40" x2="360" y1="155" y2="155" stroke="var(--line)"/><line x1="200" x2="200" y1="35" y2="275" stroke="var(--line)"/>
      {data.docVectors.map((v,i)=><g key={documents[i]}><rect x={x(v[0])-4} y={y(v[1])-4} width="8" height="8" fill="var(--surface)" stroke="var(--viz-2)" strokeWidth="2"/><title>{(locale === 'en' ? `Document ${documents[i]}` : `Documento ${documents[i]}`)}</title></g>)}
      {data.wordVectors.map((v,i)=><g key={terms[i]}><circle cx={x(v[0])} cy={y(v[1])} r={i===first||i===second?6:3.5} fill={i===first?'var(--viz-3)':i===second?'var(--viz-4)':'var(--viz-1)'}/><title>{terms[i]}</title>{(i===first||i===second)&&<text x={x(v[0])+(x(v[0])>310?-7:7)} y={y(v[1])-7} textAnchor={x(v[0])>310?'end':'start'} fill="var(--ink)" fontSize="11">{terms[i]}</text>}</g>)}
      <text x="200" y="309" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{tr("Primera dimensión", "First dimension")}</text><text x="7" y="20" fill="var(--ink-2)" fontSize="11">{tr("Segunda dimensión", "Second dimension")}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("● Términos · □ Documentos. El gráfico mantiene fijos los dos primeros ejes de la SVD completa; con k = 1 el segundo eje se muestra solo como referencia. El coseno y el error usan exactamente las k dimensiones elegidas, no las dos coordenadas del gráfico.", "● Terms · □ Documents. The chart keeps the first two axes of the full SVD fixed; with k = 1 the second axis is shown only as a reference. Cosine and error use exactly the selected k dimensions, not the two chart coordinates.")}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("La factorización reparte la escala como U√Σ y V√Σ. Los términos elegidos comparten ", "The factorization splits the scale as U√Σ and V√Σ. The selected terms share ")}{shared.length ? shared.join(', ') : tr("ningún documento", "no documents")} {tr(" en la matriz original. Un coseno alto en rango bajo indica proximidad en esta representación, no prueba de sinonimia ni mejora universal.", " in the original matrix. A high cosine at low rank indicates proximity in this representation, not proof of synonymy or universal improvement.")}</p>
  </Widget>;
}
