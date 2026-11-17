import { useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './widget_data.json';
import { predictSlice, solveDarcy } from './drawSolver';

/** Corte central de un DeepONet entrenado en tres casos FEM reservados. */
export default function DeepONetAnatomy() {
  const [sample,setSample]=useState(0);
  const [basis,setBasis]=useState(0);
  const [mode,setMode]=useState<'sample'|'draw'>('sample');
  const [line,setLine]=useState<number[]>(()=>Array(17).fill(1));
  const [point,setPoint]=useState(8);
  const drawing=useRef(false);
  const last=useRef<number|null>(null);
  const custom=useMemo(()=>{
    if(mode!=='draw') return null;
    const field=Array.from({length:17},()=>line).flat();
    const fem=solveDarcy(field),pred=predictSlice(field);
    return {input:line,truth:fem.slice(8*17,9*17),prediction:pred.prediction,
      contributions:pred.contributions,branch:pred.branch,bias:data.samples[0].bias};
  },[mode,line]);
  const s=custom??data.samples[sample];
  const paint=(event:React.PointerEvent<SVGSVGElement>)=>{
    const rect=event.currentTarget.getBoundingClientRect();
    const index=Math.max(0,Math.min(16,Math.round((event.clientX-rect.left)/rect.width*16)));
    const value=Math.max(.2,Math.min(3,3-(event.clientY-rect.top)/rect.height*2.8));
    const previous=last.current;
    setLine(old=>{const next=old.slice();
      if(previous!==null && previous!==index){const start=old[previous],distance=Math.abs(index-previous),sign=Math.sign(index-previous);
        for(let j=0;j<=distance;j++)next[previous+j*sign]=start+(value-start)*j/distance;
      } else next[index]=value;
      return next;});
    last.current=index;setPoint(index);
  };
  const points=(a:number[]) => a.map((y,i) => [i/16,y] as [number,number]);
  const output=[{name:'FEM',color:'var(--viz-1)',points:points(s.truth)},
    {name:'DeepONet',color:'var(--viz-2)',points:points(s.prediction)}];
  const component=[{name:'Contribución de la base',color:'var(--viz-3)',points:points(s.contributions[basis])}];
  return <Widget layout="bottom" hint="Elige un caso o dibuja el coeficiente; la salida suma 32 contribuciones más el sesgo, multiplicadas por el factor de contorno."
    onReset={() => {setSample(0);setBasis(0);setMode('sample');setLine(Array(17).fill(1));setPoint(8);}}
    controls={<><Segmented label="Entrada" value={mode} onChange={setMode} options={[{value:'sample',label:'Casos'},{value:'draw',label:'Dibujar'}]} />
      {mode==='sample'?<Slider label="Caso reservado" value={sample} min={0} max={2} step={1} onChange={setSample} format={v=>`${v+1}`} />:<>
        <Slider label="Punto editable" value={point} min={0} max={16} step={1} onChange={setPoint} format={v=>`x = ${num(v/16,2)}`} />
        <Slider label="Coeficiente en el punto" value={line[point]} min={.2} max={3} step={.05} onChange={v=>setLine(old=>old.map((x,i)=>i===point?v:x))} format={v=>num(v,2)} />
      </>}
      <Slider label="Componente del tronco" value={basis} min={0} max={31} step={1} onChange={setBasis} format={v=>`${v+1}`} /></>}
    readouts={<><Readout label="Coeficiente de rama" value={num(s.branch[basis],4)} /><Readout label="Sesgo" value={num(s.bias,4)} /></>}>
    {mode==='draw' && <><p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Arrastra para dibujar a(x) entre 0.2 y 3; se extiende igual en toda la dirección y. También puedes editar cada punto con los controles.</p>
      <svg viewBox="0 0 320 140" width="100%" role="img" aria-label="Coeficiente dibujable; usa los controles para editarlo con teclado" style={{touchAction:'none',background:'var(--viz-surface)',border:'1px solid var(--border)'}}
        onPointerDown={e=>{drawing.current=true;last.current=null;e.currentTarget.setPointerCapture(e.pointerId);paint(e);}}
        onPointerMove={e=>{if(drawing.current)paint(e);}}
        onPointerUp={()=>{drawing.current=false;last.current=null;}}
        onPointerCancel={()=>{drawing.current=false;last.current=null;}}>
        <polyline fill="none" stroke="var(--viz-1)" strokeWidth="2" points={line.map((v,i)=>`${i*20},${(3-v)/2.8*140}`).join(' ')} />
      </svg></>}
    <LineChart series={[{name:'Coeficiente de entrada',color:'var(--viz-1)',points:points(s.input)}]} x={{label:'x, con y = 0.5',domain:[0,1]}} y={{label:'a(x, 0.5)'}} height={170} />
    <LineChart series={output} x={{label:'x, con y = 0.5',domain:[0,1]}} y={{label:'Solución'}} height={220} />
    <LineChart series={component} x={{label:'x, con y = 0.5',domain:[0,1]}} y={{label:''}} height={180} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{mode==='sample'?'Tres entradas reservadas y soluciones FEM reales.':'El FEM P1 se resuelve de nuevo para el campo dibujado; la entrada puede estar fuera de distribución.'} La rama recibe 17×17 sensores. Las bases no son necesariamente ortogonales y su escala depende de la parametrización.</p>
  </Widget>;
}
