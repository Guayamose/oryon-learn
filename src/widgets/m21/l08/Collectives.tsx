import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget, Slider, Segmented, Player, useStepper, Readout} from '@/widgets/kit';

type State = number[][][];
type Mode='allreduce'|'reduce-scatter'|'all-gather'|'broadcast'|'reduce'|'all-to-all';
function states(p:number,mode:Mode):State[] {
  let a=Array.from({length:p},(_,r)=>Array.from({length:p},(_,c)=>mode==='all-gather'?(c===(r+1)%p?[r]:[]):mode==='all-to-all'?(c===r?[r]:[]):mode==='broadcast'?(r===0?[0]:[]):[r]));
  const out:State[]=[structuredClone(a)];
  if(mode==='broadcast'||mode==='reduce'){
    for(let s=1;s<p;s++){
      if(mode==='broadcast')a[s]=structuredClone(a[0]);
      else for(let c=0;c<p;c++)a[0][c]=[...a[0][c],...a[s][c]];
      out.push(structuredClone(a));
    }
    return out;
  }
  if(mode==='all-to-all'){
    for(let s=1;s<p;s++){
      for(let r=0;r<p;r++){const source=(r-s+p)%p;a[r][source]=[source];}
      out.push(structuredClone(a));
    }
    return out;
  }
  if(mode!=='all-gather'){
    for(let s=0;s<p-1;s++) {
      const old=structuredClone(a);
      for(let r=0;r<p;r++){const c=(r-s-1+p)%p; a[r][c]=[...old[r][c],...old[(r-1+p)%p][c]];}
      out.push(structuredClone(a));
    }
  }
  if(mode!=='reduce-scatter'){
    for(let s=0;s<p-1;s++) {
      const old=structuredClone(a);
      for(let r=0;r<p;r++){const c=(r-s+p)%p; a[r][c]=[...old[(r-1+p)%p][c]];}
      out.push(structuredClone(a));
    }
  }
  return out;
}

export default function Collectives({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [p,setP]=useState(4),[mode,setMode]=useState<Mode>('allreduce');
  const snapshots=useMemo(()=>states(p,mode),[p,mode]); const player=useStepper(snapshots.length,{interval:600});
  const step=Math.min(player.step,snapshots.length-1);
  return <Widget layout="bottom" hint={en ? "Each cell shows the ranks that contribute to or send a fragment. Play through the rounds." : "Cada celda muestra los rangos que contribuyen o envían un fragmento. Reproduce las rondas."} onReset={()=>{setP(4);setMode('allreduce');player.reset();}}
    controls={<><Slider label={en ? "Ranks" : "Rangos"} min={4} max={8} step={4} value={p} onChange={v=>{setP(v);player.reset();}}/><Segmented label={en ? "Collective" : "Colectiva"} value={mode} onChange={v=>{setMode(v);player.reset();}} options={[{value:'allreduce',label:'All-reduce'},{value:'reduce-scatter',label:'Reduce-scatter'},{value:'all-gather',label:'All-gather'},{value:'broadcast',label:'Broadcast'},{value:'reduce',label:'Reduce'},{value:'all-to-all',label:'All-to-all'}]}/><Player stepper={player} label={s=>`${en ? 'Round' : 'Ronda'} ${s}`}/></>}
    readouts={<><Readout label={en ? "Phase" : "Fase"} value={step===0?(en ? "Initial" : "Inicial"):mode==='allreduce'?(step<p?'Reduce-scatter':'All-gather'):mode} emphasis/><Readout label={en ? "Rounds" : "Rondas"} value={`${step} / ${snapshots.length-1}`}/></>}>
    <div role="table" aria-label={en ? "Fragments by rank" : "Fragmentos por rango"} style={{display:'grid',gridTemplateColumns:`repeat(${p+1},minmax(0,1fr))`,fontSize:'var(--text-xs)',textAlign:'center',width:'100%'}}>
      <div role="row" style={{display:'contents'}}><strong role="columnheader">R.</strong>{Array.from({length:p},(_,c)=><strong role="columnheader" key={c}>{mode==='all-to-all'?'D':'T'}{c}</strong>)}</div>
      {snapshots[step].map((row,r)=><div role="row" key={r} style={{display:'contents'}}><strong role="rowheader" style={{padding:'0.2rem'}}>{r}</strong>{row.map((parts,c)=><div role="cell" key={c} title={parts.join('+')||(en ? "Not yet received" : "Sin recibir")} style={{padding:'0.2rem 0.05rem',overflowWrap:'anywhere',border:'1px solid var(--line)',background:parts.length===p?'var(--accent-soft)':'var(--surface)'}}>{parts.join('+')||'·'}</div>)}</div>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "R. means rank, T means chunk, and D is the source in all-to-all. The ring reads the previous state each round. Reduce and broadcast use a star centered on rank 0. All-to-all leaves the values unchanged. A dot marks a fragment that has yet to arrive." : "R.: rango; T: trozo; D: origen en all-to-all. El anillo lee el estado anterior en cada ronda; reduce y broadcast usan una estrella desde el rango 0. All-to-all no suma los datos. Un punto indica que aún no se ha recibido un fragmento."}</p>
  </Widget>;
}
