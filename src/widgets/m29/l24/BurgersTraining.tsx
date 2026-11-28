import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './burgers_training.json';

/** Muestra predicciones y pérdidas guardadas de un entrenamiento documentado de Burgers. */
export default function BurgersTraining({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [index, setIndex] = useState(1);
  const snap = data.snapshots[index];
  const series = [
    { name: t("Residuo", "Residual"), color: 'var(--viz-1)', points: data.losses.map(row => [row[0], row[1]] as [number, number]) },
    { name: t("Inicial", "Initial"), color: 'var(--viz-2)', points: data.losses.map(row => [row[0], row[2]] as [number, number]) },
    { name: t("Contorno", "Boundary"), color: 'var(--viz-3)', points: data.losses.map(row => [row[0], row[3]] as [number, number]) },
  ];
  const heatmap = (rows: number[][], label: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ color: 'var(--ink-2)', fontSize: '0.85rem', marginBottom: '0.3rem' }}>{label}</div>
      <svg viewBox="0 0 410 210" width="100%" role="img" aria-label={`${label}: ${t('x de menos uno a uno, t de cero abajo a uno arriba', 'x from minus one to one, t from zero at bottom to one at top')}`}>
        <rect width="410" height="210" fill="var(--viz-surface)" />
        {rows.flatMap((row, j) => row.map((value, i) => (
          <rect key={`${j}-${i}`} x={i * 10} y={(20 - j) * 10} width="10.1" height="10.1"
            fill="var(--viz-1)" opacity={Math.min(1, Math.max(0, value))} />
        )))}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: '0.75rem' }}>
        <span>x = −1</span><span>{t("tiempo: abajo 0, arriba 1", "time: bottom 0, top 1")}</span><span>x = 1</span>
      </div>
    </div>
  );
  return (
    <Widget locale={locale} layout="bottom" hint={t("Recorre los cuatro estados guardados. Compara el frente con la solución exacta y las pérdidas, evaluadas en puntos de entrenamiento.", "Browse the four saved states. Compare the front with the exact solution and losses evaluated at training points.")}
      onReset={() => setIndex(1)}
      controls={<Slider label={t("Estado guardado", "Saved state")} value={index} min={0} max={3} step={1} onChange={setIndex} format={(v) => `${data.snapshots[v].step} ${t('pasos', 'steps')}`} />}
      readouts={<><Readout label={t("Paso", "Step")} value={`${snap.step}`} /><Readout label={t("Error L2 relativo en la cuadrícula", "Relative L2 error on grid")} value={num(snap.relative_l2, 4)} /></>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1rem' }}>
        {heatmap(snap.prediction, t("Predicción de la PINN", "PINN prediction"))}
        {heatmap(data.reference, t("Solución exacta", "Exact solution"))}
      </div>
      <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0.4rem 0' }}>{t("Azul más intenso: valor mayor entre 0 y 1; los valores fuera de ese intervalo se saturan.", "Darker blue: larger value between 0 and 1; values outside that interval are clipped.")}</div>
      <LineChart series={series} x={{ label: t("Paso", "Step") }} y={{ label: t("Pérdida cuadrática", "Squared loss"), log: true }} marker={snap.step} height={220} />
    </Widget>
  );
}
