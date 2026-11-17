import { useState } from 'react';
import { Widget, Segmented, Readout, num } from '@/widgets/kit';

type Split = 'aleatoria' | 'andamio';
const RESULTS = {
  aleatoria: { auc: 0.7498914930555556, shared: 1398, similar: 11, train: 32896, test: 4112, pair: '37778 / 37777', similarity: 1.0 },
  andamio: { auc: 0.7228721040326165, shared: 0, similar: 4, train: 32898, test: 4111, pair: '9046 / 9034', similarity: 0.9534883720930233 },
};

/** Muestra los resultados de la celda local de auditoría, no un benchmark GNN. */
export default function ParticionesMoleculares() {
  const [split, setSplit] = useState<Split>('aleatoria');
  const data = RESULTS[split];
  return <Widget
    hint="Cambia la partición y compara el solapamiento con el AUC."
    onReset={() => setSplit('aleatoria')}
    controls={<Segmented label="Partición" value={split} onChange={setSplit} options={[
      { value: 'aleatoria', label: 'Aleatoria' }, { value: 'andamio', label: 'Andamiaje OGB' },
    ]} />}
    readouts={<><Readout label="AUC en test" value={num(data.auc, 4)} /><Readout label="Andamios en train y test" value={String(data.shared)} /><Readout label="Vecino Tanimoto ≥ 0.9 en muestra de 200" value={String(data.similar)} /><Readout label="Par más cercano: filas test / train" value={data.pair} /><Readout label="Tanimoto de ese par" value={num(data.similarity, 4)} /></>}
  >
    <div style={{ padding: '1rem 0.5rem', color: 'var(--ink)' }}>
      <div style={{ fontSize: 'var(--text-sm)', marginBottom: '0.5rem' }}>AUC de regresión logística, una ejecución</div>
      <div style={{ width: '100%', height: 24, background: 'var(--surface-3)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ width: `${data.auc * 100}%`, height: '100%', background: 'var(--viz-1)' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)', marginTop: '0.35rem' }}><span>0</span><span>1</span></div>
      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
        {data.train} moléculas de entrenamiento y {data.test} de test analizables. Siete moléculas no se pudieron analizar con esta versión de RDKit y se excluyeron. La similitud se mide con huellas finitas, no prueba identidad.
      </p>
    </div>
  </Widget>;
}
