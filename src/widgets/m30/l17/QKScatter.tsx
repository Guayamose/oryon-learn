import {useState} from 'react';
import {Widget,Select,Readout,num,r2} from '@/widgets/kit';
import queries from './qkfix-data.json';
import heads from './head-patching.json';
import blocks from './gpt2-patching.json';
type Estimator='attribution'|'qkfix'|'atp_star';
type Kind='query'|'head'|'mlp';
export default function QKScatter(){
 const [estimate,setEstimate]=useState<Estimator>('attribution'),[kind,setKind]=useState<Kind>('query'),[layer,setLayer]=useState('all'),[head,setHead]=useState('1'),[position,setPosition]=useState('3');
 const rows=kind==='query'?queries.rows.map(v=>({...v,position:3})):kind==='head'?heads.rows.map(v=>({...v,qkfix:v.attribution,atp_star:0})):blocks.rows.filter(v=>v.kind==='mlp').map(v=>({...v,head:-1,qkfix:v.attribution,atp_star:0}));
 const visible=rows.filter(v=>layer==='all'||v.layer===Number(layer));const selected=visible.find(v=>(kind==='mlp'||v.head===Number(head))&&v.position===Number(position))??visible[0];
 const limit=Math.max(.01,...rows.flatMap(v=>[Math.abs(v.exact),Math.abs(v.attribution),Math.abs(v.qkfix),v.atp_star]))*1.08;
 const X=(v:number)=>150+125*v/limit,Y=(v:number)=>150-125*v/limit;
 const exact=(v:typeof rows[number])=>estimate==='atp_star'?Math.abs(v.exact):v.exact;
 const mae=visible.reduce((s,v)=>s+Math.abs(exact(v)-v[estimate]),0)/visible.length;
 return <Widget layout="bottom" hint="Una pareja factual: AtP* combina QK-fix y GradDrop aquí solo para consultas en la posición del país." onReset={()=>{setKind('query');setEstimate('attribution');setLayer('all');setHead('1');setPosition('3');}}
  controls={<><Select label="Componente" value={kind} onChange={v=>{setKind(v as Kind);setEstimate('attribution');setPosition('3');}} options={[{value:'query',label:'Consultas'},{value:'head',label:'Salidas de cabezas'},{value:'mlp',label:'MLP'}]}/><Select label="Estimador" value={estimate} onChange={v=>setEstimate(v as Estimator)} options={kind==='query'?[{value:'attribution',label:'Atribución lineal'},{value:'qkfix',label:'Corrección QK'},{value:'atp_star',label:'QK + GradDrop (magnitud)'}]:[{value:'attribution',label:'Atribución lineal'}]}/><Select label="Capa" value={layer} onChange={setLayer} options={[{value:'all',label:'Todas'},...Array.from({length:12},(_,i)=>({value:String(i),label:String(i)}))]}/>{kind!=='mlp'&&<Select label="Cabeza destacada" value={head} onChange={setHead} options={Array.from({length:12},(_,i)=>({value:String(i),label:String(i)}))}/>} {kind!=='query'&&<Select label="Posición destacada" value={position} onChange={setPosition} options={Array.from({length:5},(_,i)=>({value:String(i),label:String(i)}))}/>}</>}
  readouts={<><Readout label="Error absoluto medio" value={num(mae,5)}/><Readout label="Sitio destacado" value={`capa ${selected.layer}${kind==='mlp'?'':`, cabeza ${selected.head}`}, posición ${selected.position}`}/><Readout label={estimate==='atp_star'?'Magnitud del parche exacto':'Parche exacto'} value={num(exact(selected),5)}/><Readout label="Estimación" value={num(selected[estimate],5)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>{rows.length} parches medidos en GPT-2 small: cada punto corresponde a un componente y posición, y los ejes muestran cambio exacto y estimado en la diferencia de logits. La diagonal representa coincidencia.</div>
   <svg viewBox="0 0 300 300" role="img" aria-label="Comparación entre parche exacto y estimación" style={{width:'100%',maxWidth:'24rem'}}><line x1="25" y1="150" x2="275" y2="150" stroke="var(--line)"/><line x1="150" y1="25" x2="150" y2="275" stroke="var(--line)"/><line x1="25" y1="275" x2="275" y2="25" stroke="var(--ink-3)" strokeDasharray="4 4"/>{visible.map(v=><circle key={`${v.layer}-${v.head}-${v.position}`} cx={r2(X(exact(v)))} cy={r2(Y(v[estimate]))} r={v===selected?5:3} fill={v===selected?'var(--viz-2)':'var(--viz-1)'} fillOpacity={v===selected?1:.7}/>)}</svg>
   <div>Horizontal: efecto exacto; vertical: estimación. {estimate==='atp_star'?'Ambos ejes representan magnitudes sin signo.':'Ambos ejes conservan el signo.'} Escala simétrica ±{num(limit,3)} logits. Al elegir todas las capas se destaca la primera coincidencia; selecciona una capa para precisar el sitio.</div></div>
 </Widget>;
}
