import { useState } from 'react';
import { Readout, Widget, r2, useWidth } from '@/widgets/kit';
import { districts, type Edge } from './do-graph';

const nodes=['A','B','C','D'];
const directed:Edge[]=[['A','B'],['A','C'],['B','D'],['C','D']];
const possibilities:Edge[]=[['A','B'],['A','C'],['A','D'],['B','C'],['B','D'],['C','D']];
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];
const conditional=(node:string)=>{const prev=nodes.slice(0,nodes.indexOf(node));return `P(${node}${prev.length?' | '+prev.join(', '):''})`;};

/** Distritos máximos y factores Q de la distribución actual, por orden topológico. */
export default function CComponents({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [selected,setSelected]=useState<string[]>(['A-C']);
  const [ref,width]=useWidth<HTMLDivElement>(640,300);
  const bidirected=possibilities.filter(([a,b])=>selected.includes(`${a}-${b}`));
  const components=districts(nodes,bidirected);
  const pos:Record<string,[number,number]>={A:[width*.18,65],B:[width*.82,65],C:[width*.18,180],D:[width*.82,180]};
  const curve=(a:string,b:string)=>{
    const [x1,y1]=pos[a],[x2,y2]=pos[b],dx=x2-x1,dy=y2-y1,d=Math.hypot(dx,dy), offset=24;
    const mx=(x1+x2)/2-dy/d*offset,my=(y1+y2)/2+dx/d*offset;
    const tangent1=Math.hypot(mx-x1,my-y1),tangent2=Math.hypot(x2-mx,y2-my);
    const xStart=x1+19*(mx-x1)/tangent1,yStart=y1+19*(my-y1)/tangent1;
    const xEnd=x2-21*(x2-mx)/tangent2,yEnd=y2-21*(y2-my)/tangent2;
    return `M ${r2(xStart)} ${r2(yStart)} Q ${r2(mx)} ${r2(my)} ${r2(xEnd)} ${r2(yEnd)}`;
  };
  return <Widget locale={locale} layout="bottom" onReset={()=>setSelected(['A-C'])} hint={en ? "Add or remove latent confounding and observe how districts merge." : "Añade o quita confusiones latentes y observa cómo se funden los distritos."}
    controls={<div style={{display:'flex',flexWrap:'wrap',gap:'.7rem'}}>{possibilities.map(([a,b])=>{const key=`${a}-${b}`;return <label key={key} style={{display:'flex',alignItems:'center',gap:'.25rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}><input type="checkbox" checked={selected.includes(key)} onChange={e=>setSelected(e.target.checked?[...selected,key]:selected.filter(s=>s!==key))}/>{a} ↔ {b}</label>;})}</div>}
    readouts={<><Readout label={en ? "Districts" : "Distritos"} value={String(components.length)} emphasis/><Readout label={en ? "Topological order" : "Orden topológico"} value="A, B, C, D"/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "Directed arrows stay fixed. Each curved double-headed line represents a latent common cause; two nodes belong to the same district if connected by a chain of bidirected edges. Colors show maximal components." : "Las flechas dirigidas permanecen fijas. Cada línea curva de doble punta representa una causa común latente; dos nodos pertenecen al mismo distrito si los une una cadena de bidirigidas. Los colores muestran componentes máximas."}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}><svg width="100%" height="245" viewBox={`0 0 ${width} 245`} role="img" aria-label={(en ? `ADMG with districts ${components.map(c=>c.join(', ')).join('; ')} and bidirected edges ${bidirected.map(e=>e.join(' with ')).join('; ')||'none'}.` : `ADMG con distritos ${components.map(c=>c.join(', ')).join('; ')} y bidirigidas ${bidirected.map(e=>e.join(' con ')).join('; ')||'ninguna'}.`)}>
      <defs><marker id="component-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto-start-reverse"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--ink-2)"/></marker><marker id="component-bi" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto-start-reverse"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--viz-2)"/></marker></defs>
      {directed.map(([a,b])=>{const [x1,y1]=pos[a],[x2,y2]=pos[b],d=Math.hypot(x2-x1,y2-y1),dx=(x2-x1)/d,dy=(y2-y1)/d;return <line key={a+b} x1={r2(x1+19*dx)} y1={r2(y1+19*dy)} x2={r2(x2-22*dx)} y2={r2(y2-22*dy)} stroke="var(--ink-2)" strokeWidth="1.7" markerEnd="url(#component-arrow)"/>;})}
      {bidirected.map(([a,b])=><path key={a+b} d={curve(a,b)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="4 3" markerStart="url(#component-bi)" markerEnd="url(#component-bi)"/>)}
      {nodes.map(n=>{const [x,y]=pos[n],i=components.findIndex(c=>c.includes(n));return <g key={n}><circle cx={r2(x)} cy={y} r="19" fill="var(--surface)" stroke={colors[i]} strokeWidth="3"/><text x={r2(x)} y={y+5} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--ink)">{n}</text></g>;})}
    </svg></div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? "For the current kernel P(A,B,C,D), each factor of a district S is obtained by multiplying conditionals for variables in S in the full topological order. Variables outside S can appear in the conditioning sets." : "Para el núcleo actual P(A,B,C,D), cada factor de un distrito S se obtiene multiplicando los condicionales de las variables de S en el orden topológico completo. Pueden aparecer variables fuera de S en los condicionantes."}</p>
    <div style={{display:'grid',gap:'.5rem'}} aria-live="polite">{components.map((component,i)=><div key={component.join('')} style={{borderLeft:`4px solid ${colors[i]}`,paddingLeft:'.6rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}><strong>{`Q[{${component.join(', ')}}]`}</strong> = {component.map(conditional).join(' · ')}</div>)}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',marginTop:'1rem'}}>{en ? "Here Q[S] = P(S | do(V∖S)) as a kernel under the assumed semi-Markovian ADMG. The identity holds for maximal districts of the graph and the current kernel, with conditionals defined on their support; it does not claim to work for every subset. Multiplying the factors recovers P(A,B,C,D)." : "Aquí Q[S] = P(S | do(V∖S)) como núcleo, bajo el ADMG semimarkoviano supuesto. La identidad mostrada vale para los distritos máximos del grafo y el núcleo actual, con condicionales definidos en su soporte; no afirma que funcione para cualquier subconjunto. El producto de los factores recupera P(A,B,C,D)."}</p>
  </Widget>;
}
