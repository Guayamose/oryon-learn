import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, num } from '@/widgets/kit';
import data from './operators_data.json';
import burgers from './burgers_metrics.json';

/** Errores realmente evaluados en tres discretizaciones de 32 entradas. */
export default function ResolutionComparison() {
  const [index,setIndex]=useState(1);
  const [problem,setProblem]=useState<'darcy'|'burgers'>('darcy');
  const resolutions=problem==='darcy'?[9,17,33]:[32,64,128,256];
  const darcyNames=['DeepONet','FNO','U-Net'] as const;
  const burgersNames=['DeepONet','FNO','U-Net'] as const;
  const series=problem==='darcy'?darcyNames.map(name=>({name,values:[data.metrics[name].transfer9,data.metrics[name].transfer17,data.metrics[name].transfer33]})):
    burgersNames.map(name=>({name,values:[burgers.metrics[name].transfer32,burgers.metrics[name].transfer64,burgers.metrics[name].transfer128,burgers.metrics[name].transfer256]}));
  const ood=problem==='darcy'?data.metrics.FNO.ood17:burgers.metrics.FNO.ood64;
  return <Widget layout="bottom" hint="Compara errores medios medidos y la prueba fuera de distribución; no extrapoles una garantía a otras mallas."
    onReset={()=>{setIndex(1);setProblem('darcy');}} controls={<><Segmented label="Problema" value={problem} onChange={v=>{setProblem(v);setIndex(1);}} options={[{value:'darcy',label:'Darcy 2D'},{value:'burgers',label:'Burgers 1D'}]} />
      <Slider label="Resolución" value={index} min={0} max={resolutions.length-1} step={1} onChange={setIndex} format={v=>`${resolutions[v]} ${problem==='darcy'?'nodos por eje':'celdas'}`} /></>}
    readouts={<><Readout label="FNO, 32 entradas comunes" value={num(series[1].values[index],4)} />
      <Readout label="FNO, distribución más amplia" value={num(ood,4)} /></>}>
    <div role="table" aria-label="Error relativo medio por método y resolución" style={{display:'grid',gridTemplateColumns:`1.2fr repeat(${resolutions.length},1fr)`,gap:'0.3rem',alignItems:'center',fontSize:'0.8rem'}}>
      <strong role="columnheader">Método</strong>{resolutions.map(n=><strong role="columnheader" key={n}>{n}</strong>)}
      {series.map(row=><div role="row" key={row.name} style={{display:'contents'}}><strong role="rowheader">{row.name}</strong>
        {row.values.map((error,i)=><span role="cell" key={resolutions[i]} style={{padding:'0.35rem 0.1rem',background:i===index?'var(--surface-2)':'transparent',fontVariantNumeric:'tabular-nums'}}>{num(error,4)}</span>)}</div>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{problem==='darcy'?'Las mismas 32 entradas en tres mallas FEM. DeepONet conserva 17×17 sensores; FNO y U-Net reciben el campo en cada malla.':'Las mismas 32 entradas en cuatro mallas de volúmenes finitos. DeepONet conserva 64 sensores; FNO y U-Net reciben medias de cada malla.'} El indicador fuera de distribución usa 64 entradas distintas.</p>
  </Widget>;
}
