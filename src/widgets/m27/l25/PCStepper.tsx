import { useId, useMemo, useState, type ReactElement } from 'react';
import { Legend, Player, Readout, Segmented, Widget, num, r2, useStepper } from '@/widgets/kit';
import { runPC } from './PCEngine';

const names = ['A','B','C','D','E'];
const positions = [[48,85],[180,35],[312,85],[265,212],[95,212]];
const trueEdges = ['0,1','1,2','1,3','2,4','3,4'];
const key = (a: number,b: number) => `${Math.min(a,b)},${Math.max(a,b)}`;
const pLabel = (p: number) => p < .0001 ? '< 0.0001' : num(p,4);

export default function PCStepper() {
  const [n,setN] = useState('600');
  const [alpha,setAlpha] = useState('0.01');
  const events = useMemo(() => runPC(Number(n), Number(alpha)),[n,alpha]);
  const stepper = useStepper(events.length,{interval:550});
  const event = events[Math.min(stepper.step,events.length-1)];
  const arrow = `pcArrow${useId().replace(/:/g,'')}`;
  const textStyle = {color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5};
  const final = events[events.length-1];
  const estimated: string[] = [];
  for (let i=0;i<5;i++) for (let j=i+1;j<5;j++) if (final.graph[i][j] || final.graph[j][i]) estimated.push(key(i,j));
  const missing = trueEdges.filter(e=>!estimated.includes(e)).length;
  const extra = estimated.filter(e=>!trueEdges.includes(e)).length;
  const lines: ReactElement[] = [];
  for (let a=0;a<5;a++) for (let b=a+1;b<5;b++) {
    const active = event.pair?.[0] === a && event.pair?.[1] === b || event.pair?.[0] === b && event.pair?.[1] === a;
    const exists = event.graph[a][b] || event.graph[b][a];
    if (!exists && !(active && event.removed)) continue;
    const from = event.graph[b][a] && !event.graph[a][b] ? b : a;
    const to = from === a ? b : a;
    const [x1,y1] = positions[from], [x2,y2] = positions[to];
    const dx=x2-x1, dy=y2-y1, distance=Math.hypot(dx,dy), ux=dx/distance, uy=dy/distance;
    const directed=exists && event.graph[from][to] && !event.graph[to][from];
    const color = active ? event.removed ? 'var(--viz-8)' : 'var(--viz-1)' : 'var(--viz-text)';
    lines.push(<line key={`${a}-${b}`} x1={r2(x1+ux*19)} y1={r2(y1+uy*19)} x2={r2(x2-ux*(directed?22:19))} y2={r2(y2-uy*(directed?22:19))}
      stroke={color} strokeWidth={active?3:2} strokeDasharray={active&&event.removed?'5 4':undefined}
      markerEnd={directed ? `url(#${arrow})` : undefined} />);
  }
  const reset = () => {setN('600');setAlpha('0.01');stepper.reset();};
  return <Widget layout="bottom" onReset={reset} hint="Avanza por los contrastes, los colisionadores y las reglas de orientación."
    controls={<div style={{display:'flex',flexWrap:'wrap',gap:'0.9rem 1.2rem',gridColumn:'1 / -1'}}>
      <Segmented label="Tamaño muestral" value={n} onChange={v=>{setN(v);stepper.reset();}} options={['150','600','2500'].map(value=>({value,label:value}))} />
      <Segmented label="Nivel α" value={alpha} onChange={v=>{setAlpha(v);stepper.reset();}} options={['0.001','0.01','0.05'].map(value=>({value,label:value}))} />
    </div>}
    readouts={<>
      <Readout label="Paso" value={`${stepper.step} / ${events.length-1}`} />
      <Readout label="p del contraste" value={event.p === undefined ? 'No hay test' : pLabel(event.p)} color="var(--viz-1)" />
      <Readout label="α" value={alpha} />
    </>}>
    <p style={textStyle}>Datos sintéticos gaussianos, semilla 2725: A y C son ruidos independientes; B=0,9A+0,8C+εᵦ; D=0,8B+εᴅ; E=0,7C+0,8D+εₑ. Todos los ruidos son normales estándar independientes. Cada n usa el prefijo de la misma muestra.</p>
    <Legend items={[{label:'Arista que se contrasta',color:'var(--viz-1)',kind:'line'}, {label:'Arista eliminada en este paso',color:'var(--viz-8)',kind:'dash'}, {label:'Otra arista',color:'var(--viz-text)',kind:'line'}]} />
    <svg width="100%" height="260" viewBox="0 0 360 260" role="img" aria-label={`Grafo del algoritmo PC, paso ${stepper.step} de ${events.length-1}`}>
      <defs><marker id={arrow} viewBox="0 0 8 8" markerWidth="6" markerHeight="6" refX="7" refY="4" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 Z" fill="var(--viz-text)" /></marker></defs>
      {lines}
      {positions.map(([x,y],i)=><g key={names[i]}>
        <circle cx={x} cy={y} r="18" fill="var(--viz-surface)" stroke="var(--viz-text)" strokeWidth="1.5" />
        <text x={x} y={y+5} textAnchor="middle" fill="var(--viz-text)" fontWeight="700" fontSize="14">{names[i]}</text>
      </g>)}
    </svg>
    <Player stepper={stepper} label={s=>`${s} / ${events.length-1}`} />
    <p style={textStyle}><strong>{event.text}</strong> {event.kind==='test' && `p ${event.p! < .0001 ? '< 0.0001' : `= ${pLabel(event.p!)}`}; α = ${alpha}.`}</p>
    <p style={textStyle}><strong>Separadores guardados:</strong> {event.separators.length ? event.separators.join(' · ') : 'ninguno todavía'}.</p>
    <p style={textStyle}>Las vecindades permanecen congeladas durante cada nivel, aunque una arista se tache al encontrar su separador. Si p es mayor que α no se rechaza la independencia: no equivale a demostrarla. La orientación puede depender del separador elegido y las decisiones finitas pueden ser incompatibles. El cierre no verifica que exista una extensión DAG compatible ni garantiza un CPDAG.</p>
    {event.kind==='done' && <p style={textStyle}><strong>Comparación con el esqueleto del modelo generador:</strong> faltan {missing} de sus 5 aristas y sobran {extra}. Esta comparación es posible porque conocemos la simulación; las direcciones no se puntúan aquí.</p>}
  </Widget>;
}
