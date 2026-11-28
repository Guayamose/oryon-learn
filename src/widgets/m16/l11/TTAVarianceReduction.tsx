import { useMemo, useState } from 'react';
import { Readout, Segmented, Select, Slider, Widget, pct, r2 } from '@/widgets/kit';
import data from '@/widgets/m16/l11/tta-cifar-short.json';

type Method = 'logits' | 'probabilidades';
const labels = ['avión', 'automóvil', 'pájaro', 'gato', 'ciervo', 'perro', 'rana', 'caballo', 'barco', 'camión'];
const viewNames: Record<string, string> = {
  original: 'Original', espejo: 'Espejo', abajo_derecha: 'Abajo derecha',
  espejo_abajo_derecha: 'Abajo derecha, luego espejo', arriba_izquierda: 'Arriba izquierda',
  espejo_arriba_izquierda: 'Arriba izquierda, luego espejo',
};
const softmax = (values: number[]) => {
  const maximum = Math.max(...values);
  const exp = values.map(value => Math.exp(value - maximum));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map(value => value / sum);
};
const argmax = (values: number[]) => values.reduce((best, value, i) => value > values[best] ? i : best, 0);
const meanVectors = (vectors: number[][]) => vectors[0].map((_, c) => vectors.reduce((sum, row) => sum + row[c], 0) / vectors.length);
const aggregate = (logits: number[][], count: number, method: Method) => {
  const prefix = logits.slice(0, count);
  return method === 'logits' ? softmax(meanVectors(prefix)) : meanVectors(prefix.map(softmax));
};

/** Vistas y logits exportados por el laboratorio corto, no simulados. */
export default function TTAVarianceReduction({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const localizedLabels = locale === 'en' ? ['airplane', 'automobile', 'bird', 'cat', 'deer', 'dog', 'frog', 'horse', 'ship', 'truck'] : labels;
  const localizedViewNames: Record<string, string> = locale === 'en' ? { original: 'Original', espejo: 'Mirror', abajo_derecha: 'Bottom right', espejo_abajo_derecha: 'Bottom right, then mirror', arriba_izquierda: 'Top left', espejo_arriba_izquierda: 'Top left, then mirror' } : viewNames;
  const globalsEn: Record<string, string> = {};
  const [imageIndex, setImageIndex] = useState('0');
  const [count, setCount] = useState(1);
  const [method, setMethod] = useState<Method>('logits');
  const item = data.items[Number(imageIndex)];
  const probabilities = useMemo(() => item.logits.map(softmax), [item]);
  const fromLogits = aggregate(item.logits, count, 'logits');
  const fromProbabilities = aggregate(item.logits, count, 'probabilidades');
  const result = method === 'logits' ? fromLogits : fromProbabilities;
  const accuracy = (m: Method, n: number) => data.items.reduce((correct, sample) => correct + Number(argmax(aggregate(sample.logits, n, m)) === sample.label), 0);
  const scoreByCount = data.view_order.map((_, i) => ({ logits: accuracy('logits', i + 1), probabilities: accuracy('probabilidades', i + 1) }));
  const hitsLogits = scoreByCount[count - 1].logits, hitsProbabilities = scoreByCount[count - 1].probabilities;
  const reset = () => { setImageIndex('0'); setCount(1); setMethod('logits'); };

  return <Widget locale={locale} layout="bottom" onReset={reset} hint={tr("Cambia la imagen, añade vistas y compara ambas reglas de agregación.", "Change the image, add views and compare both aggregation rules.")}
    controls={<><Select label={tr("Imagen de test", "Test image")} value={imageIndex} onChange={setImageIndex} options={data.items.map((sample, i) => ({ value: String(i), label: (locale === 'en' ? `${i + 1}. ${localizedLabels[sample.label]} (index ${sample.source_index})` : `${i + 1}. ${localizedLabels[sample.label]} (índice ${sample.source_index})`) }))}/>
      <Slider label={tr("Número de vistas", "Number of views")} min={1} max={data.view_order.length} step={1} value={count} onChange={setCount}/>
      <Segmented<Method> label={tr("Cómo promediar", "Averaging method")} value={method} onChange={setMethod} options={[{ value: 'logits', label: 'Logits' }, { value: 'probabilidades', label: tr("Probabilidades", "Probabilities") }]}/></>}
    readouts={<><Readout label={tr("Predicción agregada", "Aggregated prediction")} value={localizedLabels[argmax(result)]} emphasis/>
      <Readout label={tr("Probabilidad de la etiqueta real", "True-label probability")} value={pct(result[item.label], 1)}/>
      <Readout label={tr("Aciertos en estas imágenes", "Correct predictions on these images")} value={`${method === 'logits' ? hitsLogits : hitsProbabilities} / ${data.items.length}`}/></>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Predicciones reales de una red entrenada en una ejecución corta. Añadir vistas puede cambiar la predicción, pero no garantiza que mejore ni que los aciertos crezcan de forma monótona.", "Real predictions from a network trained in a short run. Adding views can change the prediction, but does not guarantee improvement or a monotonic increase in correct predictions.")}</p>
    <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <div style={{ width: 108, flex: '0 0 108px' }}><img src={`data:image/png;base64,${item.png_base64}`} alt={(locale === 'en' ? `Original image: ${localizedLabels[item.label]}` : `Imagen original: ${localizedLabels[item.label]}`)} style={{ display: 'block', width: '100%', aspectRatio: '1', imageRendering: 'pixelated', border: '1px solid var(--line)' }}/><div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: 4 }}>{tr("Etiqueta real: ", "True label: ")}{localizedLabels[item.label]}</div></div>
      <div style={{ flex: '1 1 280px', minWidth: 0 }}>
        <strong style={{ fontSize: 'var(--text-sm)' }}>{tr("Cada vista: probabilidad de la etiqueta real", "Each view: true-label probability")}</strong>
        {data.view_order.map((view, i) => <div key={view} style={{ display: 'grid', gridTemplateColumns: 'minmax(100px, 1fr) minmax(55px, 2fr) auto', gap: 6, alignItems: 'center', marginTop: 6 }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{i + 1}. {localizedViewNames[view] ?? view}</span>
          <div style={{ height: 9, background: 'var(--surface-2)', border: '1px solid var(--line)' }}><div style={{ height: '100%', width: `${r2(100 * probabilities[i][item.label])}%`, background: 'var(--viz-1)', opacity: i < count ? 1 : 0.5 }}/></div>
          <span style={{ fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>{pct(probabilities[i][item.label], 1)}</span>
          <span style={{ gridColumn: '1 / -1', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Predice: ", "Predicts: ")}{localizedLabels[argmax(probabilities[i])]}{i >= count ? tr(" (no incluida)", " (not included)") : ''}</span>
        </div>)}
      </div>
    </div>
    <div style={{ marginTop: 18 }}><strong style={{ fontSize: 'var(--text-sm)' }}>{tr("Aciertos en esta muestra al añadir vistas", "Correct predictions in this sample as views are added")}</strong>
      <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', margin: '4px 0' }}>{tr("Azul: media de logits. Naranja: media de probabilidades. El máximo es ", "Blue: mean logits. Orange: mean probabilities. The maximum is ")}{data.items.length}.</p>
      {scoreByCount.map((score, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '48px minmax(80px, 1fr) 68px', gap: 8, alignItems: 'center', marginTop: 5, fontWeight: i + 1 === count ? 700 : 400 }}>
        <span style={{ fontSize: 'var(--text-xs)' }}>{i + 1} {i ? tr("vistas", "views") : tr("vista", "view")}</span>
        <span style={{ display: 'grid', gap: 2 }}><span style={{ display: 'block', height: 5, background: 'var(--surface-2)' }}><span style={{ display: 'block', height: '100%', width: `${100 * score.logits / data.items.length}%`, background: 'var(--viz-1)' }}/></span><span style={{ display: 'block', height: 5, background: 'var(--surface-2)' }}><span style={{ display: 'block', height: '100%', width: `${100 * score.probabilities / data.items.length}%`, background: 'var(--viz-2)' }}/></span></span>
        <span style={{ fontSize: 'var(--text-xs)', textAlign: 'right', whiteSpace: 'nowrap' }}>{score.logits} / {score.probabilities}</span>
      </div>)}
    </div>
    <div style={{ marginTop: 18 }}><strong style={{ fontSize: 'var(--text-sm)' }}>{tr("Distribución agregada: ", "Aggregated distribution: ")}{method === 'logits' ? tr("softmax de la media de logits", "softmax of mean logits") : tr("media de probabilidades", "mean probabilities")}</strong>
      {localizedLabels.map((label, c) => <div key={label} style={{ display: 'grid', gridTemplateColumns: '74px minmax(60px, 1fr) 56px', gap: 8, alignItems: 'center', marginTop: 5 }}>
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{label}{c === item.label ? ' *' : ''}</span>
        <div style={{ height: 11, background: 'var(--surface-2)', border: '1px solid var(--line)' }}><div style={{ width: `${r2(100 * result[c])}%`, height: '100%', background: c === item.label ? 'var(--viz-2)' : 'var(--viz-1)' }}/></div>
        <span style={{ fontSize: 'var(--text-xs)', textAlign: 'right', whiteSpace: 'nowrap' }}>{pct(result[c], 1)}</span>
      </div>)}
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("* Etiqueta real. Con ", "* True label. With ")}{count} {count === 1 ? tr("vista", "view") : tr("vistas", "views")}{tr(", la probabilidad de esa etiqueta es ", ", the probability of that label is ")}{pct(fromLogits[item.label], 1)} {tr(" al promediar logits y ", " when averaging logits and ")}{pct(fromProbabilities[item.label], 1)} {tr(" al promediar probabilidades. En las ", " when averaging probabilities. Among the ")}{data.items.length} {tr(" imágenes: ", " images: ")}{hitsLogits} {tr(" y ", " and ")}{hitsProbabilities} {tr(" aciertos respectivamente. Son resultados exploratorios de esta muestra, no una estimación fiable del rendimiento general.", " correct predictions respectively. These are exploratory results for this sample, not a reliable estimate of overall performance.")}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Las vistas son prefijos en el orden indicado, con igual peso. Esto es distinto de la regla ponderada usada por el laboratorio para sus seis vistas. Las direcciones nombran el desplazamiento del contenido de un píxel con borde reflejado; en las vistas con espejo, el volteo se aplica después de desplazar. Origen: CIFAR-10 test, revisión ", "Views are prefixes in the indicated order, equally weighted. This differs from the weighted rule used by the lab for its six views. Directions name the one-pixel content shift with reflected padding; for mirrored views, the flip is applied after shifting. Source: CIFAR-10 test, revision ")}{data.revision}{tr(", semilla ", ", seed ")}{data.seed}, {data.steps} {tr(" pasos; se muestran ", " steps; shown are ")}{data.items.length} {tr(" imágenes elegidas por posiciones equiespaciadas entre las ", " images selected at evenly spaced positions among the ")}{data.exported_count} {tr(" exportadas, sin elegirlas por resultado.", " exported, without selection by outcome.")}</p>
  </Widget>;
}
