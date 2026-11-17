import { useState } from 'react';
import { Widget, Select, Toggle, Plot, PointMark, Label, Readout, num, Legend } from '@/widgets/kit';
import { embeddingData as data } from './embeddingData';

/** PCA de pasajes E5 y rankings calculados en sus 384 dimensiones originales. */
export default function EmbeddingExplorer() {
  const [query, setQuery] = useState('0');
  const [normalize, setNormalize] = useState(true);
  const i = Number(query);
  const scores = normalize ? data.cosine[i] : data.dot[i];
  const order = scores.map((v, j) => ({v, j})).sort((a,b) => b.v-a.v || a.j-b.j).slice(0,3);
  return <Widget layout="bottom" hint="Cambia la consulta y desactiva la normalización. Las posiciones son una proyección PCA; el ranking usa las 384 dimensiones." onReset={() => {setQuery('0');setNormalize(true);}} controls={<><Select label="Consulta" value={query} onChange={setQuery} options={['Significado','Resultados','Privacidad'].map((q,j)=>({value:String(j),label:q}))}/><Toggle label="Normalizar vectores" checked={normalize} onChange={setNormalize}/></>} readouts={<><Readout label="Norma de consulta sin normalizar" value={num(data.queryNorms[i],3)}/><Readout label="Primer pasaje" value={'D'+(order[0].j+1)}/></>}>
    <Legend items={[{label:'Pasajes',color:'var(--viz-1)',kind:'dot'},{label:'Consulta',color:'var(--viz-5)',kind:'dot'}]}/>
    <Plot x={[-0.2,0.35]} y={[-0.33,0.22]} equal={false} height={260} ariaLabel="Proyección PCA de pasajes y consulta">
      {data.docProjection.map((p,j)=><g key={j}><PointMark at={[p[0],p[1]]} color="var(--viz-1)" r={5}/><Label at={[p[0],p[1]]} text={'D'+(j+1)} offset={[7,-9]}/></g>)}
      <PointMark at={[data.queryProjection[i][0],data.queryProjection[i][1]]} color="var(--viz-5)" r={6}/>
    </Plot>
    <div style={{padding:'0.75rem 1rem', color:'var(--ink)'}}><p>Consulta: {data.queries[i]}</p><strong>Vecinos según {normalize ? 'coseno' : 'producto escalar sin normalizar'}</strong>{order.map(({j,v})=><p key={j} style={{margin:'0.4rem 0'}}>D{j+1} · {num(v,3)} · norma {num(data.docNorms[j],2)}: {data.docs[j]}</p>)}</div>
  </Widget>;
}
