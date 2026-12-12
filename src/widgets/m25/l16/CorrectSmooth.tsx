import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, useNarrow } from '@/widgets/kit';

type Stage = 'base' | 'corrected' | 'smooth';
const BASE = [0.7, 0.45, 0.55, 0.3];
const TRUTH = [1, 1, 0, 0];
const P = [[0, 1, 0, 0], [0.5, 0, 0.5, 0], [0, 0.5, 0, 0.5], [0, 0, 1, 0]];

function diffuse(seed: number[], alpha: number) {
  let state = seed.slice();
  for (let t = 0; t < 40; t++) {
    state = P.map((row, i) => alpha * row.reduce((sum, weight, j) => sum + weight * state[j], 0) + (1 - alpha) * seed[i]);
  }
  return state;
}

/** Propaga residuos conocidos y después predicciones en una cadena explícita de cuatro nodos. */
export default function CorrectSmooth({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [alpha, setAlpha] = useState(0.5);
  const [beta, setBeta] = useState(0.5);
  const [stage, setStage] = useState<Stage>('base');
  const narrow = useNarrow();
  const error = diffuse([TRUTH[0] - BASE[0], 0, 0, TRUTH[3] - BASE[3]], alpha);
  const corrected = BASE.map((v, i) => v + error[i]);
  const seed = [TRUTH[0], corrected[1], corrected[2], TRUTH[3]];
  const smooth = diffuse(seed, beta);
  const current = stage === 'base' ? BASE : stage === 'corrected' ? corrected : smooth;
  const accuracy = [1, 2].filter(i => (current[i] >= 0.5 ? 1 : 0) === TRUTH[i]).length / 2;
  return <Widget locale={locale}
    hint={en?"Change the step and adjust propagation. End nodes are training; middle nodes are illustrative test.":"Cambia de paso y ajusta la propagación. Los nodos de los extremos son entrenamiento; los centrales son test ilustrativo."}
    onReset={() => { setAlpha(0.5); setBeta(0.5); setStage('base'); }}
    controls={<>
      <Segmented label={en?"Step":"Paso"} value={stage} onChange={setStage} options={[
        { value: 'base', label: 'Base' }, { value: 'corrected', label: en ? 'Correction' : 'Corrección' }, { value: 'smooth', label: en ? 'Smoothing' : 'Suavizado' },
      ]} />
      <Slider label={en?"Residual propagation":"Propagación de residuos"} value={alpha} min={0} max={0.9} step={0.05} onChange={setAlpha} />
      <Slider label={en?"Prediction propagation":"Propagación de predicciones"} value={beta} min={0} max={0.9} step={0.05} onChange={setBeta} />
    </>}
    readouts={<Readout label={en?"Accuracy on two illustrative test nodes":"Exactitud en dos nodos de test ilustrativo"} value={`${num(accuracy * 100, 0)} %`} />}
  >
    <svg viewBox="0 0 480 140" role="img" aria-label={en?"Four-node chain with class-zero scores":"Cadena de cuatro nodos con puntuaciones de la clase cero"} style={{ width: '100%', height: 'auto' }}>
      {[0, 1, 2].map(i => <line key={i} x1={60 + i * 120} y1="55" x2={180 + i * 120} y2="55" stroke="var(--line-strong)" strokeWidth="2" />)}
      {current.map((value, i) => <g key={i}>
        <circle cx={60 + i * 120} cy="55" r="18" fill={value >= 0.5 ? 'var(--viz-1)' : 'var(--viz-2)'} stroke="var(--viz-surface)" strokeWidth="2" />
        <text x={60 + i * 120} y="60" textAnchor="middle" fill="var(--viz-surface)" fontSize="16" fontWeight="bold">{value >= 0.5 ? '0' : '1'}</text>
        <text x={60 + i * 120} y="99" textAnchor="middle" fill="var(--ink)" fontSize={narrow ? 19 : 15}>{num(value, 2)}</text>
        <text x={60 + i * 120} y="122" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 16 : 12}>{i === 0 || i === 3 ? (narrow || en ? 'train' : 'entrenamiento') : 'test'}</text>
      </g>)}
    </svg>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en?"The number inside each node is its predicted class. Values below are class 0 scores, not calibrated probabilities after correction.":"El número dentro de cada nodo es su clase predicha. Los valores debajo son puntuaciones de clase 0, no probabilidades calibradas después de corregir."}</p>
  </Widget>;
}
