import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct } from '@/widgets/kit';
import { aggregationWeights, aggregateSE, mapCells, times, type Aggregation, type Control } from './models';

export default function ATTGroupTimeMap(){
  const [control,setControl]=useState<Control>('never'),[mode,setMode]=useState<Aggregation>('global');
  const [event,setEvent]=useState(0),[cohort,setCohort]=useState(2),[calendar,setCalendar]=useState(2),[selected,setSelected]=useState('2:2');
  const cells=useMemo(()=>mapCells(control),[control]);
  const value=mode==='dynamic'?event:mode==='cohort'?cohort:calendar;
  const weights=aggregationWeights(cells,mode,value),estimate=cells.reduce((s,c,i)=>s+weights[i]*c.estimate,0),se=aggregateSE(cells,weights);
  const chosen=cells.find(c=>`${c.g}:${c.t}`===selected) ?? cells[0],chosenIndex=cells.indexOf(chosen);
  const max=Math.max(...cells.map(c=>Math.abs(c.estimate))),paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const choices=[{value:'global' as const,label:'Global'},{value:'dynamic' as const,label:'Dinámico'},{value:'cohort' as const,label:'Cohorte'},{value:'calendar' as const,label:'Calendario'}];
  return <Widget layout="bottom" hint="Selecciona una agregación y una celda. Compara los pesos y los intervalos." onReset={()=>{setControl('never');setMode('global');setEvent(0);setCohort(2);setCalendar(2);setSelected('2:2');}}
    controls={<><Segmented label="Grupo de control" value={control} onChange={setControl} options={[{value:'never' as const,label:'Nunca tratados'},{value:'notyet' as const,label:'Aún no tratados'}]}/><Segmented label="Agregación" value={mode} onChange={setMode} options={choices}/>{mode==='dynamic'&&<Slider label="Períodos desde adopción" min={0} max={5} step={1} value={event} onChange={setEvent}/>}{mode==='cohort'&&<Segmented label="Cohorte elegida" value={String(cohort)} onChange={v=>setCohort(Number(v))} options={[{value:'2',label:'2'},{value:'4',label:'4'},{value:'6',label:'6'}]}/>}{mode==='calendar'&&<Slider label="Período de calendario" min={2} max={7} step={1} value={calendar} onChange={setCalendar}/>}</>}
    readouts={<><Readout label="Agregado estimado" value={num(estimate,3)} emphasis/><Readout label="IC puntual 95 %" value={'['+num(estimate-1.96*se,3)+'; '+num(estimate+1.96*se,3)+']'}/><Readout label="Error por clúster" value={num(se,3)}/></>}>
    <p style={paragraph}>Cada celda muestra un DiD estimado ATT(g,t). El porcentaje redondeado indica su peso en la agregación elegida; la intensidad representa la magnitud del estimado. Pasa el cursor o selecciona una celda con el teclado para consultar su intervalo.</p>
    <div role="group" aria-label="Mapa de estimaciones por cohorte y período" style={{display:'grid',gridTemplateColumns:'2.3rem repeat(8,minmax(0,1fr))',gap:'.2rem',alignItems:'stretch',textAlign:'center',fontSize:'var(--text-xs)'}}>
      <span style={{color:'var(--ink-2)',padding:'.3rem 0'}}>g / t</span>{times.map(t=><span key={'h'+t} style={{color:'var(--ink-2)',padding:'.3rem 0'}}>{t}</span>)}
      {[2,4,6].flatMap(g=>[<span key={'g'+g} style={{color:'var(--ink)',alignSelf:'center',fontWeight:600}}>{g}</span>,...times.map(t=>{
        const index=cells.findIndex(c=>c.g===g&&c.t===t),c=cells[index];
        if(!c)return <span key={`${g}:${t}`} aria-label={`Cohorte ${g}, período ${t}: anterior al tratamiento`} style={{color:'var(--ink-2)',padding:'.55rem 0'}}>·</span>;
        const active=selected===`${g}:${t}`, shade=10+Math.round(38*Math.abs(c.estimate)/max);
        return <button key={`${g}:${t}`} type="button" onMouseEnter={()=>setSelected(`${g}:${t}`)} onFocus={()=>setSelected(`${g}:${t}`)} onClick={()=>setSelected(`${g}:${t}`)} aria-label={`Cohorte ${g}, período ${t}, estimado ${num(c.estimate,2)}, peso ${pct(weights[index],1)}`} style={{minWidth:0,border:'1px solid var(--line)',borderRadius:'.3rem',padding:'.35rem 0',background:`color-mix(in srgb, var(--viz-1) ${shade}%, transparent)`,color:'var(--ink)',outline:active?'2px solid var(--viz-2)':'none',cursor:'pointer',font:'inherit',fontVariantNumeric:'tabular-nums'}}><strong>{num(c.estimate,1)}</strong><br/><span style={{whiteSpace:'nowrap',fontSize:'10px'}}>{pct(weights[index],1).replace(/\.0(?=\s*%)/,'').replace(/\s/g,'')}</span></button>;
      })])}
    </div>
    <p style={paragraph}><strong>Celda g={chosen.g}, t={chosen.t}:</strong> estimación {num(chosen.estimate,3)}, intervalo puntual 95 % [{num(chosen.estimate-1.96*chosen.se,3)}; {num(chosen.estimate+1.96*chosen.se,3)}], peso {pct(weights[chosenIndex],1)}.</p>
    <p style={paragraph}>Panel simulado reproducible de 80 clústeres independientes: 20 por cohorte g=2, 4, 6 y 20 nunca tratados. Hay interceptos y pendientes aleatorios, errores AR(1) y efectos τ(g,t)=a_g[1+0,4(t−g)²], con a=(2,1,1). Tendencia paralela y ausencia de anticipación se cumplen en este modelo. Los valores mostrados son estimaciones de una muestra, no los efectos verdaderos.</p>
    <p style={paragraph}>Cada celda compara el cambio entre g−1 y t en esa cohorte con el de los controles elegidos. La agregación global pondera cada exposición tratada por igual; la dinámica promedia cohortes disponibles en cada horizonte, la de cohorte promedia períodos y la de calendario pondera cohortes presentes. La composición de cohortes puede cambiar con el horizonte.</p>
    <p style={paragraph}>Los intervalos son normales y puntuales, no bandas simultáneas; con 20 clústeres por grupo la aproximación puede ser imperfecta. Los errores del agregado incluyen la covarianza por clústeres y controles reutilizados, con tamaños de cohorte fijados. Véanse <a href="https://arxiv.org/abs/1803.09015" target="_blank" rel="noreferrer">Callaway y Sant’Anna</a>.</p>
  </Widget>;
}
