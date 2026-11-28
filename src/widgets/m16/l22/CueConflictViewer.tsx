import { useMemo, useState } from 'react'
import { Widget, num, r2 } from '@/widgets/kit'
import cueReport from './cue-short-real.json'

type Item = { id: string; shape: string; texture: string }
type Scores = { decision: string; category_mean_probabilities: number[] }
type Prediction = Scores & { corrupted?: Scores }
type ModelOutput = {
  weights: string
  transform: string
  predictions: Record<string, Prediction>
  stability?: { same_category: number; total: number; consistency: number }
}
export type CueConflictData = {
  dataset: string
  revision: string
  short: boolean
  selected: Item[]
  class_order: string[]
  models: Record<string, ModelOutput>
  previews?: Record<string, string>
  corrupted_previews?: Record<string, string>
  corruption?: { kind: string; standard_deviation: number; seed: number }
  protocol: string
  limitation: string
}

const labels: Record<string, string> = {
  resnet50: 'ResNet-50',
  vit_b_16: 'ViT-B/16',
  convnext_tiny: 'ConvNeXt-T',
  resnet50_sin: 'ResNet-50 entrenada con estilo',
}
const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)']
const order = ['resnet50', 'vit_b_16', 'convnext_tiny', 'resnet50_sin']

function tally(data: CueConflictData, key: string, corrupted: boolean) {
  const predictions = data.models[key]?.predictions ?? {}
  let shape = 0
  let texture = 0
  let other = 0
  for (const item of data.selected) {
    const original = predictions[item.id]
    const pred = corrupted ? original?.corrupted : original
    if (!pred) continue
    if (pred.decision === item.shape) shape += 1
    else if (pred.decision === item.texture) texture += 1
    else other += 1
  }
  const considered = shape + texture
  const evaluated = considered + other
  return { shape, texture, other, considered, evaluated }
}

export default function CueConflictViewer({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const enLabels: Record<string,string> = {resnet50:'ResNet-50',vit_b_16:'ViT-B/16',convnext_tiny:'ConvNeXt-T',resnet50_sin:'Style-trained ResNet-50'};
  const modelLabels = en ? enLabels : labels;
  const data = cueReport as CueConflictData
  const available = order.filter(key => data.models[key])
  const previewItems = useMemo(
    () => data.selected.filter(item => Boolean(data.previews?.[item.id])),
    [data],
  )
  const [modelChoice, setModelChoice] = useState('resnet50')
  const [imageChoice, setImageChoice] = useState('')
  const [corrupted, setCorrupted] = useState(false)
  const modelKey = available.includes(modelChoice) ? modelChoice : available[0]
  const selected = previewItems.find(item => item.id === imageChoice) ?? previewItems[0]
  const original = modelKey && selected ? data.models[modelKey]?.predictions[selected.id] : undefined
  const prediction = corrupted ? original?.corrupted : original
  const shownPreview = selected && (corrupted ? data.corrupted_previews?.[selected.id] : data.previews?.[selected.id])
  const decisionType = !prediction || !selected ? null : prediction.decision === selected.shape
    ? (en?"shape":"forma") : prediction.decision === selected.texture ? (en?"texture":"textura") : (en?"other category":"otra categoría")
  const categoryScore = (category: string) => {
    const index = data.class_order.indexOf(category)
    const value = index >= 0 ? prediction?.category_mean_probabilities[index] : undefined
    return value === undefined || !Number.isFinite(value) ? (en?"no data":"sin dato") : num(value, 4)
  }
  const reset = () => { setModelChoice('resnet50'); setImageChoice(''); setCorrupted(false) }
  const controls = <>
    <label>{en ? "Model" : "Modelo"}{' '}
      <select value={modelKey ?? ''} onChange={event => setModelChoice(event.target.value)}>
        {available.map(key => <option key={key} value={key}>{modelLabels[key]}</option>)}
      </select>
    </label>
    <label>{en ? "Image" : "Imagen"}{' '}
      <select value={selected?.id ?? ''} onChange={event => setImageChoice(event.target.value)}>
        {previewItems.map((item, index) =>
          <option key={item.id} value={item.id}>{index + 1}: {item.shape} / {item.texture}</option>,
        )}
      </select>
    </label>
    <label>{en ? "View" : "Vista"}{' '}
      <select value={corrupted ? 'noise' : 'original'} onChange={event => setCorrupted(event.target.value === 'noise')}>
        <option value="original">Original</option>
        {data.corrupted_previews && <option value="noise">{en?"With noise":"Con ruido"}</option>}
      </select>
    </label>
  </>
  const readouts = selected && prediction
    ? <span>{en ? "Shape: " : "Forma: "}{selected.shape}{en ? " · texture: " : " · textura: "}{selected.texture}{en ? " · decision: " : " · decisión: "}{prediction.decision} ({decisionType})</span>
    : <span>{en?"This export does not contain a prediction and image for the selection.":"Esta exportación no contiene una predicción y una imagen para la selección."}</span>

  return <Widget layout="bottom" ariaLabel={en?"Comparison of shape and texture decisions":"Comparación de decisiones por forma y textura"}
    onReset={reset} hint={en?"Compare an image and then counts across all evaluated images.":"Compara una imagen y después los recuentos sobre todas las imágenes evaluadas."}
    controls={controls} readouts={readouts}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 225px), 1fr))', gap: 16 }}>
      <div>
        {selected && shownPreview
          ? <img src={shownPreview} alt={en ? `Stimulus with ${selected.shape} shape and ${selected.texture} texture${corrupted ? ", with noise" : ""}` : `Estímulo con forma ${selected.shape} y textura ${selected.texture}${corrupted ? ", con ruido" : ""}`}
              style={{ width: '100%', maxWidth: 240, height: 'auto', borderRadius: 6 }} />
          : <p>{en?"No image was exported for this selection.":"No hay imagen exportada para esta selección."}</p>}
        {selected && <p style={{ fontSize: 'var(--text-xs)', overflowWrap: 'anywhere' }}>ID: {selected.id}</p>}
      </div>
      <div>
        {selected && prediction && <>
          <p>{en ? <>Decision among the 16 categories: <strong>{prediction.decision}</strong> ({decisionType}).</> : <>Decisión entre las 16 categorías: <strong>{prediction.decision}</strong> ({decisionType}).</>}</p>
          <p>{en ? <>Mean ImageNet probability for shape {selected.shape}: <strong>{categoryScore(selected.shape)}</strong>. For texture {selected.texture}: <strong>{categoryScore(selected.texture)}</strong>.</> : <>Media de probabilidades ImageNet para la forma {selected.shape}: <strong>{categoryScore(selected.shape)}</strong>.
            Para la textura {selected.texture}: <strong>{categoryScore(selected.texture)}</strong>.</>}</p>
          <p style={{ fontSize: 'var(--text-sm)' }}>{en?"Each score averages the subclasses in that category; the 16 means need not sum to one.":"Cada puntuación promedia las subclases de esa categoría; las 16 medias no tienen por qué sumar uno."}</p>
        </>}
        {!data.models.resnet50_sin && <p style={{ fontSize: 'var(--text-sm)' }}>
          {en ? "The style-trained ResNet-50 is absent from this export. Evaluating it requires the optional lab branch." : "La ResNet-50 entrenada con estilo no está en esta exportación. Para evaluarla hay que ejecutar la rama opcional del laboratorio."}
        </p>}
      </div>
    </div>

    <div style={{ marginTop: 16 }} aria-label={en?"Decision counts by model":"Recuento de decisiones por modelo"}>
      {available.map(key => {
        const t = tally(data, key, corrupted)
        const parts = [t.shape, t.texture, t.other]
        const ratio = t.considered ? `${num(100 * t.shape / t.considered, 1)} %` : (en?"undefined":"no definido")
        const coverage = t.evaluated ? `${num(100 * t.considered / t.evaluated, 1)} %` : (en?"undefined":"no definida")
        return <div key={key} style={{ marginTop: 14 }}>
          <strong>{modelLabels[key]}</strong>
          <div role="img" aria-label={en ? `Shape ${t.shape}, texture ${t.texture}, other ${t.other}` : `Forma ${t.shape}, textura ${t.texture}, otras ${t.other}`}
            style={{ display: 'flex', height: 16, width: '100%', overflow: 'hidden', borderRadius: 4, background: 'var(--surface-2)' }}>
            {parts.map((value, index) => <div key={index} style={{
              width: `${r2(t.evaluated ? value * 100 / t.evaluated : 0)}%`, background: colors[index],
            }} />)}
          </div>
          <p style={{ margin: '4px 0', fontSize: 'var(--text-sm)' }}>
            {en ? "Shape " : "Forma "}{t.shape}{en ? " · texture " : " · textura "}{t.texture}{en ? " · other " : " · otras "}{t.other}{en ? " · evaluated " : " · evaluadas "}{t.evaluated}/{data.selected.length}.
          </p>
          <p style={{ margin: '4px 0', fontSize: 'var(--text-sm)' }}>
            {en ? "Conditional bias: " : "Sesgo condicionado: "}{t.shape}/{t.considered} = {ratio}. {en ? "Coverage: " : "Cobertura: "}{t.considered}/{t.evaluated} = {coverage}.
          </p>
          {data.models[key].stability && <p style={{ margin: '4px 0', fontSize: 'var(--text-sm)' }}>
            {en ? "Category unchanged after noise: " : "Sin cambio de categoría tras ruido: "} {data.models[key].stability?.same_category}/{data.models[key].stability?.total}
            {' '}({num(100 * (data.models[key].stability?.consistency ?? 0), 1)} %).
          </p>}
        </div>
      })}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 10, fontSize: 'var(--text-xs)' }}>
        {(en ? ['Shape', 'Texture', 'Other category'] : ['Forma', 'Textura', 'Otra categoría']).map((name, index) =>
          <span key={name}><span aria-hidden="true" style={{ color: colors[index] }}>■</span> {name}</span>,
        )}
      </div>
    </div>
    <p style={{ marginTop: 14, fontSize: 'var(--text-sm)' }}>
      {en ? (data.short ? 'Short test: images were selected before predictions were known; it cannot support general conclusions. ' : 'Comparisons use the selected dataset images, not all natural images. ') + 'Models and their training recipes differ. Conditional proportion and prediction consistency do not measure corruption accuracy or establish causality.' : (data.short ? 'Prueba corta: las imágenes se seleccionaron antes de conocer las predicciones; no permite conclusiones generales. ' : 'Las comparaciones usan las imágenes seleccionadas del conjunto, no todas las imágenes naturales. ') + 'Los modelos y sus recetas de entrenamiento difieren. La proporción condicionada y la consistencia de predicción no miden exactitud en corrupciones ni establecen causalidad.'}
    </p>
    {data.corruption && <p style={{ fontSize: 'var(--text-xs)' }}>
      {en ? "Corruption: " : "Corrupción: "}{data.corruption.kind}{en ? ", standard deviation " : ", desviación "}{num(data.corruption.standard_deviation, 2)}{en ? " on a zero-to-one scale and seed " : " en escala de cero a uno y semilla "}{data.corruption.seed}. {en ? "This is not ImageNet-C." : "No es ImageNet-C."}
    </p>}
    <p style={{ fontSize: 'var(--text-xs)', overflowWrap: 'anywhere' }}>
      {en ? "Source: " : "Fuente: "}{data.dataset}{en ? ", revision " : ", revisión "}{data.revision}. {en ? "Thumbnails and predictions come from the same exported run." : "Las miniaturas y predicciones proceden de la misma ejecución exportada."}
    </p>
  </Widget>
}
