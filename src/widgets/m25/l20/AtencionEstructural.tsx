import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout } from '@/widgets/kit';

type Node = '0' | '1' | '2' | '3';
const bonds=[1,2,1], degrees=[1,2,2,1];
export default function AtencionEstructural({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
 const [node,setNode]=useState<Node>('0'); const [distance,setDistance]=useState(true); const [edge,setEdge]=useState(false); const [degree,setDegree]=useState(false);
 const i=Number(node);
 // Ejemplo didáctico: logits de contenido cero, distancia -d, grado 0.4g y enlace medio 0.3b.
 const logits=degrees.map((g,j)=>{const d=Math.abs(i-j);const path=bonds.slice(Math.min(i,j),Math.max(i,j)); return (distance?-d:0)+(degree?0.4*g:0)+(edge&&d?0.3*path.reduce((a,b)=>a+b,0)/d:0);});
 const exp=logits.map(x=>Math.exp(x-Math.max(...logits))), weights=exp.map(x=>x/exp.reduce((a,b)=>a+b,0));
 return <Widget locale={locale} hint={en?"Compare query weights when enabling biases; each row is softmax-normalized.":"Compara los pesos de una consulta al activar sesgos; cada fila se normaliza con softmax."} onReset={()=>{setNode('0');setDistance(true);setEdge(false);setDegree(false);}}
 controls={<><Segmented label={en?"Query atom":"Átomo consulta"} value={node} onChange={setNode} options={(['0','1','2','3'] as Node[]).map(value=>({value,label:value}))}/><Toggle label={en?"Distance":"Distancia"} checked={distance} onChange={setDistance}/><Toggle label={en?"Bonds":"Enlaces"} checked={edge} onChange={setEdge}/><Toggle label={en?"Degree":"Grado"} checked={degree} onChange={setDegree}/></>} readouts={<><Readout label={en?"Self weight":"Peso a sí mismo"} value={weights[i].toFixed(3)}/><Readout label={en?"Weight to opposite end":"Peso al extremo opuesto"} value={weights[i<2?3:0].toFixed(3)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en?"Synthetic chain 0—1═2—3. Each bond has order 1, 2 or 1; the shortest path is unique.":"Cadena sintética 0—1═2—3. Cada enlace tiene orden 1, 2 o 1; el recorrido más corto es único."}</p><table style={{width:'100%',textAlign:'center'}}><thead><tr><th>{en?"Destination":"Destino"}</th><th>{en?"Distance":"Distancia"}</th><th>Logit</th><th>{en?"Weight":"Peso"}</th></tr></thead><tbody>{weights.map((v,j)=><tr key={j}><th>{j}</th><td>{Math.abs(i-j)}</td><td>{logits[j].toFixed(2)}</td><td>{v.toFixed(3)}</td></tr>)}</tbody></table><p style={{color:'var(--ink-2)'}}>{en?"Illustrative logit: −distance + 0.4 × destination degree + 0.3 × mean bond order, when each term is active. Content is zero. Graphormer learns its biases and adds centrality to input; this calculation is a simplification. A small weight remains nonzero.":"Logit ilustrativo: −distancia + 0,4 × grado del destino + 0,3 × orden medio de enlaces, si cada término está activo. El contenido es cero. Graphormer aprende sus sesgos y añade centralidad a la entrada; este cálculo es una simplificación. Un peso pequeño sigue siendo distinto de cero."}</p></div>
 </Widget>;
}
