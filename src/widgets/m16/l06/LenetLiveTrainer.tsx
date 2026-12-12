import { useEffect, useRef, useState } from 'react';
import { Button, LineChart, Readout, Slider, Widget, num, pct } from '@/widgets/kit';

type Point = { epoch: number; trainLoss: number; validLoss: number; trainAccuracy: number; validAccuracy: number };
type State = { running: boolean; epoch: number; steps: number; filters: number[]; history: Point[]; validAccuracy: number; confusion: number[][]; lastTest: { loss: number; accuracy: number } | null };

/** Entrena de verdad una CNN pequeña: filtros, curvas y confusión proceden del mismo estado en el worker. */
export default function LenetLiveTrainer({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const worker = useRef<Worker | null>(null);
  const [state, setState] = useState<State | null>(null), [rate, setRate] = useState(0.03), [error, setError] = useState('');
  useEffect(() => {
    const instance = new Worker(new URL('./liveTrainer.worker.ts', import.meta.url), { type: 'module' });
    worker.current = instance;
    instance.onmessage = (event: MessageEvent<State & { type: string; message?: string }>) => {
      if (event.data.type === 'state') setState(event.data);
      else if (event.data.type === 'error') { setError(event.data.message === 'La pérdida dejó de ser finita. Restablece y reduce la tasa.' && en ? 'The loss is no longer finite. Reset and lower the learning rate.' : event.data.message ?? (en ? 'Error during training.' : 'Error durante el entrenamiento.')); setState(s => s ? { ...s, running: false } : null); }
    };
    instance.onerror = () => setError((en?"Training could not be started in this browser.":"No se ha podido iniciar el entrenamiento en este navegador."));
    return () => { instance.terminate(); worker.current = null; };
  }, []);
  const send = (type: 'start' | 'pause' | 'reset' | 'test') => worker.current?.postMessage({ type });
  const points = (key: keyof Omit<Point, 'epoch'>): [number, number][] => (state?.history ?? []).map(p => [p.epoch, p[key]]);
  const maxWeight = Math.max(1e-12, ...(state?.filters ?? []).map(Math.abs));
  const maxCount = Math.max(1, ...(state?.confusion ?? []).flat());
  return <Widget layout="bottom" hint={en?"Start, pause and adjust the rate; compare training and validation.":"Inicia, pausa y modifica la tasa; compara entrenamiento y validación."} onReset={() => { setError(''); setRate(0.03); worker.current?.postMessage({ type: 'rate', value: 0.03 }); send('reset'); }}
    controls={<><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Button variant="primary" disabled={!state || !!error || state.epoch >= 100} onClick={() => send(state?.running ? 'pause' : 'start')}>{state?.running ? (en?"Pause":"Pausar") : state?.epoch ? (en?"Resume":"Reanudar") : (en?"Train":"Entrenar")}</Button><Button disabled={!state || !!state.running || !!error} onClick={() => send('test')}>{en?"Query exploratory test":"Consultar test exploratorio"}</Button></div><Slider label={en?"Learning rate":"Tasa de aprendizaje"} min={0.005} max={0.1} step={0.005} value={rate} format={v => v.toFixed(3)} onChange={value => { setRate(value); worker.current?.postMessage({ type: 'rate', value }); }}/></>}
    readouts={<><Readout label={en?"Epoch":"Época"} value={String(state?.epoch ?? 0)} /><Readout label={en?"Updates":"Actualizaciones"} value={String(state?.steps ?? 0)} /><Readout label={en?"Validation accuracy":"Exactitud de validación"} value={state ? pct(state.validAccuracy) : (en?"Calculating":"Calculando")} emphasis /><Readout label={en?"Exploratory test":"Test exploratorio"} value={state?.lastTest ? pct(state.lastTest.accuracy) : (en?"Not queried":"Sin consultar")} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en?"Real training in a separate process: a reduced CNN for 8×8 digits, with a six-filter 3×3 convolution, ReLU, 2×2 max pooling and a ten-output linear layer. This is not the complete LeNet from the lab.":"Entrenamiento real en un proceso separado: CNN reducida para dígitos de 8×8, con convolución 3×3 de seis filtros, ReLU, max pooling 2×2 y capa lineal de diez salidas. No es la LeNet completa del laboratorio."}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en?"Intensities are normalized by dividing by 16, using the stratified splits from lesson 1: 1078 training, 359 validation and 360 test examples. Curve points are measured over the full sets at the end of each epoch; the matrix uses validation data. Training stops at 100 epochs. Repeatedly querying the test set makes it no longer an independent final evaluation.":"Se normalizan las intensidades dividiendo por 16 y se usan las particiones estratificadas de la lección 1: 1078 para entrenar, 359 para validar y 360 para test. Los puntos de las curvas se miden sobre los conjuntos completos al terminar cada época; la matriz corresponde a validación. El proceso se detiene a las 100 épocas. Al consultar repetidamente test deja de ser una evaluación final independiente."}</p>
    {error && <p role="alert">{error}</p>}
    {!state ? <p>{en?"Preparing data and reproducible initial weights...":"Preparando datos y pesos iniciales reproducibles..."}</p> : <>
      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 6 }}>{en?"Six 3×3 filters in the first layer":"Seis filtros 3×3 de la primera capa"}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'start' }}>
        {Array.from({ length: 6 }, (_, c) => <div key={c} style={{ textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
          <svg viewBox="0 0 3 3" width="57" height="57" role="img" aria-label={`${en ? "Filter" : "Filtro"} ${c + 1}`} style={{ display: 'block', background: 'var(--viz-surface)', border: '1px solid var(--line)' }}>
            {state.filters.slice(c * 9, c * 9 + 9).map((v, i) => <rect key={i} x={i % 3} y={Math.floor(i / 3)} width="0.96" height="0.96" fill={v >= 0 ? 'var(--viz-1)' : 'var(--viz-2)'} opacity={Math.abs(v) / maxWeight} />)}
          </svg>{c + 1}
          <div role="img" aria-label={`${en ? 'Weight signs, row by row' : 'Signos de los pesos, por filas'}: ${state.filters.slice(c * 9, c * 9 + 9).map(v => v > 0 ? (en ? 'positive' : 'positivo') : v < 0 ? (en ? 'negative' : 'negativo') : (en ? 'zero' : 'cero')).join(', ')}`} style={{display:'grid',gridTemplateColumns:'repeat(3, 1fr)',color:'var(--ink)',fontWeight:600}}>{state.filters.slice(c * 9, c * 9 + 9).map((v,i)=><span key={i} aria-hidden="true">{v > 0 ? '+' : v < 0 ? '−' : '0'}</span>)}</div>
        </div>)}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en?"Blue: positive weight; orange: negative. The 3×3 signs below each filter also identify its weights. Intensity uses the same scale for all six filters at each instant.":"Azul: peso positivo; naranja: negativo. Los signos 3×3 bajo cada filtro también identifican sus pesos. La intensidad usa la misma escala para los seis filtros en cada instante."}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
        <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{en?"Mean cross-entropy":"Entropía cruzada media"}</div><LineChart height={220} series={[{ name: (en?"Training":"Entrenamiento"), points: points('trainLoss'), color: 'var(--viz-1)' }, { name: (en?"Validation (dashed)":"Validación (discontinua)"), dashed: true, points: points('validLoss'), color: 'var(--viz-2)' }]} x={{ label: (en?"Epoch":"Época") }} y={{ domain: [0, Math.max(3, ...state.history.flatMap(p => [p.trainLoss, p.validLoss]))] }} /></div>
        <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{en?"Accuracy":"Exactitud"}</div><LineChart height={220} series={[{ name: (en?"Training":"Entrenamiento"), points: points('trainAccuracy'), color: 'var(--viz-1)' }, { name: (en?"Validation (dashed)":"Validación (discontinua)"), dashed: true, points: points('validAccuracy'), color: 'var(--viz-2)' }]} x={{ label: (en?"Epoch":"Época") }} y={{ label: (en?"Proportion":"Proporción"), domain: [0, 1] }} /></div>
      </div>
      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginTop: 12 }}>{en?"Validation confusion matrix":"Matriz de confusión de validación"}</div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en?"Rows: true digit. Columns: prediction. Each cell shows the number of images.":"Filas: dígito real. Columnas: predicción. Cada celda muestra el número de imágenes."}</p>
      <div role="table" aria-label={en?"Validation confusion matrix: true rows and predicted columns":"Matriz de confusión de validación: filas reales y columnas predichas"} style={{ display: 'grid', gridTemplateColumns: 'repeat(11, minmax(0, 1fr))', width: 'min(100%, 385px)', gap: 2, fontSize: 'var(--text-xs)', textAlign: 'center' }}>
        <span aria-hidden="true">↘</span>{Array.from({ length: 10 }, (_, k) => <span key={`c${k}`}>{k}</span>)}
        {state.confusion.flatMap((row, y) => [<span key={`r${y}`}>{y}</span>, ...row.map((n, x) => <span key={`${y}-${x}`} role="cell" aria-label={`${en ? "True" : "Real"} ${y}, ${en ? "predicted" : "predicho"} ${x}: ${n}`} style={{ position: 'relative', minWidth: 0, lineHeight: '1.8', color: 'var(--ink)' }}><span aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'var(--viz-1)', opacity: 0.35 * n / maxCount }} /><span style={{ position: 'relative' }}>{n}</span></span>)])}
      </div>
      {state.lastTest && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? "Exploratory query: loss " : "En la consulta exploratoria: pérdida "}{num(state.lastTest.loss, 3)}{en ? " and accuracy " : " y exactitud "}{pct(state.lastTest.accuracy)}{en ? ". These values are invalidated if training continues." : ". Estos valores quedan invalidados al seguir entrenando."}</p>}
    </>}
  </Widget>;
}
