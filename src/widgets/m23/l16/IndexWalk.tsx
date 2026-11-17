import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';

const docs = ['sol luna sol', 'luna mar', 'sol mar', 'estrella sol', 'mar ola', 'luna estrella', 'sol ola', 'estrella mar', 'ola luna', 'sol sol mar'];
const query = ['sol', 'mar'];

/** Construye postings y acumula frecuencias, paso a paso, sobre un corpus fijo. */
export default function IndexWalk() {
  const [step, setStep] = useState(22);
  const indexed = Math.min(step, docs.length);
  const postings: Record<string, [number, number][]> = {};
  docs.slice(0, indexed).forEach((d, i) => {
    const counts: Record<string, number> = {};
    d.split(' ').forEach(t => counts[t] = (counts[t] || 0) + 1);
    Object.entries(counts).forEach(([t, f]) => { (postings[t] ||= []).push([i + 1, f]); });
  });
  const sums: Record<number, number> = {};
  query.slice(0, Math.max(0, step - 10)).forEach(t => (postings[t] || []).forEach(([id, f]) => sums[id] = (sums[id] || 0) + f));
  const candidates = Object.entries(sums).map(([id, score]) => ({ id: Number(id), score })).sort((a, b) => a.id - b.id);
  // Montículo mínimo: peor puntuación primero; en empates, peor es el ID mayor.
  const worse = (a: { id: number; score: number }, b: { id: number; score: number }) => a.score < b.score || (a.score === b.score && a.id > b.id);
  const heap: { id: number; score: number }[] = [];
  candidates.filter(c => c.id <= step - 12).forEach(c => {
    if (heap.length < 3) {
      heap.push(c);
      let j = heap.length - 1;
      while (j > 0) { const p = Math.floor((j - 1) / 2); if (!worse(heap[j], heap[p])) break; [heap[j], heap[p]] = [heap[p], heap[j]]; j = p; }
    } else if (worse(heap[0], c)) {
      heap[0] = c;
      let j = 0;
      while (2 * j + 1 < heap.length) { let child = 2 * j + 1; if (child + 1 < heap.length && worse(heap[child + 1], heap[child])) child++; if (!worse(heap[child], heap[j])) break; [heap[j], heap[child]] = [heap[child], heap[j]]; j = child; }
    }
  });
  const top = [...heap].sort((a, b) => b.score - a.score || a.id - b.id);
  const visits = query.slice(0, Math.max(0, step - 10)).reduce((n, t) => n + (postings[t]?.length || 0), 0);
  return <Widget layout="bottom" hint="Recorre documentos, términos de consulta y candidatos al montículo. La puntuación del ejemplo es la suma de frecuencias." onReset={() => setStep(22)} controls={<Slider label="Paso: indexar, acumular y seleccionar" value={step} min={0} max={22} step={1} onChange={setStep}/>} readouts={<><Readout label="Postings visitados" value={String(visits)}/><Readout label="Pares documento-término en barrido" value={String(Math.min(2, Math.max(0, step - 10)) * docs.length)}/></>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))', gap: '1rem', padding: '1rem', color: 'var(--ink)' }}>
      <div><strong>Documentos indexados: {indexed}/10</strong>{docs.map((d, i) => <div key={d + i} style={{ opacity: i < indexed ? 1 : 0.4 }}>D{i + 1}: {d}</div>)}</div>
      <div><strong>Postings (documento, frecuencia)</strong>{Object.keys(postings).sort().map(t => <div key={t}>{t}: {postings[t].map(([id, f]) => `D${id} (${f})`).join(', ')}</div>)}</div>
      <div><strong>Top 3 provisional</strong>{top.length ? top.map((v, i) => <div key={v.id}>{i + 1}. D{v.id}: {v.score}</div>) : <div>Avanza hasta seleccionar candidatos.</div>}<p>Montículo (raíz primero): {heap.length ? heap.map(v => `D${v.id}:${v.score}`).join(', ') : 'vacío'}. Cada candidato compite con la raíz.</p></div>
    </div>
  </Widget>;
}
