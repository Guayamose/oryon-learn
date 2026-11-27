import { useState } from 'react';
import { LineChart, Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';
import data from './lens-data.json';

const show=(token:string) => token.replace(/\n/g,'↵').replace(/ /g,'▁') || '∅';

/** Lecturas y KL medidas en GPT-2 small sobre una línea de validación. */
export default function LensMap() {
  const [mode,setMode]=useState('directa');
  const [layer,setLayer]=useState(5);
  const [pos,setPos]=useState(0);
  const grid=mode==='directa'?data.logit_grid:data.tuned_grid;
  const direct=data.rows.map(r=>[r.layer,r.logit_kl] as [number,number]);
  const tuned=data.rows.map(r=>[r.layer,r.tuned_kl] as [number,number]);
  return <Widget hint="Cambia de lente y selecciona capa y posición. Desplaza el mapa horizontalmente para ver todas las posiciones." onReset={()=>{setMode('directa');setLayer(5);setPos(0);}}
    controls={<><Segmented label="Lente" value={mode} onChange={setMode} options={[{value:'directa',label:'Logit lens'},{value:'afinada',label:'Tuned lens'}]} />
      <Slider label="Capa" value={layer} onChange={setLayer} min={0} max={11} step={1} />
      <Slider label="Posición" value={pos} onChange={setPos} min={0} max={11} step={1} /></>}
    readouts={<><Readout label="Token de entrada" value={show(data.example_tokens[pos])} /><Readout label="Predicción" value={show(grid[layer][pos])} /><Readout label="KL media de la capa" value={num(mode==='directa'?data.rows[layer].logit_kl:data.rows[layer].tuned_kl,3)} /></>}>
    <div style={{padding:'0.5rem',minWidth:0}}>
      <LineChart series={[{name:'Logit lens',color:'var(--viz-1)',points:direct},{name:'Tuned lens',color:'var(--viz-2)',points:tuned}]} x={{label:'Capa',domain:[0,11]}} y={{label:'KL respecto a salida final'}} marker={layer} height={190} />
      <p>Las celdas sombreadas tienen el mismo token principal que la salida final. El símbolo ▁ representa un espacio.</p>
      <div role="region" aria-label="Mapa desplazable de predicciones" tabIndex={0} style={{overflowX:'auto',maxWidth:'100%'}}>
        <div style={{display:'grid',gridTemplateColumns:'4rem repeat(12, minmax(4rem, 1fr))',gap:'2px',minWidth:'52rem'}}>
          <span>Pos.</span>{data.example_tokens.map((token,i)=><span key={i} title={show(token)} style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{i}: {show(token)}</span>)}
          {grid.map((row,l)=><div key={l} style={{display:'contents'}}><span>Capa {l}</span>{row.map((token,i)=><span key={i} title={show(token)} style={{padding:'0.25rem',minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',background:token===data.logit_grid[11][i]?'var(--accent-soft)':'var(--surface-2)',outline:l===layer&&i===pos?'2px solid var(--accent)':'none',color:'var(--ink)'}}>{show(token)}</span>)}</div>)}
        </div>
      </div>
    </div>
  </Widget>;
}
