import { useState } from 'react';
import { Legend, Readout, Segmented, Widget, num, r2, useWidth } from '@/widgets/kit';
import { varsortData } from './VarsortData';

type Scale='original'|'estandarizada';
type Method='orden'|'notears';

export default function VarsortTrap() {
  const [scale,setScale]=useState<Scale>('original'),[method,setMethod]=useState<Method>('orden');
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const row=varsortData.rows.find(r=>r.scale===scale)!;
  const edges=method==='orden'?row.oracle_edges:row.notears_edges;
  const truth=new Set(varsortData.true_edges.map(e=>e.join(':')));
  const hits=edges.filter(e=>truth.has(e.join(':'))).length;
  const shd=method==='orden'?row.oracle_shd:row.notears_shd;
  const valid=method==='orden'||row.notears_dag;
  const label=(i:number)=>`X${i}`;
  const top=20,bottom=182,left=34,right=width-10,max=Math.max(...row.variances)*1.1;
  const col=(right-left)/10;
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5,margin:'.6rem 0'};
  const positions=Array.from({length:10},(_,i)=>{const angle=-Math.PI/2+2*Math.PI*i/10;return {x:150+110*Math.cos(angle),y:145+110*Math.sin(angle)};});
  return <Widget layout="bottom" onReset={()=>{setScale('original');setMethod('orden');}} hint="Compara la misma muestra antes y después de estandarizar, y cambia de método."
    controls={<><Segmented label="Escala de la misma muestra" value={scale} onChange={setScale} options={[{value:'original' as const,label:'Original'},{value:'estandarizada' as const,label:'Estandarizada'}]}/><Segmented label="Método" value={method} onChange={setMethod} options={[{value:'orden' as const,label:'Orden por varianza'},{value:'notears' as const,label:'NOTEARS L1'}]}/></>}
    readouts={<><Readout label="Varsortability" value={num(row.varsortability,3)} emphasis/><Readout label="SHD dirigida" value={String(shd)}/><Readout label="Flechas verdaderas recuperadas" value={`${hits} / ${varsortData.true_edges.length}`}/><Readout label="Resultado acíclico" value={valid?'Sí':'No'}/></>}>
    <p style={paragraph}>La escala de las variables puede revelar el orden en un benchmark simulado. Esta comparación usa exactamente las mismas 600 observaciones en ambos estados; al estandarizar cada columna queda con varianza uno.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:'1rem',alignItems:'start'}}>
      <div ref={ref} style={{width:'100%',minWidth:0}}><div style={{textAlign:'center',fontWeight:600,fontSize:'var(--text-sm)',color:'var(--ink)'}}>Varianzas muestrales</div>
        <svg width="100%" height="224" viewBox={`0 0 ${width} 224`} role="img" aria-label={`Varianzas de las diez variables en escala ${scale}`}>
          <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--ink-2)"/>
          {row.variances.map((v,i)=>{const h=v/max*(bottom-top);return <g key={i}><rect x={r2(left+(i+.15)*col)} y={r2(bottom-h)} width={r2(col*.7)} height={r2(h)} fill="var(--viz-1)"/><text x={r2(left+(i+.5)*col)} y="199" textAnchor="middle" fontSize="9" fill="var(--ink-2)">{label(i)}</text></g>;})}
          <text x={left-5} y={top+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(max,1)}</text><text x={left-5} y={bottom+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">0</text>
        </svg>
      </div>
      <div style={{minWidth:0}}><div style={{textAlign:'center',fontWeight:600,fontSize:'var(--text-sm)',color:'var(--ink)'}}>Flechas del método</div>
        <svg width="100%" height="290" viewBox="0 0 300 290" role="img" aria-label={`${edges.length} flechas estimadas, ${hits} en la dirección verdadera, ${valid?'sin ciclos':'con ciclos'}`}>
          <defs><marker id="varsort-arrow-good" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="var(--viz-1)"/></marker><marker id="varsort-arrow-bad" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="var(--viz-2)"/></marker></defs>
          {edges.map(([a,b],i)=>{const p=positions[a],q=positions[b],dx=q.x-p.x,dy=q.y-p.y,l=Math.hypot(dx,dy),ux=dx/l,uy=dy/l,correct=truth.has(`${a}:${b}`);return <line key={i} x1={r2(p.x+15*ux)} y1={r2(p.y+15*uy)} x2={r2(q.x-17*ux)} y2={r2(q.y-17*uy)} stroke={correct?'var(--viz-1)':'var(--viz-2)'} strokeWidth="1.7" markerEnd={`url(#varsort-arrow-${correct?'good':'bad'})`}/>;})}
          {positions.map((p,i)=><g key={i}><circle cx={r2(p.x)} cy={r2(p.y)} r="14" fill="var(--surface-2)" stroke="var(--ink-2)"/><text x={r2(p.x)} y={r2(p.y+3.5)} textAnchor="middle" fontSize="10" fill="var(--ink)">{label(i)}</text></g>)}
        </svg>
      </div>
    </div>
    <Legend items={[{label:'Flecha verdadera y bien orientada',color:'var(--viz-1)',kind:'arrow'},{label:'Flecha extra o invertida',color:'var(--viz-2)',kind:'arrow'}]}/>
    <p style={paragraph} aria-live="polite">{method==='orden'?'El orden usa el esqueleto verdadero como oráculo: solo tiene que orientar sus aristas. No aprende la estructura desde cero.':'NOTEARS estima también el esqueleto y se umbraliza a 0,3.'} {!valid&&<strong>La salida umbralizada contiene un ciclo; no se ha reparado ni es un DAG.</strong>}</p>
    <p style={paragraph}>Modelo reproducible: se sortea un orden de diez etiquetas y se recorre cada pareja anterior a posterior, conectándola con probabilidad 0,27 y peso de signo aleatorio y módulo uniforme entre 0,8 y 1,2. Después se generan 600 filas de ruidos normales estándar independientes y se aplican las ecuaciones en ese orden, con semilla NumPy {varsortData.seed}. La estandarización usa las mismas filas centradas y sus desviaciones típicas con divisor n.</p>
    <p style={paragraph}>La varsortability puntúa las {row.paths_by_length} parejas conectadas por longitud de camino: 1 si la varianza aumenta, 0 si disminuye y ½ en empates con tolerancia 10⁻⁹. Se cuenta una vez cada pareja y longitud, aunque haya varias rutas de igual longitud. En la escala estandarizada el desempate del orden usa el índice, no información causal. La SHD cuenta una inversión como una operación; valores menores indican mayor acuerdo con el grafo conocido.</p>
    <p style={paragraph}>NOTEARS se ejecutó con λ₁=0,02, hasta seis etapas, ρ máximo 10⁶ y umbral 0,3. Antes del umbral h={num(row.notears_h_before_threshold,6)}; este diagnóstico y la comprobación de ciclos se refieren a momentos distintos. Este único experimento muestra una posibilidad, no una ley universal sobre estandarización o recuperación causal. Véase <a href="https://arxiv.org/abs/2102.13647" target="_blank" rel="noreferrer">Reisach y colaboradores</a>.</p>
  </Widget>;
}
