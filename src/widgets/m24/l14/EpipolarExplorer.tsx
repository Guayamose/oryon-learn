import { useState } from 'react';
import { Widget, Plot, InfiniteLine, PointMark, Draggable, Slider, Readout, Legend, num } from '@/widgets/kit';

/** Línea epipolar para un par de cámaras idénticas, sin rotación relativa. */
export default function Epipolar() {
  const [u, setU] = useState(0.5), [v, setV] = useState(0.4);
  const [b, setB] = useState(1), [tz, setTz] = useState(0.8);
  // E = [(-b,0,tz)]x. l = E (u,v,1).
  const a = -tz * v, c = -b * v, d = tz * u + b;
  const n2 = a*a + d*d;
  const point: [number, number] = n2 > 1e-12 ? [-c*a/n2, -c*d/n2] : [0, 0];
  const direction: [number, number] = [-d, a];
  const finite = Math.abs(tz) > 0.05;
  const ex = finite ? -b/tz : 0;
  return <Widget layout="bottom" hint="Arrastra el punto de la primera vista y cambia la traslación. Acerca tz a cero para llevar el epipolo al infinito." onReset={() => {setU(0.5); setV(0.4); setB(1); setTz(0.8);}}
    controls={<><Slider label="Punto u₁" value={u} min={-1} max={1} step={0.05} onChange={setU} /><Slider label="Punto v₁" value={v} min={-1} max={1} step={0.05} onChange={setV} /><Slider label="Línea base lateral b" value={b} min={0.3} max={1.5} step={0.1} onChange={setB} /><Slider label="Traslación axial tz" value={tz} min={-0.8} max={0.8} step={0.05} onChange={setTz} /></>}
    readouts={<><Readout label="Epipolo horizontal" value={finite ? num(ex, 2) : 'En el infinito'} /><Readout label="Coeficiente a" value={num(a, 2)} /><Readout label="Coeficiente b" value={num(d, 2)} /><Readout label="Coeficiente c" value={num(c, 2)} /></>}>
    <Legend items={[{label: 'Punto de la primera imagen', color: 'var(--viz-2)', kind: 'dot'}, {label: 'Recta en la segunda imagen', color: 'var(--viz-1)', kind: 'line'}, {label: 'Epipolo, si visible', color: 'var(--viz-5)', kind: 'dot'}]} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',gap:'1rem'}}>
      <div style={{minWidth:0}}><Plot x={[-2,2]} y={[-2,2]} height={300} ariaLabel="Primera imagen, punto arrastrable">
        <Draggable value={[u,v]} onChange={p => {setU(Math.max(-1,Math.min(1,p[0]))); setV(Math.max(-1,Math.min(1,p[1])));}} color="var(--viz-2)" name="Punto en primera imagen" />
      </Plot></div>
      <div style={{minWidth:0}}><Plot x={[-2, 2]} y={[-2, 2]} height={300} ariaLabel="Recta epipolar en coordenadas normalizadas de la segunda imagen">
        {n2 > 1e-12 && <InfiniteLine point={point} direction={direction} color="var(--viz-1)" />}
        {finite && Math.abs(ex) <= 2 && <PointMark at={[ex, 0]} color="var(--viz-5)" r={5} />}
      </Plot></div>
    </div>
  </Widget>;
}
