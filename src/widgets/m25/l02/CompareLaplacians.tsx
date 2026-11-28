import { useState } from 'react';
import { Widget, Toggle, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import { eigSym, laplacian, type Edge } from './lib';

/** Compara un concentrador con y sin un enlace que destruye la bipartición. */
export default function CompareLaplacians({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [chord,setChord]=useState(false), [mode,setMode]=useState<'L'|'sym'|'rw'>('sym'), [index,setIndex]=useState(6);
  const edges:Edge[]=[[0,1,1],[0,2,1],[0,3,1],[0,4,1],[0,5,1],...(chord?[[1,2,1] as Edge]:[])];
  const L=laplacian(6,edges), deg=L.map((row,i)=>row[i]);
  const S=L.map((row,i)=>row.map((x,j)=>x/Math.sqrt(deg[i]*deg[j])));
  const eig=eigSym(mode==='L'?L:S), values=eig.values, v=eig.vectors[index-1].map((x,i)=>mode==='rw'?x/Math.sqrt(deg[i]):x);
  const scale=Math.max(...v.map(Math.abs))||1;
  const points=[[160,65],...[0,1,2,3,4].map(i=>[160+52*Math.cos(2*Math.PI*i/5),65+52*Math.sin(2*Math.PI*i/5)])];
  return <Widget locale={locale} layout="bottom" hint={en ? 'Enable the link between leaves to create a triangle. Compare the largest eigenvalue and eigenvector components.' : 'Activa el enlace entre hojas: aparece un triángulo. Compara el autovalor máximo y las componentes del autovector.'} onReset={()=>{setChord(false);setMode('sym');setIndex(6);}}
    controls={<><Toggle label={en ? 'Connect two leaves' : 'Conectar dos hojas'} checked={chord} onChange={setChord}/><Segmented label={en ? 'Laplacian' : 'Laplaciano'} value={mode} onChange={setMode} options={[{value:'L',label:'L'},{value:'sym',label:en ? 'Symmetric' : 'Simétrico'},{value:'rw',label:en ? 'Random walk' : 'Paseo'}]}/><Slider label={en ? 'Ordered eigenvector' : 'Autovector ordenado'} value={index} min={1} max={6} step={1} onChange={setIndex}/></>}
    readouts={<><Readout label={en ? 'Selected eigenvalue' : 'Autovalor seleccionado'} value={num(values[index-1],3)}/><Readout label={en ? 'Maximum degree' : 'Grado máximo'} value={String(Math.max(...deg))}/></>}>
    <svg viewBox="0 0 320 130" width="100%" height="130" role="img" aria-label={en ? 'Star and optional link between two leaves' : 'Estrella y enlace opcional entre dos hojas'}>
      {edges.map(([u,v],i)=><line key={i} x1={r2(points[u][0])} y1={r2(points[u][1])} x2={r2(points[v][0])} y2={r2(points[v][1])} stroke="var(--viz-1)"/>)}
      {points.map(([x,y],i)=><g key={i}><circle cx={r2(x)} cy={r2(y)} r="12" fill="var(--surface)" stroke="var(--ink-2)"/><text x={r2(x)} y={r2(y+4)} textAnchor="middle" fill="var(--ink)" fontSize="11">{i+1}</text></g>)}
    </svg>
    <svg viewBox="0 0 320 155" width="100%" height="155" role="img" aria-label={en ? 'Components of the selected eigenvector' : 'Componentes del autovector seleccionado'}>
      <line x1="25" x2="305" y1="75" y2="75" stroke="var(--viz-axis)"/>
      {v.map((x,i)=>{const y=75-55*x/scale;return <g key={i}><line x1={45+i*47} x2={45+i*47} y1="75" y2={r2(y)} stroke="var(--viz-1)" strokeWidth="6"/><text x={45+i*47} y="145" textAnchor="middle" fill="var(--ink)" fontSize="11">{i+1}</text></g>;})}
      <text x="165" y="154" textAnchor="middle" fill="var(--ink)" fontSize="11">{en ? 'node' : 'nodo'}</text>
    </svg>
    <div style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>{en ? 'Bars are scaled by the largest vector magnitude. Sign is arbitrary; with repeated values the basis is not unique either.' : 'Barras escaladas por la mayor magnitud del vector. El signo es arbitrario; con valores repetidos la base tampoco es única.'}</div>
    <svg viewBox="0 0 320 85" width="100%" height="85" role="img" aria-label={en ? 'Spectrum of the chosen Laplacian' : 'Espectro del Laplaciano elegido'}>
      <line x1="25" y1="68" x2="305" y2="68" stroke="var(--ink-2)"/>
      {values.map((value,i)=>{const repeated=values.slice(0,i).filter(x=>Math.abs(x-value)<1e-7).length;return <circle key={i} cx={r2(25+280*value/6)} cy={r2(60-repeated*10)} r={i===index-1?5:4} fill={i===index-1?'var(--viz-5)':'var(--viz-1)'}/>;})}
      <text x="25" y="82" textAnchor="middle" fill="var(--ink)" fontSize="11">0</text><text x="305" y="82" textAnchor="middle" fill="var(--ink)" fontSize="11">6</text>
    </svg>
    <Legend items={[{label:en ? 'Other eigenvalues' : 'Otros autovalores',color:'var(--viz-1)',kind:'dot'},{label:en ? 'Selected' : 'Seleccionado',color:'var(--viz-5)',kind:'dot'}]} />
    <div style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>{en ? 'Eigenvalues' : 'Autovalores'}: {values.map(x=>num(x,3)).join(' · ')}.</div>
  </Widget>;
}
