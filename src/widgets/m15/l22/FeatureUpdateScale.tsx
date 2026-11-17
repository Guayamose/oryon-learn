import { useEffect, useState } from 'react';
import { BarChart, Readout, Segmented, Select, Slider, Widget, num } from '@/widgets/kit';
import experiment from './fashion-mutransfer-short.json';

type Param = 'standard' | 'mup';
type View = 'measured' | 'model';

// Los pasos proceden de las lecturas reales, también con un archivo de la ejecución completa.
const steps = Array.from(new Set(experiment.records.flatMap((r) => r.history.map((h) => h.step)))).sort((a, b) => a - b);
const initialStep = String(steps.at(-1) ?? 1);
const initialRate = String(experiment.protocol.rates.includes(0.003) ? 0.003 : experiment.protocol.rates[0]);

export default function FeatureUpdateScale() {
  const [view, setView] = useState<View>('measured');
  const [param, setParam] = useState<Param>('standard');
  const [rate, setRate] = useState(initialRate);
  const [step, setStep] = useState(initialStep);
  const [modelWidth, setModelWidth] = useState('64');
  const [modelRate, setModelRate] = useState(0.1);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const values = [0, 1].flatMap((layer) => experiment.protocol.widths.map((width) => {
    const runs = experiment.records.filter((r) => r.parametrization === param && r.width === width && r.rate === Number(rate) && r.status === 'complete');
    const observations = runs.map((r) => r.history.find((h) => h.step === Number(step))?.feature_change_relative?.[layer])
      .filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
    const mean = observations.length === experiment.protocol.seeds.length ? observations.reduce((a, b) => a + b, 0) / observations.length : null;
    return { layer, width, mean };
  }));
  const bars = values.flatMap((v) => v.mean === null ? [] : [{ label: 'C' + (v.layer + 1) + ', n=' + v.width, value: v.mean }]);
  const n = Number(modelWidth);
  const modelBars = [
    { label: 'Estándar', value: modelRate / Math.sqrt(n) },
    { label: 'NTK', value: modelRate / Math.sqrt(n) },
    { label: 'μP', value: modelRate },
  ];

  return <Widget layout="bottom" hint="Compara las mediciones y explora el modelo lineal controlado."
    onReset={() => { setView('measured'); setParam('standard'); setRate(initialRate); setStep(initialStep); setModelWidth('64'); setModelRate(0.1); }}
    controls={<>
      <Segmented<View> label="Vista" value={view} onChange={setView} options={[{ value: 'measured', label: 'Medición' }, { value: 'model', label: 'Modelo lineal' }]} />
      {view === 'measured' ? <>
      <Segmented<Param> label="Parametrización" value={param} onChange={setParam} options={[{ value: 'standard', label: 'Estándar' }, { value: 'mup', label: 'μP' }]} />
      <Select label="Tasa de Adam" value={rate} onChange={setRate} options={experiment.protocol.rates.map((v) => ({ value: String(v), label: String(v) }))} />
      <Select label="Paso" value={step} onChange={setStep} options={steps.map((v) => ({ value: String(v), label: String(v) }))} />
      </> : <>
      <Select label="Anchura del modelo" value={modelWidth} onChange={setModelWidth} options={[16, 64, 256, 1024].map((v) => ({ value: String(v), label: String(v) }))} />
      <Slider label="Tasa de referencia η" value={modelRate} onChange={setModelRate} min={0.01} max={0.2} step={0.01} />
      </>}
    </>}
    readouts={view === 'measured' ? <>{values.map((v) => <Readout key={v.layer + '-' + v.width} label={'Capa ' + (v.layer + 1) + ', n=' + v.width} value={v.mean === null ? 'No disponible' : num(v.mean, 4)} />)}</> : <>
      <Readout label="Salida tras el paso, estándar" value={num(modelRate * (n + 1), 4)} />
      <Readout label="Salida tras el paso, NTK y μP" value={num(2 * modelRate, 4)} />
    </>}>
    {view === 'measured' ? <>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>RMS(Hₜ − H₀) / RMS(H₀) sobre la misma sonda de validación: media de {experiment.protocol.seeds.length} semillas. Las barras contiguas comparan anchuras dentro de una misma capa; el paso 1 es una actualización y los posteriores miden cambios acumulados.</p>
    {ready && bars.length ? <BarChart data={bars} y={{ label: 'Cambio relativo' }} height={230} /> : ready ? <p>No hay valores finitos suficientes.</p> : <div role="status" style={{ height: 230 }}>Preparando la gráfica…</div>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>Fashion-MNIST, ejecución corta con Adam y anchuras {experiment.protocol.widths.join(' y ')}. Una razón con denominador cero queda indefinida. NTK no se ha medido en estos datos. Dos anchuras y dos semillas no establecen una ley asintótica.</p>
    </> : <>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Modelo lineal controlado, calculado en vivo: f(x)=VᵀUx, entrada x=1, objetivo 1 y pérdida cuadrática. Toma U con todas sus coordenadas iguales a 1 y V con signos alternos: ±1/√n en estándar y NTK, y ±1/n en μP. La salida inicial es cero.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Tras un paso de SGD, las barras representan exactamente RMS(ΔU) / RMS(U). Las tasas para U y V son η, η en estándar; η, η/n en NTK; y nη, η/n en μP.</p>
    {ready ? <BarChart data={modelBars} y={{ label: 'Cambio relativo de U' }} height={230} /> : <div role="status" style={{ height: 230 }}>Preparando la gráfica…</div>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>Estas curvas son la solución algebraica de este ejemplo con SGD, no mediciones de Fashion-MNIST ni una comparación controlada con Adam. Cambia la anchura para comprobar que η/√n disminuye en estándar y NTK, mientras η permanece constante en μP. La celda de la lección verifica las fórmulas.</p>
    </>}
  </Widget>;
}
