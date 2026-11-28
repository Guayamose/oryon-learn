import { useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, useNarrow } from '@/widgets/kit';
import data from './figura4-digitalizada.json';

type Pair = 'small' | 'large' | 'all';
const series = data.series_percent as Record<string, number[]>;
const definitions = [
  { name: 'ViT-B/32', color: 'var(--viz-1)', group: 'small' },
  { name: 'ResNet50x1 (BiT)', color: 'var(--viz-2)', group: 'small' },
  { name: 'ViT-L/16', color: 'var(--viz-3)', group: 'large' },
  { name: 'ResNet152x2 (BiT)', color: 'var(--viz-4)', group: 'large' },
  { name: 'ViT-L/32', color: 'var(--viz-5)', group: 'other' },
  { name: 'ViT-b/32', color: 'var(--viz-7)', group: 'other' },
];

export default function CrossoverCurves({ onBack, locale='es' }: { onBack: () => void; locale?:'es'|'en' }) {
 const en=locale==='en';
  const [pair, setPair] = useState<Pair>('small');
  const [index, setIndex] = useState(0);
  const narrow = useNarrow();
  const width = narrow ? 360 : 640, height = 270;
  const left = 48, right = width - 24, top = 18, bottom = 218;
  const sizes = data.sizes_millions;
  const x = (n: number) => left + (Math.log(n) - Math.log(9)) / (Math.log(300) - Math.log(9)) * (right - left);
  const y = (value: number) => bottom - (value - 30) / 45 * (bottom - top);
  const visible = definitions.filter(item => pair === 'all' || item.group === pair);
  return <Widget layout="bottom" ariaLabel={en?"ViT and ResNet crossover on JFT subsets":"Cruce de ViT y ResNet en subconjuntos de JFT"}
    hint={en?"Choose a pair or all architectures and explore the four pretraining sizes.":"Elige una pareja o todas las arquitecturas y recorre los cuatro tamaños de preentrenamiento."}
    onReset={() => { setPair('small'); setIndex(0); }}
    controls={<><Segmented<Pair> label={en?"Architectures":"Arquitecturas"} value={pair} onChange={setPair}
      options={[{ value: 'small', label: 'B/32 y R50' }, { value: 'large', label: 'L/16 y R152' }, { value: 'all', label: (en?"All":"Todas") }]} />
      <Slider label={en?"Pretraining size":"Tamaño del preentrenamiento"} min={0} max={3} step={1} value={index} onChange={setIndex} format={value => `${sizes[value]} ${en ? "million" : "millones"}`} />
      <button type="button" onClick={onBack} style={{ color: 'var(--ink)', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', padding: '0.5rem 0.75rem', cursor: 'pointer' }}>{en?"Back to published tables":"Volver a las tablas publicadas"}</button></>}
    readouts={<><Readout label={en?"JFT images":"Imágenes de JFT"} value={`${sizes[index]} ${en ? "million" : "millones"}`} />
      {visible.map(item => <Readout key={item.name} label={item.name} value={`≈ ${num(series[item.name][index], 1)} %`} />)}</>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Top-1 accuracy of linear evaluation with five examples per class on ImageNet. The horizontal axis is logarithmic; intermediate points are not measurements.</> : <>Exactitud top-1 de evaluación lineal de cinco ejemplos por clase en ImageNet. El eje horizontal es logarítmico; los puntos intermedios no son mediciones.</>}</p>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={en?"Transfer accuracy versus number of pretraining images":"Exactitud de transferencia frente al número de imágenes de preentrenamiento"} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {[30, 40, 50, 60, 70].map(tick => <g key={tick}><line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--line)" />
        <text x={left - 7} y={y(tick) + 4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow ? 13 : 11}>{tick}</text></g>)}
      <line x1={x(sizes[index])} x2={x(sizes[index])} y1={top} y2={bottom} stroke="var(--ink-3)" strokeDasharray="3 4" />
      {sizes.map(size => <text key={size} x={x(size)} y={bottom + 17} textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 13 : 11}>{size}</text>)}
      {visible.map(item => <g key={item.name}><polyline points={sizes.map((size, i) => `${x(size)},${y(series[item.name][i])}`).join(' ')} fill="none" stroke={item.color} strokeWidth="2" />
        {sizes.map((size, i) => <circle key={size} cx={x(size)} cy={y(series[item.name][i])} r={i === index ? 5 : 3} fill={item.color} stroke={i === index ? 'var(--ink)' : 'none'} strokeWidth="1" />)}</g>)}
      <text x={(left + right) / 2} y="258" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 13 : 11}>{en?"Millions of JFT images":"Millones de imágenes JFT"}</text>
      <text x="12" y="120" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 13 : 11} transform="rotate(-90 12 120)">Top-1 (%)</text>
    </svg>
    <Legend items={visible.map(item => ({ label: item.name, color: item.color }))} />
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>Approximate values digitized from the polylines of figure 4 in the <a href="https://arxiv.org/pdf/2010.11929" target="_blank" rel="noreferrer">ViT paper</a>, page 7, rounded to one decimal. ViT-b/32 halves the hidden dimensions of ViT-B/32. Models are pretrained on JFT subsets with shared hyperparameters; selection uses validation and 5-shot linear transfer is measured. These are not the full fine-tuning results of table 5. DeiT uses a different protocol and is not overlaid on these curves.</> : <>Valores aproximados digitalizados de las polilíneas de la figura 4 del <a href="https://arxiv.org/pdf/2010.11929" target="_blank" rel="noreferrer">artículo ViT</a>, página 7, redondeados a una décima. ViT-b/32 reduce a la mitad las dimensiones ocultas de ViT-B/32. Los modelos se preentrenan sobre subconjuntos JFT con hiperparámetros comunes; se selecciona por validación y se mide transferencia lineal 5-shot. No son los resultados de ajuste completo de la tabla 5. DeiT usa otro protocolo, por lo que no se superpone a estas curvas.</>}</p>
  </Widget>;
}
