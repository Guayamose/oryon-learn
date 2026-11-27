import { useEffect, useState } from 'react';
import { Button, Legend, Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';
import traces from './walker-traces.json';

type Algorithm = 'PPO' | 'SAC';
type Force = '0' | '50' | '100' | '200';
const footHeights = traces.flatMap(episode => episode.positions.flatMap(frame => [frame[3][1], frame[6][1]]));
const minHeight = Math.min(0, ...footHeights), maxHeight = Math.max(0.01, ...footHeights);
const heightY = (height: number) => r2(125 - 105 * (height - minHeight) / (maxHeight - minHeight));

export default function WalkerViewer() {
  const [algorithm, setAlgorithm] = useState<Algorithm>('PPO');
  const [force, setForce] = useState<Force>('0');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const episode = traces.find(row => row.algorithm === algorithm && row.magnitude === Number(force));
  if (!episode) throw new Error('Falta una trayectoria medida');
  const last = episode.positions.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (step >= last) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setStep(value => Math.min(last, value + 1)), 50);
    return () => window.clearTimeout(timer);
  }, [playing, step, last]);
  const points = episode.positions[step];
  const origin = points[0][0];
  const toXY = (index: number) => [300 + (points[index][0] - origin) * 180, 310 - points[index][1] * 160];
  const links = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 6]];
  return <Widget hint="Avanza el episodio. La cámara sigue al torso; el desplazamiento se mide en el mundo."
    onReset={() => { setAlgorithm('PPO'); setForce('0'); setStep(0); setPlaying(false); }}
    controls={<>
      <Segmented label="Política" value={algorithm} onChange={value => { setAlgorithm(value); setStep(0); setPlaying(false); }}
        options={[{ value: 'PPO', label: 'PPO' }, { value: 'SAC', label: 'SAC' }]} />
      <Segmented label="Fuerza máxima (N)" value={force} onChange={value => { setForce(value); setStep(0); setPlaying(false); }}
        options={['0', '50', '100', '200'].map(value => ({ value: value as Force, label: value }))} />
      <Slider label="Fotograma guardado" min={0} max={last} step={1} value={step}
        onChange={value => { setPlaying(false); setStep(value); }} />
      <Button onClick={() => { if (step === last) setStep(0); setPlaying(!playing); }}>{playing ? 'Pausar' : 'Reproducir'}</Button>
    </>}
    readouts={<>
      <Readout label="Fuerza aplicada" value={`${num(episode.forces[step], 0)} N`} />
      <Readout label="Desplazamiento desde primer fotograma" value={`${num(origin - episode.positions[0][0][0], 2)} m`} />
      <Readout label="Retorno del episodio completo" value={num(episode.return, 1)} />
      <Readout label="Final observado" value={episode.fell ? 'Caída' : 'Horizonte'} />
    </>}>
    <svg viewBox="0 0 600 340" width="100%" role="img" aria-label="Esquema de la trayectoria medida de Walker2d">
      <line x1="0" y1="310" x2="600" y2="310" stroke="var(--viz-axis)" strokeWidth="2" />
      {links.map(([a, b], i) => { const [x1, y1] = toXY(a), [x2, y2] = toXY(b);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i < 3 ? 'var(--viz-1)' : 'var(--viz-2)'} strokeWidth="12" strokeLinecap="round" />;
      })}
      {points.map((_, i) => { const [x, y] = toXY(i); return <circle key={i} cx={x} cy={y} r="7" fill="var(--ink-2)" />; })}
    </svg>
    <svg viewBox="0 0 600 150" width="100%" role="img" aria-label="Altura de los cuerpos de ambos pies durante el episodio">
      {[minHeight, (minHeight+maxHeight)/2, maxHeight].map(height => <g key={height}>
        <line x1="50" x2="570" y1={heightY(height)} y2={heightY(height)} stroke="var(--viz-grid)" />
        <text x="44" y={heightY(height)+5} textAnchor="end" fill="var(--ink-2)" fontSize="18">{num(height, 2)}</text>
      </g>)}
      {[3, 6].map((body, series) => <polyline key={body} fill="none" stroke={`var(--viz-${series+1})`} strokeWidth="2"
        points={episode.positions.map((frame, i) => `${r2(50+520*i/Math.max(last,1))},${heightY(frame[body][1])}`).join(' ')} />)}
      <line x1={50+520*step/Math.max(last,1)} x2={50+520*step/Math.max(last,1)} y1="15" y2="125" stroke="var(--ink-2)" strokeDasharray="4 4" />
      <text x="50" y="147" fill="var(--ink-2)" fontSize="18">0</text>
      <text x="570" y="147" textAnchor="end" fill="var(--ink-2)" fontSize="18">índice {last}</text>
    </svg>
    <Legend items={[{ label: 'Pie derecho', color: 'var(--viz-1)', kind: 'line' }, { label: 'Pie izquierdo', color: 'var(--viz-2)', kind: 'line' }]} />
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', padding: '0 0.75rem 0.5rem' }}>
      Esquema que une posiciones de cuerpos MuJoCo, no sus geometrías ni contactos. La gráfica muestra altura en metros de los cuerpos de los pies, no fuerzas de contacto. El primer fotograma sigue a la primera acción. Semilla de evaluación {episode.seed}, semilla de entrenamiento {episode.training_seed}.
    </div>
  </Widget>;
}
