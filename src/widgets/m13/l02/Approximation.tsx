import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num } from '@/widgets/kit';
import data from './data.json';

export default function Approximation() {
  const [degree, setDegree] = useState(1);
  const [i, setI] = useState(1);
  const n = [20, 40, 80, 160, 320][i];
  const row = data.polys.find(r => r.degree === degree && r.n === n)!;
  const total = row.approximation + row.estimation + row.noise;
  const scale = Math.max(.8, total) * 1.1;
  const parts = [row.approximation, row.estimation, row.noise];
  const names = ['aproximación', 'estimación', 'ruido'];
  return <Widget onReset={() => {setDegree(1);setI(1);}} hint="Busca el grado con menor riesgo para cada tamaño. Los valores son medias de 200 muestras, no una garantía para una muestra concreta."
    controls={<><Slider label="Grado del polinomio" min={0} max={5} step={1} value={degree} onChange={setDegree}/><Slider label="Tamaño de muestra" min={0} max={4} step={1} value={i} onChange={setI} format={v => String([20,40,80,160,320][v])}/></>}
    readouts={<><Readout label="Aproximación" value={num(row.approximation,4)}/><Readout label="Estimación media" value={num(row.estimation,4)}/><Readout label="Ruido irreducible" value={num(row.noise,4)}/><Readout label="Riesgo total medio" value={num(total,4)} emphasis/></>}>
    <svg viewBox="0 0 500 170" role="img" aria-label="Descomposición del riesgo medio de un polinomio" style={{width:'100%',maxWidth:600}}>
      <text x="15" y="35" fill="var(--ink-2)" fontSize="15">Riesgo medio</text>
      {parts.map((v,j) => <rect key={j} x={15+430*parts.slice(0,j).reduce((a,b)=>a+b,0)/scale} y="55" width={430*v/scale} height="45" fill={`var(--viz-${j+1})`}/>)}
      <line x1="15" x2="445" y1="110" y2="110" stroke="var(--viz-axis)"/><text x="15" y="135" fill="var(--ink-2)" fontSize="14">0</text><text x="445" y="135" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(scale,2)}</text>
    </svg><Legend items={names.map((label,i)=>({label,color:`var(--viz-${i+1})`,kind:'area' as const}))}/>
  </Widget>;
}
