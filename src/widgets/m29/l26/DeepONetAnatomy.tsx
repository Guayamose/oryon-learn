import type { Locale } from '@/lib/i18n';
import { useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './widget_data.json';
import { predictSlice, solveDarcy } from './drawSolver';

/** Corte central de un DeepONet entrenado en tres casos FEM reservados. */
export default function DeepONetAnatomy({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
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
  const component=[{name:t("Contribución de la base", "Basis contribution"),color:'var(--viz-3)',points:points(s.contributions[basis])}];
  return <Widget locale={locale} layout="bottom" hint={t("Elige un caso o dibuja el coeficiente; la salida suma 32 contribuciones más el sesgo, multiplicadas por el factor de contorno.", "Choose a case or draw the coefficient; the output sums 32 contributions plus bias, multiplied by the boundary factor.")}
    onReset={() => {setSample(0);setBasis(0);setMode('sample');setLine(Array(17).fill(1));setPoint(8);}}
    controls={<><Segmented label={t("Entrada", "Input")} value={mode} onChange={setMode} options={[{value:'sample',label:t("Casos", "Cases")},{value:'draw',label:t("Dibujar", "Draw")}]} />
      {mode==='sample'?<Slider label={t("Caso reservado", "Held-out case")} value={sample} min={0} max={2} step={1} onChange={setSample} format={v=>`${v+1}`} />:<>
        <Slider label={t("Punto editable", "Editable point")} value={point} min={0} max={16} step={1} onChange={setPoint} format={v=>`x = ${num(v/16,2)}`} />
        <Slider label={t("Coeficiente en el punto", "Coefficient at point")} value={line[point]} min={.2} max={3} step={.05} onChange={v=>setLine(old=>old.map((x,i)=>i===point?v:x))} format={v=>num(v,2)} />
      </>}
      <Slider label={t("Componente del tronco", "Trunk component")} value={basis} min={0} max={31} step={1} onChange={setBasis} format={v=>`${v+1}`} /></>}
    readouts={<><Readout label={t("Coeficiente de rama", "Branch coefficient")} value={num(s.branch[basis],4)} /><Readout label={t("Sesgo", "Bias")} value={num(s.bias,4)} /></>}>
    {mode==='draw' && <><p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{t("Arrastra para dibujar a(x) entre 0.2 y 3; se extiende igual en toda la dirección y. También puedes editar cada punto con los controles.", "Drag to draw a(x) between 0.2 and 3; it extends unchanged along y. You can also edit each point with the controls.")}</p>
      <svg viewBox="0 0 320 140" width="100%" role="img" aria-label={t("Coeficiente dibujable; usa los controles para editarlo con teclado", "Drawable coefficient; use the controls to edit it with the keyboard")} style={{touchAction:'none',background:'var(--viz-surface)',border:'1px solid var(--border)'}}
        onPointerDown={e=>{drawing.current=true;last.current=null;e.currentTarget.setPointerCapture(e.pointerId);paint(e);}}
        onPointerMove={e=>{if(drawing.current)paint(e);}}
        onPointerUp={()=>{drawing.current=false;last.current=null;}}
        onPointerCancel={()=>{drawing.current=false;last.current=null;}}>
        <polyline fill="none" stroke="var(--viz-1)" strokeWidth="2" points={line.map((v,i)=>`${i*20},${(3-v)/2.8*140}`).join(' ')} />
      </svg></>}
    <LineChart series={[{name:t("Coeficiente de entrada", "Input coefficient"),color:'var(--viz-1)',points:points(s.input)}]} x={{label:t("x, con y = 0.5", "x, with y = 0.5"),domain:[0,1]}} y={{label:'a(x, 0.5)'}} height={170} />
    <LineChart series={output} x={{label:t("x, con y = 0.5", "x, with y = 0.5"),domain:[0,1]}} y={{label:t("Solución", "Solution")}} height={220} />
    <LineChart series={component} x={{label:t("x, con y = 0.5", "x, with y = 0.5"),domain:[0,1]}} y={{label:''}} height={180} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{mode==='sample'?t("Tres entradas reservadas y soluciones FEM reales.", "Three held-out inputs and actual FEM solutions."):t("El FEM P1 se resuelve de nuevo para el campo dibujado; la entrada puede estar fuera de distribución.", "P1 FEM is solved again for the drawn field; the input may be out of distribution.")} {t('La rama recibe 17×17 sensores. Las bases no son necesariamente ortogonales y su escala depende de la parametrización.', 'The branch receives 17×17 sensors. Bases are not necessarily orthogonal and their scale depends on parametrization.')}</p>
  </Widget>;
}
