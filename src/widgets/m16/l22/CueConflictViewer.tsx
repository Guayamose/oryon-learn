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

export default function CueConflictViewer() {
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
    ? 'forma' : prediction.decision === selected.texture ? 'textura' : 'otra categoría'
  const categoryScore = (category: string) => {
    const index = data.class_order.indexOf(category)
    const value = index >= 0 ? prediction?.category_mean_probabilities[index] : undefined
    return value === undefined || !Number.isFinite(value) ? 'sin dato' : num(value, 4)
  }
  const reset = () => { setModelChoice('resnet50'); setImageChoice(''); setCorrupted(false) }
  const controls = <>
    <label>Modelo{' '}
      <select value={modelKey ?? ''} onChange={event => setModelChoice(event.target.value)}>
        {available.map(key => <option key={key} value={key}>{labels[key]}</option>)}
      </select>
    </label>
    <label>Imagen{' '}
      <select value={selected?.id ?? ''} onChange={event => setImageChoice(event.target.value)}>
        {previewItems.map((item, index) =>
          <option key={item.id} value={item.id}>{index + 1}: {item.shape} / {item.texture}</option>,
        )}
      </select>
    </label>
    <label>Vista{' '}
      <select value={corrupted ? 'noise' : 'original'} onChange={event => setCorrupted(event.target.value === 'noise')}>
        <option value="original">Original</option>
        {data.corrupted_previews && <option value="noise">Con ruido</option>}
      </select>
    </label>
  </>
  const readouts = selected && prediction
    ? <span>Forma: {selected.shape} · textura: {selected.texture} · decisión: {prediction.decision} ({decisionType})</span>
    : <span>Esta exportación no contiene una predicción y una imagen para la selección.</span>

  return <Widget layout="bottom" ariaLabel="Comparación de decisiones por forma y textura"
    onReset={reset} hint="Compara una imagen y después los recuentos sobre todas las imágenes evaluadas."
    controls={controls} readouts={readouts}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 225px), 1fr))', gap: 16 }}>
      <div>
        {selected && shownPreview
          ? <img src={shownPreview} alt={`Estímulo con forma ${selected.shape} y textura ${selected.texture}${corrupted ? ', con ruido' : ''}`}
              style={{ width: '100%', maxWidth: 240, height: 'auto', borderRadius: 6 }} />
          : <p>No hay imagen exportada para esta selección.</p>}
        {selected && <p style={{ fontSize: 'var(--text-xs)', overflowWrap: 'anywhere' }}>ID: {selected.id}</p>}
      </div>
      <div>
        {selected && prediction && <>
          <p>Decisión entre las 16 categorías: <strong>{prediction.decision}</strong> ({decisionType}).</p>
          <p>Media de probabilidades ImageNet para la forma {selected.shape}: <strong>{categoryScore(selected.shape)}</strong>.
            Para la textura {selected.texture}: <strong>{categoryScore(selected.texture)}</strong>.</p>
          <p style={{ fontSize: 'var(--text-sm)' }}>Cada puntuación promedia las subclases de esa categoría; las 16 medias no tienen por qué sumar uno.</p>
        </>}
        {!data.models.resnet50_sin && <p style={{ fontSize: 'var(--text-sm)' }}>
          La ResNet-50 entrenada con estilo no está en esta exportación. Para evaluarla hay que ejecutar la rama opcional del laboratorio.
        </p>}
      </div>
    </div>

    <div style={{ marginTop: 16 }} aria-label="Recuento de decisiones por modelo">
      {available.map(key => {
        const t = tally(data, key, corrupted)
        const parts = [t.shape, t.texture, t.other]
        const ratio = t.considered ? `${num(100 * t.shape / t.considered, 1)} %` : 'no definido'
        const coverage = t.evaluated ? `${num(100 * t.considered / t.evaluated, 1)} %` : 'no definida'
        return <div key={key} style={{ marginTop: 14 }}>
          <strong>{labels[key]}</strong>
          <div role="img" aria-label={`Forma ${t.shape}, textura ${t.texture}, otras ${t.other}`}
            style={{ display: 'flex', height: 16, width: '100%', overflow: 'hidden', borderRadius: 4, background: 'var(--surface-2)' }}>
            {parts.map((value, index) => <div key={index} style={{
              width: `${r2(t.evaluated ? value * 100 / t.evaluated : 0)}%`, background: colors[index],
            }} />)}
          </div>
          <p style={{ margin: '4px 0', fontSize: 'var(--text-sm)' }}>
            Forma {t.shape} · textura {t.texture} · otras {t.other} · evaluadas {t.evaluated}/{data.selected.length}.
          </p>
          <p style={{ margin: '4px 0', fontSize: 'var(--text-sm)' }}>
            Sesgo condicionado: {t.shape}/{t.considered} = {ratio}. Cobertura: {t.considered}/{t.evaluated} = {coverage}.
          </p>
          {data.models[key].stability && <p style={{ margin: '4px 0', fontSize: 'var(--text-sm)' }}>
            Sin cambio de categoría tras ruido: {data.models[key].stability?.same_category}/{data.models[key].stability?.total}
            {' '}({num(100 * (data.models[key].stability?.consistency ?? 0), 1)} %).
          </p>}
        </div>
      })}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 10, fontSize: 'var(--text-xs)' }}>
        {['Forma', 'Textura', 'Otra categoría'].map((name, index) =>
          <span key={name}><span aria-hidden="true" style={{ color: colors[index] }}>■</span> {name}</span>,
        )}
      </div>
    </div>
    <p style={{ marginTop: 14, fontSize: 'var(--text-sm)' }}>
      {data.short ? 'Prueba corta: las imágenes se seleccionaron antes de conocer las predicciones; no permite conclusiones generales. '
        : 'Las comparaciones usan las imágenes seleccionadas del conjunto, no todas las imágenes naturales. '}
      Los modelos y sus recetas de entrenamiento difieren. La proporción condicionada y la consistencia de predicción no miden exactitud en corrupciones ni establecen causalidad.
    </p>
    {data.corruption && <p style={{ fontSize: 'var(--text-xs)' }}>
      Corrupción: {data.corruption.kind}, desviación {num(data.corruption.standard_deviation, 2)} en escala de cero a uno y semilla {data.corruption.seed}. No es ImageNet-C.
    </p>}
    <p style={{ fontSize: 'var(--text-xs)', overflowWrap: 'anywhere' }}>
      Fuente: {data.dataset}, revisión {data.revision}. Las miniaturas y predicciones proceden de la misma ejecución exportada.
    </p>
  </Widget>
}
