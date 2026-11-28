import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Select, Slider, Widget, num, useNarrow } from '@/widgets/kit';
import report from './embedding-data.json';

type Probe = {id:number; token:string; reference_cosine:number; max_probability:number};
type Model = {name:string; revision:string; tied:boolean; vocab_size:number; reference_ids:number[]; reference_kind:string; points:number[][]; tokens_bytelevel:string[]; probes:Probe[]};
const models = report.models as Model[];

export default function EmbeddingNormScatter({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const narrow = useNarrow();
  const [selected, setSelected] = useState('0');
  const [view, setView] = useState('norm');
  const [percentile, setPercentile] = useState(10);
  const model = models[Number(selected)];
  const sorted = useMemo(() => model.points.map(p => p[0]).sort((a,b) => a-b), [model]);
  const threshold = sorted[Math.min(sorted.length-1, Math.floor((sorted.length-1)*percentile/100))];
  const count = model.points.filter(p => p[0] <= threshold).length;
  const xMax = Math.max(...model.points.map(p => p[0]));
  const yMax = view === 'norm' ? Math.max(...model.points.map(p => p[1])) : 1;
  const yMin = view === 'norm' ? 0 : -1;
  const stride = Math.ceil(model.points.length/2500);
  const sample = model.points.map((p,i) => ({p,i})).filter(({i}) => i % stride === 0);
  const paperExamples = model.name === 'gpt2' ? [40241, 30898] : [];
  const x = (n:number) => 54 + 500*n/xMax;
  const y = (n:number) => 237 - 210*(n-yMin)/(yMax-yMin);
  return <Widget locale={locale} layout="bottom" hint={tr("Compara las filas reales de los dos modelos y cambia la medida vertical.")} onReset={() => {setSelected('0'); setView('norm'); setPercentile(10);}} controls={<>
    <Select label={tr("Modelo")} value={selected} onChange={setSelected} options={models.map((m,i) => ({value:String(i), label:m.name}))}/>
    <Select label={tr("Eje vertical")} value={view} onChange={setView} options={[{value:'norm', label:tr("Norma de salida")}, {value:'cosine', label:tr("Coseno con referencia")}]}/>
    <Slider label={tr("Percentil de norma de entrada")} min={1} max={50} step={1} value={percentile} onChange={setPercentile} format={v => `${v} %`}/>
  </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Filas del vocabulario")}{""}</span><br/><strong>{num(model.vocab_size,0)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Filas bajo el umbral")}{""}</span><br/><strong>{num(count,0)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Entrada y salida")}{""}</span><br/><strong>{model.tied ? tr("Pesos compartidos") : tr("Pesos independientes")}</strong></div></>}>
    <svg viewBox="0 0 590 285" role="img" aria-label={tr("Dispersión de normas de entrada frente a norma de salida o coseno con la media de los bytes de referencia")} style={{width:'100%',height:'auto',display:'block'}}>
      <line x1="54" y1="237" x2="554" y2="237" stroke="var(--line)"/><line x1="54" y1="27" x2="54" y2="237" stroke="var(--line)"/>
      <line x1={x(threshold)} y1="27" x2={x(threshold)} y2="237" stroke="var(--viz-2)" strokeDasharray="5 4"/>
      {sample.map(({p,i}) => <circle key={i} cx={x(p[0])} cy={y(p[view === 'norm' ? 1 : 2])} r="2" fill={p[0] <= threshold ? 'var(--viz-2)' : 'var(--viz-1)'} opacity="0.45"><title>{`ID ${i}: ${JSON.stringify(model.tokens_bytelevel[i])}${en ? "; norm " : "; norma "}${num(p[0],4)}${en ? ", cosine " : ", coseno "}${num(p[2],4)}`}</title></circle>)}
      {paperExamples.map(i => <circle key={`paper-${i}`} cx={x(model.points[i][0])} cy={y(model.points[i][view === 'norm' ? 1 : 2])} r="5" fill="var(--viz-3)" stroke="var(--surface)" strokeWidth="1"><title>{`ID ${i}: ${JSON.stringify(model.tokens_bytelevel[i])}; tabla 1, ${i === 40241 ? 'GPT-2 Medium y XL' : 'GPT-2 XL'}`}</title></circle>)}
      <text x="304" y="274" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 19 : 13}>{""}{tr("Norma L2 del embedding de entrada")}{""}</text>
      <text x="54" y="18" fill="var(--ink-2)" fontSize={narrow ? 19 : 12}>{view === 'norm' ? tr("Norma L2 de salida") : tr("Coseno con media de referencia")}</text>
      <text x="45" y="240" textAnchor="end" fill="var(--ink-2)" fontSize={narrow ? 17 : 11}>{num(yMin,1)}</text>
      <text x="45" y="31" textAnchor="end" fill="var(--ink-2)" fontSize={narrow ? 17 : 11}>{num(yMax,1)}</text>
      <text x="54" y="259" fill="var(--ink-2)" fontSize={narrow ? 17 : 11}>0</text>
      <text x="554" y="259" textAnchor="end" fill="var(--ink-2)" fontSize={narrow ? 17 : 11}>{num(xMax,2)}</text>
    </svg>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("La línea marca el percentil elegido; el recuento usa todas las filas, con valores guardados a cinco decimales, y el gráfico dibuja una muestra regular de")}{" "}{num(sample.length,0)} {" "}{tr("puntos para mantener la interacción ligera. Al pasar el ratón se muestra el ID y la pieza interna ByteLevel: no se interpreta cada fragmento de bytes como UTF-8 completo. En los dos checkpoints, entrada y salida son el mismo parámetro: las normas coinciden por construcción.")}{""}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{model.reference_kind === 'bytes_invalidos' ? tr("El segundo eje compara cada fila de salida con la media de las once filas correspondientes a los bytes de F5 a FF, que no pueden aparecer en UTF-8 válido.") : tr("SmolLM2 carece de esos once bytes en su vocabulario. Su segundo eje usa en cambio la media global como referencia exploratoria; no aplica el detector del artículo.")} {" "}{tr("Las referencias son diferentes y sus cosenos no se comparan directamente. Un coseno alto o una norma pequeña son señales para investigar, no una prueba de que un token esté infraentrenado: podrían existir otras fuentes de entrenamiento.")}{""}</p>
    {narrow ? <div style={{display:'grid',gap:'.5rem'}}>{model.probes.map(p=><div key={p.id} style={{border:'1px solid var(--line)',borderRadius:'.4rem',padding:'.5rem',fontSize:'var(--text-sm)'}}><div><strong>#{p.id}</strong> <code style={{overflowWrap:'anywhere'}}>{JSON.stringify(p.token)}</code></div><div style={{color:'var(--ink-2)',marginTop:'.25rem'}}>{""}{tr("Coseno")}{" "}{num(p.reference_cosine,4)} {" "}{tr("· probabilidad máxima")}{" "}{p.max_probability.toExponential(2)}</div></div>)}</div> : <div style={{overflowX:'auto'}}><table><thead><tr><th>ID</th><th>{""}{tr("Token")}{""}</th><th>{""}{tr("Coseno")}{""}</th><th>{""}{tr("Mayor probabilidad")}{""}</th></tr></thead><tbody>{model.probes.map(p=><tr key={p.id}><td>{p.id}</td><td><code>{JSON.stringify(p.token)}</code></td><td>{num(p.reference_cosine,4)}</td><td>{p.max_probability.toExponential(2)}</td></tr>)}</tbody></table></div>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La tabla muestra cinco filas válidas más próximas a la media escogida; la última columna es la probabilidad máxima del ID como siguiente token tras tres instrucciones inocuas que piden repetir ese token. No verifica anomalías: el formato puede hacer que la respuesta esperada empiece por otro token. Cálculo y revisiones de los modelos en el laboratorio; método de diagnóstico para la referencia de bytes:")}{" "}<a href="https://arxiv.org/abs/2405.05417">Land y Bartolo</a>.</p>
    {paperExamples.length > 0 && <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Los puntos destacados corresponden a")}{" "}<code>InstoreAndOnline</code> y <code>embedreportprint</code>{""}{tr(". La tabla 1 de Land y Bartolo muestra el primero para GPT-2 Medium y XL y el segundo para XL. Aquí mostramos sus filas del GPT-2 base y no afirmamos que su anomalía se haya verificado en este checkpoint.")}{""}</p>}
  </Widget>;
}
