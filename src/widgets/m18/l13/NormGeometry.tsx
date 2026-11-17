import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, useThemeTokens } from '@/widgets/kit';
import { Scene3D, Arrow3D, PlaneSpan, Curve3D } from '@/widgets/kit/Scene3D';

const circle = (plane: number): [number,number,number][] => Array.from({length: 97}, (_,i) => {
  const a = 2*Math.PI*i/96, c = Math.sqrt(3)*Math.cos(a), s = Math.sqrt(3)*Math.sin(a);
  return plane === 0 ? [c,s,0] : plane === 1 ? [c,0,s] : [0,c,s];
});

/** Compara el efecto geométrico de centrar y normalizar un vector en tres dimensiones. */
export default function NormGeometry() {
  const [shift, setShift] = useState(0);
  const [scale, setScale] = useState(1);
  const t = useThemeTokens();
  const x = [1, 0.5, 0].map(v => scale * v + shift);
  const mean = x.reduce((a, b) => a + b, 0) / 3;
  const centered = x.map(v => v - mean);
  const rms = Math.sqrt(x.reduce((a, b) => a + b * b, 0) / 3 + 0.01);
  const std = Math.sqrt(centered.reduce((a, b) => a + b * b, 0) / 3 + 0.01);
  const rn = x.map(v => v / rms) as [number, number, number];
  const ln = centered.map(v => v / std) as [number, number, number];
  return <Widget hint="Desplaza o escala la entrada y gira la escena. El centrado elimina el desplazamiento común." onReset={() => { setShift(0); setScale(1); }}
    controls={<><Slider label="Desplazamiento común" value={shift} min={-2} max={2} step={0.1} onChange={setShift} /><Slider label="Escala positiva" value={scale} min={0.2} max={2} step={0.1} onChange={setScale} /></>}
    readouts={<><Readout label="Media de la entrada" value={num(mean, 2)} /><Readout label="Media de RMSNorm" value={num(rn.reduce((a,b) => a+b, 0)/3, 2)} /><Readout label="Media de LayerNorm" value={num(ln.reduce((a,b) => a+b, 0)/3, 2)} /></>}>
    <Legend items={[{label:'Entrada', color:'var(--viz-1)', kind:'line'}, {label:'RMSNorm', color:'var(--viz-2)', kind:'line'}, {label:'LayerNorm', color:'var(--viz-5)', kind:'line'}]} />
    <Scene3D height={350} extent={3} camera={[5, -6, 5]} ariaLabel="Vectores antes y después de la normalización">
      <PlaneSpan u={[0.7071,-0.7071,0]} v={[0.4082,0.4082,-0.8165]} color={t.viz[4]} extent={2} opacity={0.3} />
      {[0,1,2].map(i => <Curve3D key={i} points={circle(i)} color={t.ink2} width={1} />)}
      <Arrow3D to={x as [number,number,number]} color={t.viz[0]} />
      <Arrow3D to={rn} color={t.viz[1]} />
      <Arrow3D to={ln} color={t.viz[4]} />
    </Scene3D>
  </Widget>;
}
