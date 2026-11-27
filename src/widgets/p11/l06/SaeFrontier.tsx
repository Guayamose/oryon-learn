import { useState } from 'react';
import { Widget, LineChart, Select, Readout, num, pct } from '@/widgets/kit';
import results from './sae-results.json';

export type SaeResult = {
  kind: string; features: number; k: number | null; l1: number;
  l0: number; recovered: number | null; normalized_mse: number; dead_fraction: number;
};

/** Compara mediciones reales de dispersión y pérdida recuperada por configuración. */
export default function SaeFrontier() {
  const [chosen, setChosen] = useState('0');
  const selected = results[Number(chosen)] ?? results[0];
  const names = (r: SaeResult) => r.kind === 'topk' ? `TopK ${r.features}, k=${r.k}` : `L1 ${r.features}, λ=${r.l1}`;
  const groups = ([1536,3072] as const).flatMap(width => (['l1','topk'] as const).map(kind => {
    const points = results.filter(r => r.features === width && r.kind === kind && r.recovered !== null)
      .map(r => [r.l0, r.recovered as number] as [number,number]).sort((a,b) => a[0]-b[0]);
    return { name: `${kind === 'l1' ? 'L1' : 'TopK'}, ${width} latentes`, points };
  })).filter(group => group.points.length > 0);
  if (!selected || groups.length === 0) return <p>No hay métricas de pérdida recuperada para representar.</p>;
  const density = selected.l0 / selected.features;
  return <Widget layout="bottom" hint="Selecciona una configuración; compara su dispersión, fidelidad y latentes inactivos." onReset={() => setChosen('0')}
    controls={<Select label="Configuración medida" value={chosen} onChange={setChosen} options={results.map((r,i) => ({ value: String(i), label: names(r) }))} />}
    readouts={<><Readout label="L0 medio" value={num(selected.l0,2)} /><Readout label="Pérdida recuperada" value={selected.recovered === null ? 'no definida' : num(selected.recovered,3)} emphasis /><Readout label="Latentes inactivos en validación" value={pct(selected.dead_fraction)} /><Readout label="Densidad media" value={pct(density)} /><Readout label="Error normalizado" value={num(selected.normalized_mse,3)} /></>}>
    <LineChart series={groups} x={{label:'L0 medio'}} y={{label:'Pérdida recuperada'}} marker={selected.l0} height={280} />
    <p style={{ color:'var(--ink-2)',fontSize:'0.8rem' }}>Cada punto procede de un entrenamiento y una evaluación. Las líneas unen los parámetros ensayados; no prueban el comportamiento entre puntos ni garantizan una frontera óptima.</p>
  </Widget>;
}
