import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

/** Contrasta la saturación de BM25 con una frecuencia lineal para tres longitudes. */
export default function Saturation() {
  const [k, setK] = useState(1.2);
  const [b, setB] = useState(0.75);
  const term = (f: number, length: number) => f === 0 ? 0 : f * (k + 1) / (f + k * (1 - b + b * length));
  const xs = Array.from({ length: 81 }, (_, i) => i / 10);
  const series = [
    { name: 'Corto: mitad de la media', color: 'var(--viz-1)', points: xs.map(x => [x, term(x, 0.5)] as [number, number]) },
    { name: 'Medio', color: 'var(--viz-2)', points: xs.map(x => [x, term(x, 1)] as [number, number]) },
    { name: 'Largo: doble de la media', color: 'var(--viz-3)', points: xs.map(x => [x, term(x, 2)] as [number, number]) },
    { name: 'TF lineal', color: 'var(--ink-2)', dashed: true, points: xs.map(x => [x, x] as [number, number]) },
  ];
  return <Widget layout="bottom" hint="Cambia k1 y b. Compara las pendientes iniciales y el límite al repetir el término." onReset={() => { setK(1.2); setB(0.75); }} controls={<><Slider label="Saturación k1" value={k} min={0.1} max={3} step={0.1} onChange={setK}/><Slider label="Normalización b" value={b} min={0} max={1} step={0.05} onChange={setB}/></>} readouts={<><Readout label="Límite BM25 / IDF" value={num(k + 1, 2)}/><Readout label="Largo, frecuencia 4 / IDF" value={num(term(4, 2), 2)}/></>}>
    <LineChart series={series} x={{ label: 'Frecuencia del término', domain: [0, 8] }} y={{ label: 'Contribución / IDF', domain: [0, 8] }} height={280}/>
  </Widget>;
}
