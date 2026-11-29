import ShapingGridEnglish from './ShapingGrid.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';

type Mode = 'arbitrario' | 'potencial';
const discount = .9;
const actions = [[0,-1], [1,0], [0,1], [-1,0]] as const;
const arrows = ['↑','→','↓','←'];
const start = [0,0,0,0,.5,0,0,0,0];
function next(s: number, action: number) {
  const x=s%3,y=Math.floor(s/3), [dx,dy]=actions[action];
  return Math.max(0,Math.min(2,y+dy))*3 + Math.max(0,Math.min(2,x+dx));
}
function solve(weights: number[], mode: Mode | 'base') {
  let values=Array(9).fill(0) as number[];
  const reward=(s:number,t:number) => {
    const base=t===8 ? 1 : -.1;
    if(mode==='base')return base;
    if(mode==='arbitrario')return base+(t===8?0:weights[t]);
    return base+discount*(t===8?0:weights[t])-weights[s];
  };
  for(let i=0;i<300;i++){
    const updated=values.map((_,s)=>s===8?0:Math.max(...actions.map((__,a)=>{const t=next(s,a);return reward(s,t)+discount*values[t];})));
    const error=Math.max(...updated.map((v,s)=>Math.abs(v-values[s])));
    values=updated;if(error<1e-11)break;
  }
  const sets=values.map((_,s)=>{
    if(s===8)return [];
    const q=actions.map((__,a)=>{const t=next(s,a);return reward(s,t)+discount*values[t];});
    const best=Math.max(...q);return q.map((v,a)=>Math.abs(v-best)<1e-7?a:-1).filter(a=>a>=0);
  });
  return {values,sets};
}

/** Compara Bellman con bonus por destino y con diferencias de potencial. */
function ShapingGridSpanish(){
  const [mode,setMode]=useState<Mode>('arbitrario');
  const [state,setState]=useState(4);
  const [weights,setWeights]=useState<number[]>(start);
  const baseline=useMemo(()=>solve(Array(9).fill(0),'base'),[]);
  const current=useMemo(()=>solve(weights,mode),[weights,mode]);
  const changed=current.sets.reduce((n,set,s)=>n+Number(set.join(',')!==baseline.sets[s].join(',')),0);
  const setWeight=(v:number)=>setWeights(w=>w.map((x,i)=>i===state?v:x));
  return <Widget hint="Selecciona una casilla y modifica su valor. Cambia a potencial para contrastar las acciones óptimas." onReset={()=>{setMode('arbitrario');setState(4);setWeights(start);}}
    controls={<><Segmented label="Tipo de shaping" value={mode} onChange={setMode} options={[{value:'arbitrario',label:'Por destino'},{value:'potencial',label:'Potencial'}]} /><Slider label={mode==='potencial'?'Potencial de la casilla':'Bonus al entrar en la casilla'} value={weights[state]} min={-1} max={1} step={.05} onChange={setWeight} /></>}
    readouts={<><Readout label="Casilla seleccionada" value={`${state%3+1}, ${Math.floor(state/3)+1}`} /><Readout label="Valor óptimo en la casilla" value={num(current.values[state],3)} /><Readout label="Casillas con acciones distintas" value={`${changed} de 8`} /></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:'.4rem',padding:'.7rem'}}>
      {Array.from({length:9},(_,s)=>{
        const altered=current.sets[s].join(',')!==baseline.sets[s].join(',');
        return <button key={s} type="button" disabled={s===8} onClick={()=>setState(s)} aria-label={s===8?'Meta':`Casilla ${s%3+1}, ${Math.floor(s/3)+1}`} aria-pressed={state===s} style={{minWidth:0,minHeight:76,border:state===s?'2px solid var(--accent)':'1px solid var(--line)',borderRadius:'var(--r-sm)',background:s===8?'var(--surface-3)':altered?'var(--brand-soft)':'var(--surface)',color:'var(--ink)',cursor:s===8?'default':'pointer'}}>
          <span style={{display:'block',fontSize:'1.25rem'}}>{s===8?'Meta':current.sets[s].map(a=>arrows[a]).join(' ')}</span>
          <span style={{display:'block',fontSize:'var(--text-xs)'}}>{s===8?'terminal':`${mode==='potencial'?'Φ':'bonus'} ${num(weights[s],2)}`}</span>
        </button>;
      })}
    </div>
    <p style={{padding:'0 .7rem .4rem',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Las flechas muestran todas las acciones empatadas; el fondo resaltado indica un conjunto distinto al de la recompensa base.</p>
  </Widget>;
}


export default function ShapingGrid({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ShapingGridEnglish /> : <ShapingGridSpanish />;
}
