import { useState } from 'react';
import { Widget, Slider, Readout, Plot, FunctionGraph, PointMark, Legend, HeatmapImage, num } from '@/widgets/kit';

const silu = (z: number) => z / (1 + Math.exp(-z));
const gelu = (z: number) => 0.5*z*(1+Math.tanh(Math.sqrt(2/Math.PI)*(z+0.044715*z**3)));
const surface = (a: number, b: number) => silu(a)*b;
const surfaceColor = (v: number) => {
  const t=Math.min(1,Math.abs(v)/6);
  const end=v>=0?[35,105,210]:[218,85,35];
  const rgb=end.map(c=>Math.round(245+(c-245)*t));
  return `rgb(${rgb.join(',')})`;
};

/** Muestra un corte de la puerta SiLU(a) multiplicada por la rama lineal b. */
export default function GateSlice() {
  const [b, setB] = useState(0.5);
  const [a, setA] = useState(1);
  return <Widget hint="Mueve b para cambiar el corte y a para leer la salida. Con b = 0 la rama queda anulada." onReset={() => {setA(1); setB(0.5);}}
    controls={<><Slider label="Rama lineal b" value={b} min={-2} max={2} step={0.1} onChange={setB} /><Slider label="Entrada de puerta a" value={a} min={-3} max={3} step={0.1} onChange={setA} /></>}
    readouts={<Readout label="SiLU(a) · b" value={num(silu(a)*b, 3)} emphasis />}>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Mapa de SiLU(a) · b: azul positivo, naranja negativo; horizontal a de -3 a 3, vertical b de -2 a 2. El punto indica los valores elegidos.</p>
    <Plot x={[-3,3]} y={[-2,2]} grid={false} axes={false} ticks={false} equal={false} height={230} ariaLabel="Mapa de la salida de SwiGLU en función de a y b">
      <HeatmapImage f={surface} color={surfaceColor} resolution={80} />
      <PointMark at={[a,b]} color="#111827" r={5} />
    </Plot>
    <Legend items={[{label:'SiLU(a) · b',color:'var(--viz-1)',kind:'line'},{label:'SiLU(a)',color:'var(--viz-2)',kind:'line'},{label:'GELU(a)',color:'var(--viz-5)',kind:'line'}]} />
    <Plot x={[-3,3]} y={[-6,6]} xLabel="a" equal={false} height={280} ariaLabel="Corte de la puerta SwiGLU y comparación con GELU">
      <FunctionGraph f={z => silu(z)*b} color="var(--viz-1)" width={2} />
      <FunctionGraph f={silu} color="var(--viz-2)" width={2} />
      <FunctionGraph f={gelu} color="var(--viz-5)" width={2} />
      <PointMark at={[a,silu(a)*b]} color="var(--viz-1)" r={5} />
    </Plot>
  </Widget>;
}
