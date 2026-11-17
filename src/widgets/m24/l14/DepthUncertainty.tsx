import { useState } from 'react';
import { Widget, LineChart, Plot, Segment, Polygon, PointMark, Legend, Slider, Readout, num, type Vec2 } from '@/widgets/kit';

/** Incertidumbre local de disparidad para un par estéreo rectificado. */
export default function Depth() {
  const [b, setB] = useState(0.2), [sigma, setSigma] = useState(1), [z, setZ] = useState(5);
  const f = 500;
  const error = (depth: number) => depth * depth * sigma / (f * b);
  const points: [number, number][] = Array.from({length: 100}, (_, i) => {const x = 0.1 + i * 0.1; return [x, error(x)];});
  const u = f*b/(2*z), e = sigma/Math.sqrt(2);
  const reconstruct = (u1: number, u2: number): Vec2 => {const zz=f*b/(u1-u2); return [-b/2+u1*zz/f,zz];};
  const finite = 2*u > 2*e;
  const region: Vec2[] = finite ? [reconstruct(u-e,-u-e), reconstruct(u+e,-u-e), reconstruct(u+e,-u+e), reconstruct(u-e,-u+e)] : [];
  return <Widget layout="bottom" hint="Reduce la línea base o aumenta la profundidad. La aproximación se degrada cuando la incertidumbre de disparidad deja de ser pequeña respecto a la disparidad." onReset={() => {setB(0.2); setSigma(1); setZ(5);}}
    controls={<><Slider label="Línea base b (m)" value={b} min={0.05} max={0.5} step={0.01} onChange={setB} /><Slider label="Desviación de disparidad (px)" value={sigma} min={0.1} max={2} step={0.1} onChange={setSigma} /><Slider label="Profundidad Z (m)" value={z} min={1} max={10} step={0.1} onChange={setZ} /></>}
    readouts={<><Readout label="Disparidad (px)" value={num(f*b/z, 2)} /><Readout label="Desviación local de Z (m)" value={num(error(z), 3)} /><Readout label="σ de disparidad / disparidad" value={num(sigma*z/(f*b), 3)} /></>}>
    <Legend items={[{label:'Rayos centrales', color:'var(--ink-2)',kind:'line'}, {label:'Región por perturbación de píxeles',color:'var(--viz-1)',kind:'area'}]} />
    <Plot x={[-0.5,0.5]} y={[0,12]} equal={false} height={300} xLabel="Posición lateral (m)" yLabel="Profundidad (m)" ariaLabel="Dos cámaras, rayos y región de incertidumbre aproximada">
      <Segment from={[-b/2,0]} to={[0,z]} color="var(--ink-2)" />
      <Segment from={[b/2,0]} to={[0,z]} color="var(--ink-2)" />
      {finite && <Polygon points={region} fill="var(--viz-1)" fillOpacity={0.25} stroke="var(--viz-1)" />}
      <PointMark at={[-b/2,0]} color="var(--viz-2)" /><PointMark at={[b/2,0]} color="var(--viz-2)" /><PointMark at={[0,z]} color="var(--viz-5)" />
    </Plot>
    {!finite && <p style={{color:'var(--ink-2)'}}>La región no está acotada por delante: una perturbación admite disparidad cero.</p>}
    <LineChart series={[{name:'Desviación aproximada', points, color:'var(--viz-1)'}]} x={{label:'Profundidad (m)', domain:[0,10]}} y={{label:'Desviación de profundidad (m)', domain:[0, 8]}} height={260} marker={z} />
  </Widget>;
}
