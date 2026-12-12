import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Button, Legend, Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';
import weights from './fluid_weights.json';

type Point = [number, number];
type Segment = [Point, Point];
type Layer = { weight: number[][]; bias: number[] };
const radius = 0.115, dt = 0.012, steps = 400;

function network(r: number, layers: Layer[]) {
  let a = [r];
  layers.forEach((layer, index) => {
    a = layer.weight.map((row, i) => {
      const z = row.reduce((sum, w, j) => sum + w * a[j], layer.bias[i]);
      return index < layers.length - 1 ? Math.tanh(z) : z;
    });
  });
  return Math.max(0, a[0]);
}

export function simulate(count: number, segments: Segment[], layers?: Layer[]) {
  // Interpolar una tabla densa conserva la ley radial y evita ejecutar el MLP
  // varias decenas de miles de veces durante cada cálculo de trayectoria.
  const table=layers ? Array.from({length:2049},(_,i)=>network(i/2048,layers)) : null;
  const learnedForce=(r:number)=>{
    if(!table)return 0;
    const x=r*2048,i=Math.min(2047,Math.floor(x)),f=x-i;
    return table[i]*(1-f)+table[i+1]*f;
  };
  const pos: Point[] = Array.from({length: count}, (_, i) => [0.25 + (i % 5) * 0.075, 0.08 + Math.floor(i / 5) * 0.075]);
  const vel: Point[] = pos.map(() => [0, 0]);
  const frames: Point[][] = [pos.map(p => [...p] as Point)];
  for (let t = 0; t < steps; t++) {
    const force: Point[] = pos.map(() => [0, 0.8]);
    for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
      const dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1];
      const d = Math.hypot(dx, dy);
      if (d > 1e-8 && d < radius) {
        const scaled = d / radius;
        const strength = 22 * (table ? learnedForce(scaled) : (1 - scaled) ** 2);
        const fx = strength * dx / d, fy = strength * dy / d;
        force[i][0] -= fx; force[i][1] -= fy; force[j][0] += fx; force[j][1] += fy;
      }
    }
    pos.forEach((p, i) => {
      vel[i][0] = (vel[i][0] + dt * force[i][0]) * 0.999;
      vel[i][1] = (vel[i][1] + dt * force[i][1]) * 0.999;
      p[0] += dt * vel[i][0]; p[1] += dt * vel[i][1];
      for (let axis = 0; axis < 2; axis++) {
        if (p[axis] < 0.025) { p[axis] = 0.025; vel[i][axis] = Math.abs(vel[i][axis]) * 0.65; }
        if (p[axis] > 0.975) { p[axis] = 0.975; vel[i][axis] = -Math.abs(vel[i][axis]) * 0.65; }
      }
      for (const [a, b] of segments) {
        const dx = b[0] - a[0], dy = b[1] - a[1], length2 = dx * dx + dy * dy;
        if (length2 < 1e-8) continue;
        const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2));
        const qx = a[0] + u * dx, qy = a[1] + u * dy;
        const nx = p[0] - qx, ny = p[1] - qy, distance = Math.hypot(nx, ny);
        if (distance > 1e-8 && distance < 0.025) {
          const ux = nx / distance, uy = ny / distance;
          p[0] = qx + 0.025 * ux; p[1] = qy + 0.025 * uy;
          const vn = vel[i][0] * ux + vel[i][1] * uy;
          if (vn < 0) { vel[i][0] -= 1.65 * vn * ux; vel[i][1] -= 1.65 * vn * uy; }
        }
      }
    });
    frames.push(pos.map(p => [...p] as Point));
  }
  return frames;
}

/** Dos dinámicas independientes comparten estado inicial y fronteras. */
export default function FluidSandbox({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [count, setCount] = useState(20), [step, setStep] = useState(200);
  const [model, setModel] = useState<'clean'|'noisy'>('noisy');
  const [playing, setPlaying] = useState(false);
  const [segments, setSegments] = useState<Segment[]>([[[0.2, 0.65], [0.55, 0.75]]]);
  const start = useRef<Point | null>(null);
  const truth = useMemo(() => simulate(count, segments), [count, segments]);
  const learned = useMemo(() => simulate(count, segments, weights[model].layers), [count, segments, model]);
  useEffect(()=>{
    if(!playing)return;
    const timer=window.setInterval(()=>setStep(old=>old>=steps?0:old+1),50);
    return ()=>window.clearInterval(timer);
  },[playing]);
  const a = truth[step], b = learned[step];
  const error = Math.sqrt(a.reduce((sum, p, i) => sum + (p[0] - b[i][0])**2 + (p[1] - b[i][1])**2, 0) / (2 * count));
  const point = (event: PointerEvent<SVGSVGElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)), Math.max(0, Math.min(1, (event.clientY - box.top) / box.height))];
  };
  return <Widget locale={locale} hint={en?"Drag on the box to add a segment; pour more particles and compare both trajectories.":"Arrastra sobre el recuadro para añadir un segmento; vierte más partículas y compara ambas trayectorias."} onReset={() => {setCount(20); setStep(200); setModel('noisy'); setPlaying(false); setSegments([[[0.2, 0.65], [0.55, 0.75]]]);}}
    controls={<><Segmented label={en?"Training":"Entrenamiento"} value={model} onChange={setModel} options={[{value:'clean',label:en?'Without noise':'Sin ruido'},{value:'noisy',label:en?'With noise':'Con ruido'}]}/>
      <Slider label={en?"Step":"Paso"} value={step} min={0} max={steps} step={1} onChange={setStep}/>
      <Button onClick={() => setPlaying(!playing)}>{playing?(en?'Pause':'Pausar'):(en?'Play':'Reproducir')}</Button>
      <Button onClick={() => setCount(Math.min(40, count + 5))} disabled={count >= 40}>{en?'Pour five particles':'Verter cinco partículas'}</Button>
      <Button onClick={() => setSegments([])}>{en?'Clear obstacles':'Borrar obstáculos'}</Button></>}
    readouts={<><Readout label={en?"Particles":"Partículas"} value={String(count)}/><Readout label={en?"RMSE per coordinate":"RMSE por coordenada"} value={num(error,4)}/></>}>
    <Legend items={[{label:en?'reference (circle)':'referencia (círculo)',color:'var(--ink-2)',kind:'dot'},{label:en?'learned model (square)':'modelo aprendido (cuadrado)',color:'var(--viz-5)',kind:'area'}]}/>
    <svg viewBox="0 0 400 400" style={{width:'100%',display:'block',touchAction:'none'}} role="img" aria-label={en?"Particles and drawable obstacles":"Partículas y obstáculos dibujables"}
      onPointerDown={event => {start.current=point(event); event.currentTarget.setPointerCapture(event.pointerId);}}
      onPointerUp={event => {const begin=start.current; if(begin) {const end=point(event); if(Math.hypot(end[0]-begin[0],end[1]-begin[1])>0.02) setSegments(old=>[...old,[begin,end]]); start.current=null;}}}
      onPointerCancel={() => {start.current=null;}}>
      <rect x="1" y="1" width="398" height="398" fill="var(--surface)" stroke="var(--viz-axis)"/>
      {segments.map(([p,q],i)=><line key={i} x1={r2(p[0]*400)} y1={r2(p[1]*400)} x2={r2(q[0]*400)} y2={r2(q[1]*400)} stroke="var(--viz-2)" strokeWidth="7" strokeLinecap="round"/>)}
      {a.map((p,i)=><g key={i}><line x1={r2(p[0]*400)} y1={r2(p[1]*400)} x2={r2(b[i][0]*400)} y2={r2(b[i][1]*400)} stroke="var(--line-strong)" strokeWidth="1"/><circle cx={r2(p[0]*400)} cy={r2(p[1]*400)} r="5" fill="var(--ink-2)"/><rect x={r2(b[i][0]*400)-4} y={r2(b[i][1]*400)-4} width="8" height="8" fill="var(--viz-5)"/></g>)}
    </svg>
  </Widget>;
}
