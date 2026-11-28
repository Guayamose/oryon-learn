import { useState } from 'react';
import { Widget, LineChart, Plot, Segment, Polygon, PointMark, Legend, Slider, Readout, num, type Vec2 } from '@/widgets/kit';

/** Incertidumbre local de disparidad para un par estéreo rectificado. */
export default function Depth({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const english = locale === 'en';
  const [b, setB] = useState(0.2), [sigma, setSigma] = useState(1), [z, setZ] = useState(5);
  const f = 500;
  const error = (depth: number) => depth * depth * sigma / (f * b);
  const points: [number, number][] = Array.from({length: 100}, (_, i) => {const x = 0.1 + i * 0.1; return [x, error(x)];});
  const u = f*b/(2*z), e = sigma/Math.sqrt(2);
  const reconstruct = (u1: number, u2: number): Vec2 => {const zz=f*b/(u1-u2); return [-b/2+u1*zz/f,zz];};
  const finite = 2*u > 2*e;
  const region: Vec2[] = finite ? [reconstruct(u-e,-u-e), reconstruct(u+e,-u-e), reconstruct(u+e,-u+e), reconstruct(u-e,-u+e)] : [];
  return <Widget layout="bottom" hint={english ? "Reduce baseline or increase depth. The approximation degrades when disparity uncertainty is no longer small relative to disparity." : "Reduce la línea base o aumenta la profundidad. La aproximación se degrada cuando la incertidumbre de disparidad deja de ser pequeña respecto a la disparidad."} onReset={() => {setB(0.2); setSigma(1); setZ(5);}}
    controls={<><Slider label={english ? "Baseline b (m)" : "Línea base b (m)"} value={b} min={0.05} max={0.5} step={0.01} onChange={setB} /><Slider label={english ? "Disparity deviation (px)" : "Desviación de disparidad (px)"} value={sigma} min={0.1} max={2} step={0.1} onChange={setSigma} /><Slider label={english ? "Depth Z (m)" : "Profundidad Z (m)"} value={z} min={1} max={10} step={0.1} onChange={setZ} /></>}
    readouts={<><Readout label={english ? "Disparity (px)" : "Disparidad (px)"} value={num(f*b/z, 2)} /><Readout label={english ? "Local deviation of Z (m)" : "Desviación local de Z (m)"} value={num(error(z), 3)} /><Readout label={english ? "Disparity σ / disparity" : "σ de disparidad / disparidad"} value={num(sigma*z/(f*b), 3)} /></>}>
    <Legend items={[{label:(english ? "Central rays" : "Rayos centrales"), color:'var(--ink-2)',kind:'line'}, {label:(english ? "Pixel-perturbation region" : "Región por perturbación de píxeles"),color:'var(--viz-1)',kind:'area'}]} />
    <Plot x={[-0.5,0.5]} y={[0,12]} equal={false} height={300} xLabel={english ? "Lateral position (m)" : "Posición lateral (m)"} yLabel={english ? "Depth (m)" : "Profundidad (m)"} ariaLabel={english ? "Two cameras, rays and approximate uncertainty region" : "Dos cámaras, rayos y región de incertidumbre aproximada"}>
      <Segment from={[-b/2,0]} to={[0,z]} color="var(--ink-2)" />
      <Segment from={[b/2,0]} to={[0,z]} color="var(--ink-2)" />
      {finite && <Polygon points={region} fill="var(--viz-1)" fillOpacity={0.25} stroke="var(--viz-1)" />}
      <PointMark at={[-b/2,0]} color="var(--viz-2)" /><PointMark at={[b/2,0]} color="var(--viz-2)" /><PointMark at={[0,z]} color="var(--viz-5)" />
    </Plot>
    {!finite && <p style={{color:'var(--ink-2)'}}>{english ? "The region is unbounded forward: a perturbation permits zero disparity." : "La región no está acotada por delante: una perturbación admite disparidad cero."}</p>}
    <LineChart series={[{name:(english ? "Approximate deviation" : "Desviación aproximada"), points, color:'var(--viz-1)'}]} x={{label:'Profundidad (m)', domain:[0,10]}} y={{label:(english ? "Depth deviation (m)" : "Desviación de profundidad (m)"), domain:[0, 8]}} height={260} marker={z} />
  </Widget>;
}
