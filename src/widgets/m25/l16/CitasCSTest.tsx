import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, r2, useNarrow } from '@/widgets/kit';
import { CITAS } from './citasData';

type Stage = 'base' | 'corrected' | 'smooth';
const POS = [[240, 95], [95, 35], [180, 25], [380, 35], [385, 155], [130, 160]];

/** Muestra seis nodos reales y exactitudes de validación medidas en ogbn-arxiv. */
export default function CitasCSTest() {
  const [a, setA] = useState(2);
  const [b, setB] = useState(2);
  const [stage, setStage] = useState<Stage>('corrected');
  const narrow = useNarrow();
  const row = CITAS.grid[a * 4 + b];
  const classes = stage === 'base' ? CITAS.base_class : stage === 'corrected' ? row.corrected_class : row.smooth_class;
  const rows = [{ label: 'MLP base', value: CITAS.base }, { label: 'Corrección', value: row.corrected }, { label: 'Suavizado', value: row.smooth }];
  return <Widget
    hint="Elige el paso y cambia los coeficientes. El borde grueso marca etiquetas de entrenamiento."
    onReset={() => { setA(2); setB(2); setStage('corrected'); }}
    controls={<><Segmented label="Paso en los nodos" value={stage} onChange={setStage} options={[
      { value: 'base', label: 'Base' }, { value: 'corrected', label: 'Corrección' }, { value: 'smooth', label: 'Suavizado' },
    ]} /><Slider label="Corrección α" value={a / 4} min={0} max={0.75} step={0.25} format={v => num(v, 2)} onChange={v => setA(Math.round(v * 4))} /><Slider label="Suavizado β" value={b / 4} min={0} max={0.75} step={0.25} format={v => num(v, 2)} onChange={v => setB(Math.round(v * 4))} /></>}
    readouts={<><Readout label="Exactitud de validación, base" value={num(CITAS.base, 4)} /><Readout label="Tras corrección" value={num(row.corrected, 4)} /><Readout label="Tras suavizado" value={num(row.smooth, 4)} /></>}
  >
    <svg viewBox="0 0 480 200" role="img" aria-label="Muestra de seis nodos de ogbn-arxiv con clases predichas" style={{ width: '100%', height: 'auto' }}>
      {CITAS.edges.map(([i, j]) => <line key={`${i}-${j}`} x1={POS[i][0]} y1={POS[i][1]} x2={POS[j][0]} y2={POS[j][1]} stroke="var(--line-strong)" strokeWidth="2" />)}
      {POS.map(([x, y], i) => <g key={i}>
        {stage !== 'base' && <circle cx={x} cy={y} r={r2(20 + 7 * Math.min(row.correction[i] / 2, 1))} fill="none" stroke="var(--viz-1)" strokeWidth="3" opacity="0.7" />}
        <circle cx={x} cy={y} r="17" fill="var(--viz-surface)" stroke={CITAS.training[i] ? 'var(--ink)' : 'var(--line-strong)'} strokeWidth={CITAS.training[i] ? 3 : 1.5} />
        <text x={x} y={y + 5} textAnchor="middle" fill="var(--ink)" fontSize={narrow ? 18 : 14}>{classes[i]}</text>
        <title>{`Nodo ${CITAS.sample[i]}, clase predicha ${classes[i]}, cambio L1 por corrección ${num(row.correction[i], 3)}${CITAS.training[i] ? ', entrenamiento' : ', etiqueta oculta'}`}</title>
      </g>)}
    </svg>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', padding: '0 0.5rem' }}>El número es la clase predicha. En corrección y suavizado, el anillo azul crece con el cambio L1 de la corrección; no representa una probabilidad. Se muestran seis nodos elegidos, no todo el grafo.</div>
    <div style={{ padding: '0.8rem 0.5rem', display: 'grid', gap: '0.65rem' }}>
      {rows.map(item => <div key={item.label}>
        <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', marginBottom: '0.2rem' }}>{item.label}</div>
        <div style={{ height: 16, borderRadius: 4, overflow: 'hidden', background: 'var(--surface-3)' }}><div style={{ width: `${item.value * 100}%`, height: '100%', background: 'var(--viz-1)' }} /></div>
      </div>)}
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}><span>0</span><span>1</span></div>
    </div>
  </Widget>;
}
