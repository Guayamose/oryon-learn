import { useState } from 'react';
import { Widget, Plot, InfiniteLine, PointMark, Draggable, Slider, Readout, Legend, num } from '@/widgets/kit';

/** Línea epipolar para un par de cámaras idénticas, sin rotación relativa. */
export default function Epipolar({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const english = locale === 'en';
  const [u, setU] = useState(0.5), [v, setV] = useState(0.4);
  const [b, setB] = useState(1), [tz, setTz] = useState(0.8);
  // E = [(-b,0,tz)]x. l = E (u,v,1).
  const a = -tz * v, c = -b * v, d = tz * u + b;
  const n2 = a*a + d*d;
  const point: [number, number] = n2 > 1e-12 ? [-c*a/n2, -c*d/n2] : [0, 0];
  const direction: [number, number] = [-d, a];
  const finite = Math.abs(tz) > 0.05;
  const ex = finite ? -b/tz : 0;
  return <Widget layout="bottom" hint={english ? "Drag the point in the first view and change translation. Bring tz toward zero to move the epipole to infinity." : "Arrastra el punto de la primera vista y cambia la traslación. Acerca tz a cero para llevar el epipolo al infinito."} onReset={() => {setU(0.5); setV(0.4); setB(1); setTz(0.8);}}
    controls={<><Slider label={english ? "Point u₁" : "Punto u₁"} value={u} min={-1} max={1} step={0.05} onChange={setU} /><Slider label={english ? "Point v₁" : "Punto v₁"} value={v} min={-1} max={1} step={0.05} onChange={setV} /><Slider label={english ? "Lateral baseline b" : "Línea base lateral b"} value={b} min={0.3} max={1.5} step={0.1} onChange={setB} /><Slider label={english ? "Axial translation tz" : "Traslación axial tz"} value={tz} min={-0.8} max={0.8} step={0.05} onChange={setTz} /></>}
    readouts={<><Readout label={english ? "Horizontal epipole" : "Epipolo horizontal"} value={finite ? num(ex, 2) : (english ? "At infinity" : "En el infinito")} /><Readout label={english ? "Coefficient a" : "Coeficiente a"} value={num(a, 2)} /><Readout label={english ? "Coefficient b" : "Coeficiente b"} value={num(d, 2)} /><Readout label={english ? "Coefficient c" : "Coeficiente c"} value={num(c, 2)} /></>}>
    <Legend items={[{label: (english ? "Point in first image" : "Punto de la primera imagen"), color: 'var(--viz-2)', kind: 'dot'}, {label: (english ? "Line in second image" : "Recta en la segunda imagen"), color: 'var(--viz-1)', kind: 'line'}, {label: (english ? "Epipole, if visible" : "Epipolo, si visible"), color: 'var(--viz-5)', kind: 'dot'}]} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',gap:'1rem'}}>
      <div style={{minWidth:0}}><Plot x={[-2,2]} y={[-2,2]} height={300} ariaLabel={english ? "First image, draggable point" : "Primera imagen, punto arrastrable"}>
        <Draggable value={[u,v]} onChange={p => {setU(Math.max(-1,Math.min(1,p[0]))); setV(Math.max(-1,Math.min(1,p[1])));}} color="var(--viz-2)" name={english ? "Point in first image" : "Punto en primera imagen"} />
      </Plot></div>
      <div style={{minWidth:0}}><Plot x={[-2, 2]} y={[-2, 2]} height={300} ariaLabel={english ? "Epipolar line in normalized second-image coordinates" : "Recta epipolar en coordenadas normalizadas de la segunda imagen"}>
        {n2 > 1e-12 && <InfiniteLine point={point} direction={direction} color="var(--viz-1)" />}
        {finite && Math.abs(ex) <= 2 && <PointMark at={[ex, 0]} color="var(--viz-5)" r={5} />}
      </Plot></div>
    </div>
  </Widget>;
}
