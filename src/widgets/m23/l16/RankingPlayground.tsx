import { useState } from 'react';
import { Widget, Slider, Readout, Button, num } from '@/widgets/kit';

const initial = [0, 3, 0, 2, 1];
/** Reordena cinco relevancias y muestra métricas de ranking con ganancia lineal. */
export default function RankingPlayground({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [grades, setGrades] = useState(initial);
  const [selected, setSelected] = useState(2);
  const [k, setK] = useState(5);
  const [dragged, setDragged] = useState<number | null>(null);
  const relevant = grades.filter(g => g > 0).length;
  const hits = grades.slice(0, k).filter(g => g > 0).length;
  const first = grades.findIndex(g => g > 0);
  let seen = 0;
  const ap = grades.reduce((s, g, i) => g > 0 ? s + (++seen) / (i + 1) : s, 0) / relevant;
  const dcg = (gs: number[]) => gs.slice(0, k).reduce((s, g, i) => s + g / Math.log2(i + 2), 0);
  const ndcg = dcg(grades) / dcg([...grades].sort((a, b) => b - a));
  const move = (delta: number) => { const j = selected - 1 + delta; if (j < 0 || j >= grades.length) return; const next = [...grades]; [next[selected - 1], next[j]] = [next[j], next[selected - 1]]; setGrades(next); setSelected(j + 1); };
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag a document or select a position and use the buttons. Compare the first relevant position with graded ranking." : "Arrastra un documento o selecciona una posición y usa los botones. Compara la primera posición relevante con el orden graduado."} onReset={() => { setGrades(initial); setSelected(2); setK(5); setDragged(null); }} controls={<><Slider label={en ? "Selected position" : "Posición seleccionada"} value={selected} min={1} max={5} step={1} onChange={setSelected}/><Slider label={en ? "Cutoff k" : "Corte k"} value={k} min={1} max={5} step={1} onChange={setK}/><Button onClick={() => move(-1)}>{en ? "Move up" : "Subir"}</Button><Button onClick={() => move(1)}>{en ? "Move down" : "Bajar"}</Button></>} readouts={<><Readout label="P@k" value={num(hits / k, 3)}/><Readout label="R@k" value={num(hits / relevant, 3)}/><Readout label="MRR" value={num(first < 0 ? 0 : 1 / (first + 1), 3)}/><Readout label={en ? "Full AP" : "AP completa"} value={num(ap, 3)}/><Readout label={en ? "Linear nDCG@k" : "nDCG@k lineal"} value={num(ndcg, 3)}/></>}>
    <ol style={{ margin: 0, padding: '1rem 1rem 1rem 3rem' }}>{grades.map((g, i) => <li key={i} draggable onDragStart={() => setDragged(i)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (dragged === null || dragged === i) return; const next = [...grades]; const [item] = next.splice(dragged, 1); next.splice(i, 0, item); setGrades(next); setSelected(i + 1); setDragged(null); }} onDragEnd={() => setDragged(null)} style={{ padding: '0.35rem', background: selected === i + 1 ? 'var(--accent-soft)' : 'transparent', color: 'var(--ink)', cursor: 'grab' }}>{en ? "Relevance" : "Relevancia"} {g}{i < k ? (en ? " · within cutoff" : " · dentro del corte") : ""}</li>)}</ol>
  </Widget>;
}
