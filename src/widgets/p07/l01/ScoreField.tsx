import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, r2 } from '@/widgets/kit';
import { exactScore, learnedScore, type Point } from './model';

type Mode = 'both' | 'exact' | 'learned';
const coords = Array.from({length:9},(_,i)=>-3+i*.75);
const sx = (x:number) => 240+64*x;
const sy = (y:number) => 240-64*y;

export default function ScoreField() {
  const [t,setT] = useState(.2);
  const [mode,setMode] = useState<Mode>('both');
  const oracle = exactScore([1,0],t), learned = learnedScore([1,0],t);
  function arrows(fn:(p:Point,t:number)=>Point, color:string, offset:number) {
    return coords.flatMap(x=>coords.map(y=>{
      const [dx,dy] = fn([x,y],t), norm = Math.hypot(dx,dy);
      const length = Math.min(.34,norm*.08), divisor = Math.max(norm,1e-12);
      const ex = x+dx/divisor*length, ey = y+dy/divisor*length;
      return <g key={x+':'+y} stroke={color} strokeWidth="2" fill={color}>
        <line x1={r2(sx(x)+offset)} y1={r2(sy(y)+offset)} x2={r2(sx(ex)+offset)} y2={r2(sy(ey)+offset)} />
        <circle cx={r2(sx(ex)+offset)} cy={r2(sy(ey)+offset)} r="2" />
      </g>;
    }));
  }
  return <Widget hint="Compara las direcciones del campo y mueve el tiempo; la longitud de las flechas está limitada."
    onReset={()=>{setT(.2);setMode('both');}}
    controls={<>
      <Segmented label="Campo" value={mode} onChange={setMode} options={[
        {value:'both',label:'Ambos'}, {value:'exact',label:'Exacto'}, {value:'learned',label:'Aprendido'}]} />
      <Slider label="Tiempo t" min={.01} max={1} step={.01} value={t} onChange={setT} format={v=>num(v,2)} />
    </>}
    readouts={<>
      <Readout label="Exacto en (1, 0)" value={'('+num(oracle[0],2)+', '+num(oracle[1],2)+')'} />
      <Readout label="Red en (1, 0)" value={'('+num(learned[0],2)+', '+num(learned[1],2)+')'} />
    </>}>
    <svg viewBox="0 0 480 480" role="img" aria-label="Campos de score en una rejilla bidimensional" style={{width:'100%',maxHeight:480}}>
      <line x1="32" y1="240" x2="448" y2="240" stroke="var(--axis)" />
      <line x1="240" y1="32" x2="240" y2="448" stroke="var(--axis)" />
      {mode !== 'learned' && arrows(exactScore,'var(--viz-1)',-2)}
      {mode !== 'exact' && arrows(learnedScore,'var(--viz-5)',2)}
      <text x="25" y="466" fill="var(--ink-2)" fontSize="14">−3</text>
      <text x="435" y="466" fill="var(--ink-2)" fontSize="14">3</text>
      <text x="446" y="232" fill="var(--ink-2)" fontSize="14">x₁</text>
      <text x="247" y="24" fill="var(--ink-2)" fontSize="14">x₂</text>
    </svg>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)',margin:'var(--space-2)'}}>
      <span style={{color:'var(--viz-1)'}}>● Exacto</span> · <span style={{color:'var(--viz-5)'}}>● Aprendido</span>. El extremo de cada línea indica dirección; los colores se desplazan para facilitar la comparación.
    </p>
  </Widget>;
}
