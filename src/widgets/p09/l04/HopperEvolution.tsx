import { useEffect, useState } from 'react';
import { Widget, Slider, Readout, Legend, num, fmtCount, r2 } from '@/widgets/kit';

type Snapshot = { steps: number; meanReturn: number; video: string };

// Medias del barrido definitivo PPO propio, semilla 0; cinco episodios por checkpoint.
const CHECKPOINTS: Snapshot[] = [
  { steps: 0, meanReturn: 107.290, video: 'hopper-step0.mp4' },
  { steps: 200000, meanReturn: 436.347, video: 'hopper-step200000.mp4' },
  { steps: 400000, meanReturn: 1308.462, video: 'hopper-step400000.mp4' },
  { steps: 600000, meanReturn: 2198.410, video: 'hopper-step600000.mp4' },
  { steps: 800000, meanReturn: 1347.522, video: 'hopper-step800000.mp4' },
  { steps: 1000000, meanReturn: 1597.226, video: 'hopper-step1000000.mp4' },
];
const VIDEOS = import.meta.glob<string>('./hopper-step*.mp4', { eager: true, query: '?url', import: 'default' });
const EXPECTED_STEPS = [0, 200000, 400000, 600000, 800000, 1000000];

function ReturnPlot({ selected }: { selected: number }) {
  const values = CHECKPOINTS.map(p => p.meanReturn);
  const min = Math.min(...values), max = Math.max(...values);
  const padding = Math.max(1, (max - min) * 0.1);
  const lower = min - padding, upper = max + padding;
  const left = 58, right = 410, top = 18, bottom = 180;
  const maxStep = CHECKPOINTS[CHECKPOINTS.length - 1].steps;
  const minStep = CHECKPOINTS[0].steps;
  const x = (step: number) => r2(left + (right - left) * (step - minStep) / (maxStep - minStep));
  const y = (score: number) => r2(bottom - (bottom - top) * (score - lower) / (upper - lower));
  return <>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', marginTop: '0.7rem' }}>Retorno medio de los episodios de evaluación</div>
    <svg viewBox="0 0 440 224" role="img" aria-label="Retorno de evaluación frente a pasos de entrenamiento, para una sola semilla de entrenamiento" style={{ display: 'block', width: '100%', maxWidth: 620, margin: '0 auto' }}>
      {[min, (min + max) / 2, max].map((v, i) => <g key={i}>
        <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--viz-grid)" />
        <text x={left - 7} y={y(v) + 5} textAnchor="end" fontSize="13" fill="var(--ink-2)">{num(v, 0)}</text>
      </g>)}
      <line x1={x(CHECKPOINTS[selected].steps)} x2={x(CHECKPOINTS[selected].steps)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="4 4" />
      {CHECKPOINTS.map((p, i) => <circle key={p.steps} cx={x(p.steps)} cy={y(p.meanReturn)} r={i === selected ? 5.5 : 3.5} fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="1.3" />)}
      <text x={left} y={bottom + 18} fontSize="13" fill="var(--ink-2)">{fmtCount(minStep)}</text>
      <text x={right} y={bottom + 18} textAnchor="end" fontSize="13" fill="var(--ink-2)">{fmtCount(maxStep)}</text>
      <text x={(left + right) / 2} y="220" textAnchor="middle" fontSize="14" fill="var(--ink-2)">Pasos de entorno durante el entrenamiento</text>
    </svg>
    <Legend items={[{ label: 'Media de cinco episodios por checkpoint', color: 'var(--viz-1)', kind: 'dot' }]} />
  </>;
}

export default function HopperEvolution() {
  const [selected, setSelected] = useState(0);
  const [mediaReady, setMediaReady] = useState(false);
  useEffect(() => { setMediaReady(true); }, []);

  const complete = CHECKPOINTS.length === EXPECTED_STEPS.length && CHECKPOINTS.every((p, i) => p.steps === EXPECTED_STEPS[i] && Boolean(VIDEOS[`./${p.video}`]));
  if (!complete) return <Widget>
    <div style={{ padding: '1rem', color: 'var(--ink-2)' }}>
      Las grabaciones y la curva del barrido definitivo aún no están disponibles.
    </div>
  </Widget>;

  const point = CHECKPOINTS[selected];
  const src = VIDEOS[`./${point.video}`];
  return <Widget layout="bottom" onReset={() => setSelected(0)}
    hint="Selecciona un checkpoint y reproduce su episodio. Cada punto resume cinco evaluaciones y el vídeo muestra una sola de ellas."
    controls={<Slider label="Checkpoint del entrenamiento" value={selected} min={0} max={CHECKPOINTS.length - 1} step={1} onChange={setSelected} format={i => `${fmtCount(CHECKPOINTS[i].steps)} pasos`} />}
    readouts={<>
      <Readout label="Implementación y semilla de entrenamiento" value="PPO propio, 0" />
      <Readout label="Semilla del episodio grabado" value="400000" />
      <Readout label="Retorno medio de cinco episodios" value={num(point.meanReturn, 3)} color="var(--viz-1)" emphasis />
    </>}>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.84rem', lineHeight: 1.5 }}>
      Un entrenamiento de PPO propio en Hopper-v5, con semilla 0. Cada vídeo reproduce el episodio completo de evaluación con semilla 400000 y el normalizador guardado en el checkpoint. Los colores de los segmentos se cambiaron solo para distinguirlos. Las fluctuaciones observadas no implican una mejora garantizada.
    </div>
    {mediaReady && src ? <video key={src} src={src} controls playsInline preload="metadata" aria-label={`Episodio de Hopper evaluado tras ${point.steps} pasos de entrenamiento`} style={{ display: 'block', width: '100%', maxWidth: 520, aspectRatio: '4 / 3', objectFit: 'contain', background: 'var(--ink)', margin: '0.6rem auto 0' }} /> :
      <div style={{ maxWidth: 520, aspectRatio: '4 / 3', display: 'grid', placeItems: 'center', color: 'var(--ink-2)', background: 'var(--surface)', margin: '0.6rem auto 0' }}>
        {mediaReady ? 'Grabación no disponible para este checkpoint.' : 'Preparando la grabación.'}
      </div>}
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', textAlign: 'center', marginTop: '0.35rem' }}>
      Vídeo: un episodio. Puntos: media de cinco semillas de evaluación para el mismo checkpoint.
    </div>
    <ReturnPlot selected={selected} />
  </Widget>;
}
