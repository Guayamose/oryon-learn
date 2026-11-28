import { useState } from 'react';
import { Widget, Select, Toggle, Plot, PointMark, Label, Readout, num, Legend } from '@/widgets/kit';
import { embeddingData as data } from './embeddingData';

/** PCA de pasajes E5 y rankings calculados en sus 384 dimensiones originales. */
export default function EmbeddingExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [query, setQuery] = useState('0');
  const [normalize, setNormalize] = useState(true);
  const i = Number(query);
  const scores = normalize ? data.cosine[i] : data.dot[i];
  const order = scores.map((v, j) => ({v, j})).sort((a,b) => b.v-a.v || a.j-b.j).slice(0,3);
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the query and disable normalization. Positions are a PCA projection; ranking uses all 384 dimensions. Original measured queries and passages remain in Spanish." : "Cambia la consulta y desactiva la normalización. Las posiciones son una proyección PCA; el ranking usa las 384 dimensiones."} onReset={() => {setQuery('0');setNormalize(true);}} controls={<><Select label={en ? "Query" : "Consulta"} value={query} onChange={setQuery} options={(en ? ['Meaning','Results','Privacy'] : ['Significado','Resultados','Privacidad']).map((q,j)=>({value:String(j),label:q}))}/><Toggle label={en ? "Normalize vectors" : "Normalizar vectores"} checked={normalize} onChange={setNormalize}/></>} readouts={<><Readout label={en ? "Unnormalized query norm" : "Norma de consulta sin normalizar"} value={num(data.queryNorms[i],3)}/><Readout label={en ? "First passage" : "Primer pasaje"} value={'D'+(order[0].j+1)}/></>}>
    <Legend items={[{label:(en ? 'Passages' : 'Pasajes'),color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Query' : 'Consulta'),color:'var(--viz-5)',kind:'dot'}]}/>
    <Plot x={[-0.2,0.35]} y={[-0.33,0.22]} equal={false} height={260} ariaLabel={en ? "PCA projection of passages and query" : "Proyección PCA de pasajes y consulta"}>
      {data.docProjection.map((p,j)=><g key={j}><PointMark at={[p[0],p[1]]} color="var(--viz-1)" r={5}/><Label at={[p[0],p[1]]} text={'D'+(j+1)} offset={[7,-9]}/></g>)}
      <PointMark at={[data.queryProjection[i][0],data.queryProjection[i][1]]} color="var(--viz-5)" r={6}/>
    </Plot>
    <div style={{padding:'0.75rem 1rem', color:'var(--ink)'}}><p>{en ? "Query" : "Consulta"}: <span lang="es">{data.queries[i]}</span></p><strong>{en ? "Neighbors by" : "Vecinos según"} {normalize ? (en ? "cosine" : "coseno") : (en ? "unnormalized dot product" : "producto escalar sin normalizar")}</strong>{order.map(({j,v})=><p key={j} style={{margin:'0.4rem 0'}}>D{j+1} · {num(v,3)} · {en ? "norm" : "norma"} {num(data.docNorms[j],2)}: <span lang="es">{data.docs[j]}</span></p>)}</div>
  </Widget>;
}
