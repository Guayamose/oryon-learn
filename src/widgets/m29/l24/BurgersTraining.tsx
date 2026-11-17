import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './burgers_training.json';

/** Muestra predicciones y pérdidas guardadas de un entrenamiento documentado de Burgers. */
export default function BurgersTraining() {
  const [index, setIndex] = useState(1);
  const snap = data.snapshots[index];
  const series = [
    { name: 'Residuo', color: 'var(--viz-1)', points: data.losses.map(row => [row[0], row[1]] as [number, number]) },
    { name: 'Inicial', color: 'var(--viz-2)', points: data.losses.map(row => [row[0], row[2]] as [number, number]) },
    { name: 'Contorno', color: 'var(--viz-3)', points: data.losses.map(row => [row[0], row[3]] as [number, number]) },
  ];
  const heatmap = (rows: number[][], label: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ color: 'var(--ink-2)', fontSize: '0.85rem', marginBottom: '0.3rem' }}>{label}</div>
      <svg viewBox="0 0 410 210" width="100%" role="img" aria-label={`${label}: x de menos uno a uno, t de cero abajo a uno arriba`}>
        <rect width="410" height="210" fill="var(--viz-surface)" />
        {rows.flatMap((row, j) => row.map((value, i) => (
          <rect key={`${j}-${i}`} x={i * 10} y={(20 - j) * 10} width="10.1" height="10.1"
            fill="var(--viz-1)" opacity={Math.min(1, Math.max(0, value))} />
        )))}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: '0.75rem' }}>
        <span>x = −1</span><span>tiempo: abajo 0, arriba 1</span><span>x = 1</span>
      </div>
    </div>
  );
  return (
    <Widget layout="bottom" hint="Recorre los cuatro estados guardados. Compara el frente con la solución exacta y las pérdidas, evaluadas en puntos de entrenamiento."
      onReset={() => setIndex(1)}
      controls={<Slider label="Estado guardado" value={index} min={0} max={3} step={1} onChange={setIndex} format={(v) => `${data.snapshots[v].step} pasos`} />}
      readouts={<><Readout label="Paso" value={`${snap.step}`} /><Readout label="Error L2 relativo en la cuadrícula" value={num(snap.relative_l2, 4)} /></>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1rem' }}>
        {heatmap(snap.prediction, 'Predicción de la PINN')}
        {heatmap(data.reference, 'Solución exacta')}
      </div>
      <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0.4rem 0' }}>Azul más intenso: valor mayor entre 0 y 1; los valores fuera de ese intervalo se saturan.</div>
      <LineChart series={series} x={{ label: 'Paso' }} y={{ label: 'Pérdida cuadrática', log: true }} marker={snap.step} height={220} />
    </Widget>
  );
}
