import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Button, Curve, Draggable, Legend, Plot, PointMark, Readout, Segmented, Slider, Widget, num, type Vec2 } from '@/widgets/kit';
import { createTrainer, optimalReconstruction, POINTS, predict, trainBatch, validate, type DaeModel } from './dae-model';

type Mode = 'mlp' | 'optimo';
type Metrics = ReturnType<typeof validate>;
const STEPS = 6000;
const START: Vec2 = [1.65, 1.25];

/** Entrena un DAE en el navegador y contrasta su campo con el óptimo empírico. */
export default function DaeVectorField({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [sigma, setSigma] = useState(0.3);
  const [start, setStart] = useState<Vec2>(START);
  const [steps, setSteps] = useState(4);
  const [mode, setMode] = useState<Mode>('mlp');
  const [run, setRun] = useState(0);
  const [trained, setTrained] = useState<DaeModel | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    setTrained(null);
    setMetrics(null);
    setProgress(0);
    // Debounce: mover el deslizador no lanza un entrenamiento por cada valor intermedio.
    const timer = window.setTimeout(() => {
      const model = createTrainer(42);
      const work = () => {
        if (cancelled) return;
        const until = performance.now() + 6;
        do { trainBatch(model, sigma); } while (model.step < STEPS && performance.now() < until);
        setProgress(model.step);
        if (model.step < STEPS) frame = window.requestAnimationFrame(work);
        else {
          const finished = { weights: model.weights.slice() };
          setMetrics(validate(finished, sigma));
          setTrained(finished);
        }
      };
      frame = window.requestAnimationFrame(work);
    }, 180);
    return () => { cancelled = true; window.clearTimeout(timer); window.cancelAnimationFrame(frame); };
  }, [sigma, run]);

  const active = mode === 'optimo' ? (x: Vec2) => optimalReconstruction(x, sigma) : trained ? (x: Vec2) => predict(trained, x) : null;
  const field = useMemo(() => {
    if (!active) return [];
    const result: { from: Vec2; to: Vec2 }[] = [];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const from: Vec2 = [i * 0.6, j * 0.6];
      const r = active(from);
      result.push({ from, to: [from[0] + 0.35 * (r[0] - from[0]), from[1] + 0.35 * (r[1] - from[1])] });
    }
    return result;
  }, [sigma, mode, trained]);
  const path = useMemo(() => {
    const points: Vec2[] = [start];
    if (active) for (let i = 0; i < steps; i++) points.push(active(points[points.length - 1]));
    return points;
  }, [start, sigma, steps, mode, trained]);
  const reference = optimalReconstruction(start, sigma);
  const result = active?.(start);
  const norm = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  return <Widget locale={locale}
    layout="bottom"
    hint={tr("Compara la red entrenada con el óptimo; arrastra el punto inicial y observa qué pasa al aplicar la reconstrucción varias veces.")}
    onReset={() => { setSigma(0.3); setStart(START); setSteps(4); setMode('mlp'); setRun((n) => n + 1); }}
    controls={<>
      <Segmented label={tr("Campo")} value={mode} onChange={setMode} options={[
        { value: 'mlp', label: tr("DAE neuronal") }, { value: 'optimo', label: tr("Óptimo empírico") },
      ]} />
      <Slider label={tr("Desviación del ruido σ")} value={sigma} min={0.08} max={0.6} step={0.02} onChange={setSigma} />
      <Slider label={tr("Reconstrucciones sucesivas")} value={steps} min={0} max={20} step={1} onChange={setSteps} />
      <Button onClick={() => setRun((n) => n + 1)}>{""}{tr("Entrenar de nuevo")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Entrenamiento en navegador")} value={trained ? `${STEPS}${en ? " completed steps" : " pasos completos"}` : `${progress} / ${STEPS}${en ? " steps" : " pasos"}`} emphasis />
      <Readout label={tr("Desplazamiento del campo elegido")} value={result ? num(norm(result, start), 3) : tr("entrenando")} />
      <Readout label={tr("Norma del score suavizado exacto")} value={num(norm(reference, start) / (sigma * sigma), 3)} />
      {metrics && <Readout label={tr("MSE por coordenada: red / óptimo / identidad")} value={`${num(metrics.network, 4)} / ${num(metrics.optimal, 4)} / ${num(metrics.identity, 4)}`} />}
    </>}
  >
    <div style={{ maxWidth: 560, margin: '0 auto', minWidth: 0 }}>
      <Plot x={[-3, 3]} y={[-3, 3]} height={510} ariaLabel={tr("Campo de reconstrucción sobre una espiral y trayectoria iterada")}>
        {field.map(({ from, to }, i) => <Arrow key={`arrow-${i}`} from={from} to={to} color="var(--viz-3)" width={1.3} opacity={0.8} />)}
        {POINTS.map((p, i) => <PointMark key={`data-${i}`} at={p} color="var(--viz-1)" r={2.1} />)}
        {path.length > 1 && <Curve points={path} color="var(--viz-2)" width={2.5} />}
        {path.slice(1).map((p, i) => <PointMark key={`iteration-${i}`} at={p} color="var(--viz-2)" r={3} />)}
        <Draggable value={start} onChange={setStart} color="var(--viz-5)" r={7} name={tr("punto inicial de la reconstrucción")} constrain={(p) => [Math.max(-2.8, Math.min(2.8, p[0])), Math.max(-2.8, Math.min(2.8, p[1]))]} />
      </Plot>
      <Legend items={[
        { label: tr("Datos de la espiral"), color: 'var(--viz-1)', kind: 'dot' },
        { label: tr("0.35 × desplazamiento"), color: 'var(--viz-3)', kind: 'line' },
        { label: tr("Iteraciones"), color: 'var(--viz-2)', kind: 'line' },
        { label: tr("Punto inicial"), color: 'var(--viz-5)', kind: 'dot' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
        {"\n        "}{tr("El DAE neuronal es una red residual 2 → 64 → 2 con activación tanh, entrenada aquí con semilla fija, ruido nuevo por lote y retropropagación. Cambiar σ reinicia el entrenamiento, que se reparte en fragmentos para mantener la interfaz interactiva. El tiempo depende del dispositivo. Las flechas dibujan 0.35 veces el desplazamiento; el punto naranja muestra su aplicación repetida.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
        {"\n        "}{tr("El control óptimo es la media posterior exacta de los 100 puntos empíricos bajo ese ruido: su desplazamiento es exactamente σ² por el score de la mezcla gaussiana suavizada. La red es una aproximación y puede fallar, especialmente lejos de los datos o con poco ruido. La validación usa 400 corrupciones nuevas de los mismos puntos, no datos limpios reservados. Iterar la red no garantiza proyectar ni obtener muestras de la distribución.")}{"\n      "}</p>
    </div>
  </Widget>;
}
