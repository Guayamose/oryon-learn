import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';
import data from './graph_data.json';

const colors = ['#3975c6', '#bd6532', '#21866d', '#a3529b', '#936c2a'];
const point = (p: typeof data.papers[number]) => [210 + 170*p.x, 190 + 150*p.y];
export default function CitationGraph({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [selected, setSelected] = useState(data.seed);
  const [seen, setSeen] = useState<string[]>([data.seed]);
  const [history, setHistory] = useState<number[]>([]);
  const [threshold, setThreshold] = useState(0.1);
  const paper = data.papers.find(p => p.id === selected)!;
  const byId = useMemo(() => new Map(data.papers.map(p => [p.id,p])), []);
  const expand = (direction: 'refs'|'cites') => {
    const candidates = data.edges.filter(([a,b]) => direction === 'refs' ? a === selected : b === selected)
      .map(([a,b]) => direction === 'refs' ? b : a).filter(id => !seen.includes(id));
    const fresh = [...new Set(candidates)];
    setSeen([...seen,...fresh]); setHistory([...history,fresh.filter(id => byId.get(id)!.similarity >= threshold).length]);
  };
  return <Widget locale={locale} layout="bottom" hint={tr("Selecciona un nodo y expande sus referencias o citantes dentro de la instantánea; el umbral solo propone candidatos.")} onReset={() => {setSelected(data.seed);setSeen([data.seed]);setHistory([]);setThreshold(0.1);}}
    controls={<><Slider label={tr("Umbral de similitud TF-IDF")} value={threshold} min={0} max={0.5} step={0.01} onChange={setThreshold} format={v => v.toFixed(2)} /><button type="button" onClick={() => expand('refs')}>{""}{tr("Expandir referencias")}{""}</button><button type="button" onClick={() => expand('cites')}>{""}{tr("Expandir citantes")}{""}</button><label>{""}{tr("Seleccionar registro")}{" "}<select value={selected} onChange={e => setSelected(e.target.value)}>{seen.map(id => <option key={id} value={id}>{byId.get(id)!.title}</option>)}</select></label></>}
    readouts={<><Readout label={tr("Registros visibles")} value={`${seen.length} / ${data.papers.length}`} /><Readout label={tr("Expansiones")} value={String(history.length)} /></>}>
    <svg style={{display:"block",width:"100%",maxWidth:560,margin:"auto"}} viewBox="0 0 420 380" role="img" aria-label={tr("Grafo parcial de citas. Los colores indican comunidades topológicas.")}>
      {data.edges.filter(([a,b]) => seen.includes(a) && seen.includes(b)).map(([a,b]) => {const [x1,y1]=point(byId.get(a)!);const [x2,y2]=point(byId.get(b)!);return <line key={a+b} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink-3)" strokeOpacity="0.4" />;})}
      {data.papers.filter(p => seen.includes(p.id)).map(p => {const [x,y]=point(p);return <circle key={p.id} cx={x} cy={y} r={selected===p.id?8:5} fill={colors[p.community%colors.length]} stroke={selected===p.id?'var(--ink)':'var(--surface)'} strokeWidth="2" onClick={() => setSelected(p.id)}><title>{p.title}</title></circle>;})}
    </svg>
    <p><strong>{paper.title}</strong> ({paper.year ?? tr("fecha no disponible")}{""}{tr(") · similitud")}{" "}{paper.similarity.toFixed(3)} {" "}{tr("· comunidad")}{" "}{paper.community+1}. <a href={paper.doi || `https://openalex.org/${paper.id}`} target="_blank" rel="noreferrer">{""}{tr("Abrir registro")}{""}</a>{paper.duplicate_title && tr(" · título duplicado: comprueba identidad")}{!paper.abstract_available && tr(" · sin resumen, se usó el título")}</p>
    <p>{""}{tr("Candidatos nuevos por expansión al umbral elegido entonces:")}{" "}{history.length ? history.join(', ') : tr("ninguna expansión todavía")}{""}{tr(". Cambiar el umbral no recalcula expansiones anteriores.")}{""}</p>
    {history.length > 0 && <div role="img" aria-label={`${en ? "Candidates per expansion: " : "Candidatos por expansión: "}${history.join(', ')}`} style={{display:'flex',alignItems:'end',gap:'.3rem',height:90,borderBottom:'1px solid var(--line)',overflowX:'auto'}}>{history.map((value,i)=><div key={i} title={`${en ? "Expansion " : "Expansión "}${i+1}: ${value}`} style={{minWidth:28,height:Math.max(4,70*value/Math.max(...history,1)),background:'var(--accent)',textAlign:'center',color:'var(--surface)'}}>{value}</div>)}</div>}
    <p>{""}{tr("El color distingue comunidades topológicas; la posición solo organiza la red. Usa los botones para escoger sentido: referencias salientes o citantes entrantes.")}{""}</p>
    <p>{""}{tr("La similitud no es relevancia verificada y el color no etiqueta una disciplina. La ausencia de una arista en este grafo inducido no demuestra que no exista una cita.")}{""}</p>
  </Widget>;
}
