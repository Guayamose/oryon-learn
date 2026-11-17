import { useState } from 'react';
import { Widget, Segmented, Readout, num } from '@/widgets/kit';

type Split = 'aleatoria' | 'temporal';
// Salida de la celda de auditoría Elliptic con semilla 0.
const DATA = {
  aleatoria: { auc: 0.5026868419538576, ap: 0.09941783042470825, train: 37251, test: 4657, positive: 455 },
  temporal: { auc: 0.5411980071288566, ap: 0.05059410764187926, train: 29894, test: 8841, positive: 408 },
};

/** Compara una partición aleatoria con otra temporal en transacciones Elliptic. */
export default function TransaccionesTemporales() {
  const [split, setSplit] = useState<Split>('aleatoria');
  const d = DATA[split];
  return <Widget
    hint="Cambia la partición y compara AUC, precisión media y prevalencia."
    onReset={() => setSplit('aleatoria')}
    controls={<Segmented label="Partición" value={split} onChange={setSplit} options={[
      { value: 'aleatoria', label: 'Aleatoria' }, { value: 'temporal', label: 'Temporal' },
    ]} />}
    readouts={<><Readout label="ROC-AUC en test" value={num(d.auc, 4)} /><Readout label="Precisión media en test" value={num(d.ap, 4)} /><Readout label="Proporción positiva de test" value={num(d.positive / d.test, 4)} /><Readout label="Entrenamiento / test etiquetados" value={`${d.train} / ${d.test}`} /></>}
  >
    <div style={{ padding: '1rem 0.5rem', display: 'grid', gap: '0.8rem' }}>
      {[{ name: 'ROC-AUC', value: d.auc }, { name: 'Precisión media', value: d.ap }].map(row => <div key={row.name}>
        <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', marginBottom: '0.25rem' }}>{row.name}</div>
        <div style={{ height: 20, borderRadius: 4, overflow: 'hidden', background: 'var(--surface-3)' }}><div style={{ width: `${row.value * 100}%`, height: '100%', background: 'var(--viz-1)' }} /></div>
      </div>)}
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}><span>0</span><span>1</span></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Evaluación al cierre de cada ventana. Cambian los casos de test y su prevalencia; los resultados no identifican una causa de la diferencia.</p>
    </div>
  </Widget>;
}
