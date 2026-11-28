import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Arrow, Slider, Readout, Legend, num } from '@/widgets/kit';

/** Dos pares RoPE: el desplazamiento conjunto cambia las agujas, pero no su producto. */
export default function RotatingPairs({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [m, setM] = useState(2);
  const [n, setN] = useState(5);
  const [shift, setShift] = useState(0);
  const [pair, setPair] = useState(0);
  const q = [[1, 0.3], [0.6, -0.8]][pair];
  const k = [[0.2, 0.9], [1, 0.4]][pair];
  const freq = [1, 0.1];
  const rotate = (v: number[], t: number, f: number): [number, number] => [v[0]*Math.cos(t*f)-v[1]*Math.sin(t*f), v[0]*Math.sin(t*f)+v[1]*Math.cos(t*f)];
  const a = rotate(q,m+shift,freq[pair]);
  const b = rotate(k,n+shift,freq[pair]);
  const score = freq.reduce((s,f,j) => {
    const aa=rotate([[1,0.3],[0.6,-0.8]][j],m+shift,f);
    const bb=rotate([[0.2,0.9],[1,0.4]][j],n+shift,f);
    return s+aa[0]*bb[0]+aa[1]*bb[1];
  },0);
  return <Widget hint={en ? "Change m and n, then shift both positions together." : "Cambia m y n; después desplaza ambas posiciones juntas."} onReset={() => {setM(2);setN(5);setShift(0);setPair(0);}}
    controls={<><Slider label={en ? "Query position m" : "Posición de consulta m"} min={0} max={20} step={1} value={m} onChange={setM}/><Slider label={en ? "Key position n" : "Posición de clave n"} min={0} max={20} step={1} value={n} onChange={setN}/><Slider label={en ? "Shared shift" : "Desplazamiento común"} min={0} max={20} step={1} value={shift} onChange={setShift}/><Slider label={en ? "Coordinate pair" : "Par de coordenadas"} min={0} max={1} step={1} value={pair} onChange={setPair}/></>}
    readouts={<><Readout label={en ? "Distance n − m" : "Distancia n − m"} value={String(n-m)}/><Readout label={en ? "Dot product of this pair" : "Producto del par mostrado"} value={num(a[0]*b[0]+a[1]*b[1],3)}/><Readout label={en ? "Sum over both pairs" : "Suma de ambos pares"} value={num(score,3)} emphasis/></>}>
    <Legend items={[{label:en ? "Rotated query" : "Consulta rotada",color:'var(--viz-1)',kind:'line'},{label:en ? "Rotated key" : "Clave rotada",color:'var(--viz-2)',kind:'line'}]}/>
    <Plot x={[-1.5,1.5]} y={[-1.5,1.5]} ariaLabel={en ? "Rotated query and key in one pair of dimensions" : "Consulta y clave rotadas en un par de dimensiones"}><Arrow to={a} color="var(--viz-1)"/><Arrow to={b} color="var(--viz-2)"/></Plot>
  </Widget>;
}
