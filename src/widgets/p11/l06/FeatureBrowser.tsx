import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Select, Readout, r2, num } from '@/widgets/kit';
import data from './autointerpret.json';

export type FeatureData = {
  features: number[];
  examples_train: string[][];
  explanations: string[];
  histograms: { counts: number[]; edges: number[] }[];
  top_linear_unembedding_tokens: string[][];
};

/** Navega por ejemplos, frecuencias y explicaciones producidos por el laboratorio. */
export default function FeatureBrowser({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [query,setQuery] = useState('');
  const [choice,setChoice] = useState('0');
  const filtered = useMemo(() => data.features.map((id,i) => ({ id,i }))
    .filter(({id,i}) => `${id} ${data.explanations[i]} ${data.examples_train[i].join(' ')} ${data.top_linear_unembedding_tokens[i].join(' ')}`.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim())),[query,data]);
  const selected = filtered.find(entry => String(entry.i) === choice) ?? filtered[0];
  const index = selected?.i;
  const histogram = index === undefined ? null : data.histograms[index];
  const max = histogram ? Math.max(1,...histogram.counts.map(v => Math.log1p(v))) : 1;
  const total = histogram ? histogram.counts.reduce((a,b)=>a+b,0) : 0;
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Search for a word or explanation and choose a latent; compare examples and distribution.':'Busca una palabra o explicación y elige un latente; contrasta ejemplos y distribución.'} onReset={() => {setQuery('');setChoice('0');}}
    controls={<>
      <label style={{display:'block',color:'var(--ink-2)',fontSize:'0.85rem'}}>{en?'Search examples or explanation':'Buscar en ejemplos o explicación'}
        <input value={query} onChange={e=>setQuery(e.target.value)} style={{display:'block',width:'100%',minWidth:0,marginTop:'0.35rem',padding:'0.5rem',border:'1px solid var(--line-strong)',borderRadius:'var(--r-xs)',background:'var(--surface)',color:'var(--ink)'}} />
      </label>
      {selected && <Select label={en?'Latent':'Latente'} value={String(selected.i)} onChange={setChoice} options={filtered.map(({id,i})=>({value:String(i),label:`${en?'Latent':'Latente'} ${id}`}))} />}
    </>}
    readouts={<><Readout label={en?'Matches':'Coincidencias'} value={String(filtered.length)} /><Readout label={en?'Histogram tokens':'Tokens del histograma'} value={String(total)} /></>}>
    {!selected || index === undefined || !histogram ? <p>{en?'No matches.':'No hay coincidencias.'}</p> : <div style={{minWidth:0,overflowWrap:'anywhere'}}>
      <p><strong>{en?'Automatic explanation:':'Explicación automática:'}</strong> {data.explanations[index]}</p>
      <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{en?'Training examples with high activation:':'Ejemplos de entrenamiento con activación alta:'}</p>
      <ol>{data.examples_train[index].map((example,i)=><li key={i}>{example}</li>)}</ol>
      <p><strong>{en?'Approximate linear token readout:':'Lectura lineal aproximada de tokens:'}</strong> {data.top_linear_unembedding_tokens[index].map(t=>JSON.stringify(t)).join(', ')}</p>
      <svg viewBox="0 0 480 150" width="100%" role="img" aria-label={`${en?'Activation histogram for latent':'Histograma de activaciones del latente'} ${selected.id}`}>
        <line x1="35" y1="120" x2="460" y2="120" stroke="var(--viz-axis)" />
        {histogram.counts.map((count,i) => {
          const x=35+i*425/histogram.counts.length; const width=425/histogram.counts.length-2;
          const h=100*Math.log1p(count)/max;
          return <rect key={i} x={r2(x)} y={r2(120-h)} width={r2(width)} height={r2(h)} fill="var(--viz-1)"><title>{`${num(histogram.edges[i],3)} ${en?'to':'a'} ${num(histogram.edges[i+1],3)}: ${count} tokens`}</title></rect>;
        })}
        <text x="35" y="140" fill="var(--ink-2)" fontSize="12">0</text>
        <text x="460" y="140" textAnchor="end" fill="var(--ink-2)" fontSize="12">{num(histogram.edges[histogram.edges.length-1],3)}</text>
      </svg>
      <p style={{color:'var(--ink-2)',fontSize:'0.8rem'}}>{en?'Logarithmic count height, including the zero bin. Isolated tokens may contain incomplete bytes, control characters or replacement symbols. The linear projection omits final normalization and later layers: it is not a causal prediction.':'Altura logarítmica de los recuentos, incluido el bin de cero. Los tokens aislados pueden contener bytes incompletos, caracteres de control o símbolos de reemplazo. La proyección lineal omite la normalización final y las capas posteriores: no es una predicción causal.'}</p>
    </div>}
  </Widget>;
}
