import { useState } from 'react';
import { Widget, Plot, PointMark, Slider, Readout, Legend, rng } from '@/widgets/kit';

type Pt = [number, number];
/** Resuelve el sistema de ocho incógnitas con pivoteo; rechaza muestras degeneradas. */
function solve(A: number[][], y: number[]): number[] | null {
  const M = A.map((r, i) => [...r, y[i]]);
  for (let j = 0; j < 8; j++) {
    let p = j;
    for (let i = j + 1; i < 8; i++) if (Math.abs(M[i][j]) > Math.abs(M[p][j])) p = i;
    if (Math.abs(M[p][j]) < 1e-8) return null;
    [M[j], M[p]] = [M[p], M[j]];
    const d = M[j][j];
    for (let k = j; k <= 8; k++) M[j][k] /= d;
    for (let i = 0; i < 8; i++) if (i !== j) {
      const q = M[i][j];
      for (let k = j; k <= 8; k++) M[i][k] -= q * M[j][k];
    }
  }
  return M.map(r => r[8]);
}
function apply(h: number[], [x, y]: Pt): Pt | null {
  const w = h[6]*x+h[7]*y+1;
  return Math.abs(w) < 1e-7 ? null : [(h[0]*x+h[1]*y+h[2])/w, (h[3]*x+h[4]*y+h[5])/w];
}
function fit(a: Pt[], b: Pt[]): number[] | null {
  const A: number[][] = [], y: number[] = [];
  a.forEach(([x, z], i) => {
    const [u,v] = b[i];
    A.push([x,z,1,0,0,0,-u*x,-u*z], [0,0,0,x,z,1,-v*x,-v*z]); y.push(u,v);
  });
  return solve(A,y);
}
const source: Pt[] = Array.from({length: 24}, (_, i) => [-1.2 + 0.48*(i%6), -0.9 + 0.6*Math.floor(i/6)]);
const truth = [0.9, 0.1, 0.12, -0.08, 0.85, -0.1, 0.08, -0.05];

/** RANSAC con muestras deterministas de cuatro correspondencias de un plano sintético. */
export default function Consensus({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const english = locale === 'en';
  const [iteration, setIteration] = useState(1), [outliers, setOutliers] = useState(6), [threshold, setThreshold] = useState(0.08);
  const gen = rng(74);
  const target = source.map((p, i): Pt => {
    const q = apply(truth, p)!;
    const bad: Pt = [gen.uniform()*2.8-1.4, gen.uniform()*2.2-1.1];
    const noise: Pt = [gen.normal(0,0.015), gen.normal(0,0.015)];
    return i < outliers ? bad : [q[0]+noise[0], q[1]+noise[1]];
  });
  const sampler = rng(1234);
  let ids: number[] = [];
  for (let j = 0; j < iteration; j++) {
    ids = [];
    while (ids.length < 4) { const id = sampler.int(0, source.length-1); if (!ids.includes(id)) ids.push(id); }
  }
  const h = fit(ids.map(i => source[i]), ids.map(i => target[i]));
  const predicted = source.map(p => h && apply(h,p));
  const inliers = predicted.map((p,i) => !!p && Math.hypot(p[0]-target[i][0],p[1]-target[i][1]) < threshold);
  const w = (source.length-outliers)/source.length;
  const n = w === 1 ? 1 : Math.ceil(Math.log(0.01)/Math.log(1-Math.pow(w,4)));
  return <Widget layout="bottom" hint={english ? "Advance through samples. Observe whether predicted points fall near observations; change threshold and contamination." : "Avanza por las muestras. Observa si los puntos predichos caen cerca de las observaciones; cambia el umbral y la contaminación."} onReset={() => {setIteration(1); setOutliers(6); setThreshold(0.08);}}
    controls={<><Slider label={english ? "Iteration" : "Iteración"} value={iteration} min={1} max={40} step={1} onChange={setIteration} /><Slider label={english ? "Generated outliers" : "Atípicos generados"} value={outliers} min={0} max={12} step={1} onChange={setOutliers} /><Slider label={english ? "Distance threshold" : "Umbral de distancia"} value={threshold} min={0.02} max={0.3} step={0.01} onChange={setThreshold} /></>}
    readouts={<><Readout label={english ? "Consensus for this sample" : "Consenso de esta muestra"} value={h ? String(inliers.filter(Boolean).length) : (english ? "Degenerate sample" : "Muestra degenerada")} /><Readout label={english ? "Approximate iterations at 99%" : "Iteraciones aproximadas al 99 %"} value={String(n)} /></>}>
    <Legend items={[{label:(english ? "Compatible observation" : "Observación compatible"), color:'var(--viz-1)', kind:'dot'}, {label:(english ? "Observation outside threshold" : "Observación fuera de umbral"), color:'var(--viz-8)', kind:'dot'}, {label:(english ? "Minimal sample" : "Muestra mínima"), color:'var(--viz-5)', kind:'dot'}, {label:(english ? "Prediction" : "Predicción"), color:'var(--ink-2)', kind:'dot'}]} />
    <Plot x={[-2,2]} y={[-1.6,1.6]} ariaLabel={english ? "Observed and homography-predicted correspondences in the second view" : "Correspondencias observadas y predichas por la homografía en la segunda vista"}>
      {target.map((p,i) => <PointMark key={`t${i}`} at={p} r={ids.includes(i) ? 6 : 4} color={ids.includes(i) ? 'var(--viz-5)' : inliers[i] ? 'var(--viz-1)' : 'var(--viz-8)'} />)}
      {predicted.map((p,i) => p && Math.abs(p[0]) < 2 && Math.abs(p[1]) < 1.6 ? <PointMark key={`p${i}`} at={p} r={3} color="var(--ink-2)" hollow /> : null)}
    </Plot>
  </Widget>;
}
