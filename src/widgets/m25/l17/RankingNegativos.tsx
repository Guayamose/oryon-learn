import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, num } from '@/widgets/kit';

// Una ejecución reproducida de karate_models.py: 13 consultas y cuatro negativos por consulta.
const results = [
  { name: 'Vecinos comunes', random: [2, 8, 10, 13], hard: [0, 0, 9, 9] },
  { name: 'GAE', random: [5, 6, 9, 9], hard: [3, 7, 7, 9] },
  { name: 'SEAL simplificado', random: [4, 8, 13, 13], hard: [1, 2, 4, 7] },
  { name: 'NBF simplificado', random: [0, 0, 13, 13], hard: [0, 0, 13, 13] },
];
type Group = 'random' | 'hard';

export default function RankingNegativos() {
  const [group, setGroup] = useState<Group>('random');
  const [k, setK] = useState(2);
  const top = Math.max(...results.map(row => row[group][k - 1]));
  return <Widget hint="Compara el mismo test con cuatro negativos aleatorios o próximos por consulta y cambia K." onReset={() => { setGroup('random'); setK(2); }}
    controls={<><Segmented label="Negativos" value={group} onChange={setGroup} options={[{ value: 'random', label: 'Aleatorios' }, { value: 'hard', label: 'A dos saltos' }]} /><Slider label="K" value={k} min={1} max={4} step={1} onChange={setK} /></>}
    readouts={<><Readout label={`Mejor Hits@${k}`} value={num(top / 13, 3)} /><Readout label="Consultas de test" value="13" /><Readout label="Negativos por consulta" value="4" /></>}
  >
    <div style={{ display: 'grid', gap: '0.8rem', padding: '1rem' }}>
      {results.map((row, i) => <div key={row.name}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', color: 'var(--ink)' }}><span>{row.name}</span><span>{row[group][k - 1]}/13</span></div>
        <div style={{ background: 'var(--surface-2)', height: '1rem', borderRadius: '0.3rem', overflow: 'hidden' }}><div style={{ width: `${100 * row[group][k - 1] / 13}%`, height: '100%', background: `var(--viz-${i + 1})` }} /></div>
      </div>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', padding: '0 1rem' }}>Una sola partición y semilla del grafo social Karate. Los modelos SEAL y NBF son versiones reducidas; los negativos se filtran usando el grafo completo conocido. No es una evaluación temporal ni una comparación concluyente.</p>
  </Widget>;
}
