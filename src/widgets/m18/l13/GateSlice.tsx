import type { Locale } from '@/lib/i18n';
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
export default function GateSlice({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [b, setB] = useState(0.5);
  const [a, setA] = useState(1);
  return <Widget locale={locale} hint={tr("Mueve b para cambiar el corte y a para leer la salida. Con b = 0 la rama queda anulada.", "Move b to change the slice and a to read the output. With b = 0 the branch is zeroed.")} onReset={() => {setA(1); setB(0.5);}}
    controls={<><Slider label={tr("Rama lineal b", "Linear branch b")} value={b} min={-2} max={2} step={0.1} onChange={setB} /><Slider label={tr("Entrada de puerta a", "Gate input a")} value={a} min={-3} max={3} step={0.1} onChange={setA} /></>}
    readouts={<Readout label="SiLU(a) · b" value={num(silu(a)*b, 3)} emphasis />}>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{tr("Mapa de SiLU(a) · b: azul positivo, naranja negativo; horizontal a de -3 a 3, vertical b de -2 a 2. El punto indica los valores elegidos.", "Map of SiLU(a) · b: blue positive, orange negative; horizontal a from -3 to 3, vertical b from -2 to 2. The point shows the selected values.")}</p>
    <Plot x={[-3,3]} y={[-2,2]} grid={false} axes={false} ticks={false} equal={false} height={230} ariaLabel={tr("Mapa de la salida de SwiGLU en función de a y b", "Map of SwiGLU output as a function of a and b")}>
      <HeatmapImage f={surface} color={surfaceColor} resolution={80} />
      <PointMark at={[a,b]} color="#111827" r={5} />
    </Plot>
    <Legend items={[{label:'SiLU(a) · b',color:'var(--viz-1)',kind:'line'},{label:'SiLU(a)',color:'var(--viz-2)',kind:'line'},{label:'GELU(a)',color:'var(--viz-5)',kind:'line'}]} />
    <Plot x={[-3,3]} y={[-6,6]} xLabel="a" equal={false} height={280} ariaLabel={tr("Corte de la puerta SwiGLU y comparación con GELU", "SwiGLU gate slice and comparison with GELU")}>
      <FunctionGraph f={z => silu(z)*b} color="var(--viz-1)" width={2} />
      <FunctionGraph f={silu} color="var(--viz-2)" width={2} />
      <FunctionGraph f={gelu} color="var(--viz-5)" width={2} />
      <PointMark at={[a,silu(a)*b]} color="var(--viz-1)" r={5} />
    </Plot>
  </Widget>;
}
