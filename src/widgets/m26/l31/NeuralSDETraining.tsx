import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { LineChart, Readout, Slider, Widget, num, type Vec2 } from '@/widgets/kit';
import training from './training-data.json';

const result = training.result;
const snapshots = result.snapshots;
const x = result.grid;
const times = result.times;

/** Curvas y cuantiles de una ejecución corta real del laboratorio de EDE latente. */
export default function NeuralSDETraining({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [index, setIndex] = useState(0);
  const snapshot = snapshots[index];
  const prior: Vec2[] = x.map((value, i) => [value, snapshot.drift[i]]);
  const truth: Vec2[] = x.map((value) => [value, value - value ** 3]);
  const median = (fan: number[][]): Vec2[] => times.map((time, i) => [time, fan[1][i]]);
  const band = (fan: number[][]): [number, number, number][] => times.map((time, i) => [time, fan[0][i], fan[2][i]]);
  const elbo: Vec2[] = snapshots.map((entry) => [entry.epoch, -entry.heldout_neg_elbo]);
  return <Widget locale={locale} layout="bottom" hint={tr("Recorre las épocas y compara las tres lecturas.")}
    onReset={() => setIndex(0)}
    controls={<Slider label={tr("Época")} value={index} min={0} max={snapshots.length - 1} step={1} onChange={setIndex} format={(i) => String(snapshots[i].epoch)} />}
    readouts={<><Readout label={tr("Época de la ejecución corta")} value={String(snapshot.epoch)} emphasis />
      <Readout label={tr("ELBO reservado estimado")} value={num(-snapshot.heldout_neg_elbo, 2)} />
      <Readout label={tr("Difusión aprendida")} value={num(snapshot.sigma, 3)} />
      <Readout label={tr("Difusión del generador")} value="0.700" /></>}>
    <p style={{ margin: '0 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Una EDE latente se entrenó sobre un doble pozo sintético con observaciones ausentes. Estas curvas proceden de una ejecución corta real:")}{" "}{training.epochs} {""}{tr("épocas,")}{" "}{training.batches_per_epoch} {""}{tr("lotes por época y")}{" "}{training.train_size} {""}{tr("trayectorias de entrenamiento.")}{""}</p>
    <LineChart series={[
      { name: tr("Deriva del generador"), points: truth, color: 'var(--viz-1)' },
      { name: tr("Deriva aprendida del prior"), points: prior, color: 'var(--viz-2)' },
    ]} x={{ label: tr("Estado") }} y={{ label: tr("Deriva") }} height={220} hover={false} endDots={false} />
    <p style={{ margin: '0.7rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Abanicos 10 % a 90 % y medianas: 48 trayectorias sintéticas reservadas frente a 128 trayectorias generadas por el prior en cada época.")}{""}</p>
    <LineChart series={[
      { name: tr("Objetivo reservado"), points: median(snapshot.target_fan), band: band(snapshot.target_fan), color: 'var(--viz-1)' },
      { name: tr("Prior generado"), points: median(snapshot.fan), band: band(snapshot.fan), color: 'var(--viz-2)' },
    ]} x={{ label: tr("Tiempo"), domain: [0, 2] }} y={{ label: tr("Estado") }} height={220} hover={false} endDots={false} />
    <p style={{ margin: '0.7rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El ELBO reservado usa una muestra posterior por trayectoria y los mismos números aleatorios de evaluación en cada época. Una subida no garantiza que la ley generada coincida con la objetivo.")}{""}</p>
    <LineChart series={[{ name: tr("ELBO reservado"), points: elbo, color: 'var(--viz-3)' }]}
      x={{ label: tr("Época"), domain: [0, training.epochs] }} y={{ label: 'ELBO' }} marker={snapshot.epoch} height={200} hover={false} endDots={false} />
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El generador usa dX=(X−X³)dt+0,7dB y observaciones Y=X+ε, con ε normal de desviación 0,2. El modelo fija Y=Z+ε en las mismas unidades, con igual ruido de observación; por eso las coordenadas de X y Z son comparables. La simulación y el ELBO usan Euler en")}{" "}{training.steps} {""}{tr("pasos, no trayectorias continuas exactas.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Compartir unidades no identifica la dinámica: distintas derivas o difusiones pueden explicar observaciones discretas parecidas. El prior y la posterior comparten la difusión aprendida; su valor de referencia 0,7 es conocido solo porque estos datos son sintéticos. Los abanicos y un único ELBO Monte Carlo no prueban recuperación de la ley.")}{""}</p>
  </Widget>;
}
