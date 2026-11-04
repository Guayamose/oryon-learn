import { useId, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';
import corpus from './zipf-data.json';

type Source = 'quijote' | 'python' | 'logs' | 'mono';
const descriptions: Record<Source, string> = {
  quijote: 'Primera parte, capítulo I de El Quijote, edición Gutenberg 2000.',
  python: 'Archivo Lib/collections/__init__.py de CPython 3.13.0.',
  logs: '2.000 líneas generadas por una gramática de eventos, con semilla 1702.',
  mono: '100.000 caracteres generados con semilla 1701: espacio con probabilidad 0,18 y, en otro caso, una letra uniforme.'
};

export default function ZipfExplorer() {
  const [source, setSource] = useState<Source>('quijote');
  const [alpha, setAlpha] = useState(1);
  const narrow = useNarrow();
  const id = useId().replace(/:/g, '');
  const stats = corpus.stats[source];
  const points = stats.rank_frequency;
  const xMax = Math.log10(Math.max(2, points.length));
  const yMax = Math.log10(Math.max(2, points[0][1]));
  const x = (rank: number) => 52 + 420 * Math.log10(rank) / xMax;
  const y = (frequency: number) => 256 - 220 * Math.log10(frequency) / yMax;
  const path = points.map(([rank, frequency], index) => `${index ? 'L' : 'M'}${r2(x(rank))},${r2(y(frequency))}`).join(' ');
  const intercept = points[0][1];
  const lastRank = Math.min(points.length, Math.pow(intercept, 1 / alpha));
  const lineEnd = intercept * Math.pow(lastRank, -alpha);
  const reset = () => { setSource('quijote'); setAlpha(1); };
  return <Widget layout="bottom" onReset={reset} hint="Cambia el corpus y gira la recta con el exponente; la recta pasa por el primer rango."
    controls={<>
      <Segmented<Source> label="Corpus" value={source} onChange={setSource} options={[
        {value:'quijote',label:'Quijote'}, {value:'python',label:'Python'},
        {value:'logs',label:'Logs'}, {value:'mono',label:'Mono'}]}/>
      <Slider label="Exponente de la recta" min={0.1} max={2} step={0.05} value={alpha} onChange={setAlpha}/>
    </>}
    readouts={<>
      <Readout label="Palabras" value={String(stats.tokens)}/>
      <Readout label="Tipos" value={String(stats.types)}/>
      <Readout label="Tipos de frecuencia 1" value={String(stats.hapax)}/>
      <Readout label="Pendiente de la recta" value={num(-alpha,2)} emphasis/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{descriptions[source]} Se cuentan los tokens que empiezan por letra tras normalizar a NFC y minúsculas; signos y cifras no cuentan como palabras.</p>
    <svg viewBox="0 0 500 305" role="img" aria-label="Curva de rango y frecuencia en escala logarítmica, con recta de pendiente ajustable" style={{width:'100%',height:'auto',display:'block',maxWidth:650}}>
      <defs><clipPath id={id}><rect x="52" y="36" width="420" height="220"/></clipPath></defs>
      <line x1="52" x2="472" y1="256" y2="256" stroke="var(--ink-2)"/>
      <line x1="52" x2="52" y1="36" y2="256" stroke="var(--ink-2)"/>
      <g clipPath={`url(#${id})`}>
        <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
        <line x1={x(1)} y1={y(intercept)} x2={x(lastRank)} y2={y(lineEnd)} stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/>
      </g>
      <text x="52" y="275" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 16 : 11}>1</text>
      <text x="472" y="275" textAnchor="end" fill="var(--ink-2)" fontSize={narrow ? 16 : 11}>{points.length}</text>
      <text x="44" y="260" textAnchor="end" fill="var(--ink-2)" fontSize={narrow ? 16 : 11}>1</text>
      <text x="44" y="40" textAnchor="end" fill="var(--ink-2)" fontSize={narrow ? 16 : 11}>{intercept}</text>
      <text x="262" y="298" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 16 : 12}>Rango (escala logarítmica)</text>
      <text x="52" y="20" fill="var(--ink-2)" fontSize={narrow ? 16 : 12}>Frecuencia (escala logarítmica)</text>
    </svg>
    <Legend items={[{label:'Frecuencias observadas',color:'var(--viz-1)'},{label:'Recta ajustable',color:'var(--viz-2)',kind:'dash'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>La recta es una guía visual, no una estimación estadística. Los empates y los muchos tipos que aparecen una vez forman escalones. La curva del mono proviene del generador explícito de la celda local: su forma por sí sola no demuestra lenguaje ni semántica.</p>
  </Widget>;
}
