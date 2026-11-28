import { useEffect, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend } from '@/widgets/kit';

type Frame = { step: number; images: string[]; points: number[][][] };
type Episode = { seed: number; checkpoint_seed: number; crop: boolean; channels: number[]; success: boolean; frames: Frame[] };
const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-5)'];

/** Puntos reales de tres canales de una política entrenada, no etiquetas de objetos. */
export default function VisionEpisode({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [episode, setEpisode] = useState<Episode | null>(null);
  const [error, setError] = useState(false);
  const [index, setIndex] = useState(0);
  const [camera, setCamera] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/data/p13/l04/keypoints/episode.json', { signal: controller.signal })
      .then(r => { if (!r.ok) throw new Error('No se pudo cargar el episodio'); return r.json(); })
      .then(setEpisode).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, []);
  if (error) return <p>{en ? 'The visual episode could not be loaded. Reload the page to try again.' : 'No se pudo cargar el episodio visual. Recarga la página para intentarlo de nuevo.'}</p>;
  if (!episode || episode.frames.length === 0) return <p>{en ? 'Loading visual episode…' : 'Cargando episodio visual…'}</p>;
  const frame = episode.frames[Math.min(index, episode.frames.length - 1)];
  const c = camera ? 1 : 0;
  return <Widget hint={en ? 'Step through an episode and change cameras. Points are spatial expectations, not object labels.' : 'Recorre un episodio y cambia de cámara. Los puntos son expectativas espaciales, no etiquetas de objetos.'}
    onReset={() => { setIndex(0); setCamera(false); }}
    controls={<><Slider label={en ? 'Episode frame' : 'Fotograma del episodio'} min={0} max={episode.frames.length-1} step={1} value={index} onChange={setIndex} />
      <Toggle label={en ? 'Oblique camera' : 'Cámara inclinada'} checked={camera} onChange={setCamera} /></>}
    readouts={<><Readout label={en ? 'Step' : 'Paso'} value={String(frame.step)} /><Readout label={en ? 'Evaluation seed' : 'Semilla de evaluación'} value={String(episode.seed)} />
      <Readout label={en ? 'Episode success' : 'Éxito del episodio'} value={episode.success ? (en ? 'Yes' : 'Sí') : 'No'} /></>}>
    <Legend items={episode.channels.map((channel, i) => ({ label: `${en ? 'Channel' : 'Canal'} ${channel}`, color: colors[i], kind: 'dot' as const }))} />
    <div style={{ position: 'relative', width: 'min(100%, 360px)', aspectRatio: '1', margin: '0 auto' }}>
      <img src={frame.images[c]} alt={camera ? (en ? 'Episode oblique camera' : 'Cámara inclinada del episodio') : (en ? 'Episode overhead camera' : 'Cámara superior del episodio')} style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }} />
      <svg viewBox="0 0 100 100" aria-label={en ? 'Expected coordinates of three channels' : 'Coordenadas esperadas de tres canales'} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        {frame.points[c].map((point, i) => <circle key={episode.channels[i]} cx={(point[0]+1)*50} cy={(point[1]+1)*50} r="2.2" fill={colors[i]} stroke="white" strokeWidth="0.6" />)}
      </svg>
    </div>
  </Widget>;
}
