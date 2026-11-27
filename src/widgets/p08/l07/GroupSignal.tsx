import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, pct, num } from '@/widgets/kit';

/** Grupo binario e hipótesis iid: muestra la pérdida de señal en grupos constantes. */
export default function GroupSignal() {
  const [k, setK] = useState(3);
  const [p, setP] = useState(25);
  const groupSize = 8;
  const mean = k / groupSize;
  const sd = Math.sqrt(mean * (1 - mean));
  const positive = sd ? (1 - mean) / (sd + 1e-8) : 0;
  const negative = sd ? -mean / (sd + 1e-8) : 0;
  const noSignal = (x: number, g: number) => x ** g + (1 - x) ** g;
  return <Widget layout="bottom" hint="Cambia los aciertos del grupo y la probabilidad de acierto por muestra. El modelo de curvas supone muestras independientes."
    onReset={() => { setK(3); setP(25); }}
    controls={<>
      <Slider label="Aciertos en el grupo de 8" value={k} min={0} max={8} step={1} onChange={setK} />
      <Slider label="Acierto por muestra p" value={p} min={5} max={95} step={5} onChange={setP} format={v => `${v} %`} />
    </>}
    readouts={<>
      <Readout label="Ventaja si acierta" value={k > 0 ? num(positive, 3) : 'Sin aciertos'} />
      <Readout label="Ventaja si falla" value={k < 8 ? num(negative, 3) : 'Sin fallos'} />
      <Readout label="Sin señal, grupo 8" value={pct(noSignal(p / 100, 8))} />
    </>}>
    <LineChart series={[2, 4, 8].map((g, i) => ({name: `Grupo ${g}`, color: `var(--viz-${i + 1})`,
      points: Array.from({length: 101}, (_, j) => [j / 100, noSignal(j / 100, g)] as [number, number])}))}
      x={{label: 'Probabilidad de acierto p', domain: [0, 1]}} y={{label: 'Probabilidad de grupo constante', domain: [0, 1]}} height={240} />
  </Widget>;
}
