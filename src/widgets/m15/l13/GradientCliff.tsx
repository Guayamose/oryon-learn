import { useMemo, useState } from 'react';
import { Contours, Curve, Legend, Player, Plot, PointMark, Readout, Segment, Slider, Widget, num, useNarrow, useStepper, type Vec2 } from '@/widgets/kit';

const INITIAL: Vec2 = [0.8, 0.9];
const STEPS = 20;
const LEVELS = [0.25, 0.5, 1, 2, 4, 8, 16, 32];

// Paisaje cuadrático con una pared pronunciada para x > 0.
function loss(x: number, y: number): number {
  return 0.5 * (x + 1) ** 2 + 0.5 * y * y + 20 * Math.max(0, x) ** 2;
}
function gradient([x, y]: Vec2): Vec2 {
  return [x + 1 + 40 * Math.max(0, x), y];
}
const formatLoss = (value: number) => value > 0 && value < 0.0005 ? value.toExponential(2) : num(value, 3);
function trajectory(eta: number, maxNorm: number | null): Vec2[] {
  const points: Vec2[] = [INITIAL];
  for (let i = 0; i < STEPS; i++) {
    const [x, y] = points[i];
    const [gx, gy] = gradient(points[i]);
    const norm = Math.hypot(gx, gy);
    const factor = maxNorm === null || norm === 0 ? 1 : Math.min(1, maxNorm / norm);
    points.push([x - eta * factor * gx, y - eta * factor * gy]);
  }
  return points;
}

/** Compara dos descensos en el mismo paisaje y muestra el efecto del recorte global. */
export default function GradientCliff({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [eta, setEta] = useState(0.25);
  const [limit, setLimit] = useState(3);
  const narrow = useNarrow();
  const stepper = useStepper(STEPS + 1, { interval: 450, startAtEnd: true });
  const plain = useMemo(() => trajectory(eta, null), [eta]);
  const clipped = useMemo(() => trajectory(eta, limit), [eta, limit]);
  const step = stepper.step;
  const previous = clipped[Math.max(0, step - 1)];
  const beforeNorm = Math.hypot(...gradient(previous));
  const afterNorm = Math.min(beforeNorm, limit);
  return <Widget layout="bottom"
    hint={en ? 'Return to the first step and compare both descents; change rate and threshold.' : 'Retrocede al primer paso y compara ambos descensos; cambia la tasa y el umbral.'}
    onReset={() => { setEta(0.25); setLimit(3); stepper.reset(); stepper.setStep(STEPS); }}
    controls={<>
      <Slider label={en ? 'Rate η' : 'Tasa η'} min={0.02} max={0.3} step={0.01} value={eta} onChange={v => { setEta(v); stepper.reset(); }} format={v => num(v, 2)} />
      <Slider label={en ? 'Norm threshold c' : 'Umbral de norma c'} min={0.5} max={10} step={0.5} value={limit} onChange={v => { setLimit(v); stepper.reset(); }} format={v => num(v, 1)} />
    </>}
    readouts={<>
      <Readout label={en ? 'Step' : 'Paso'} value={String(step)} />
      <Readout label={en ? 'Loss without clipping' : 'Pérdida sin recorte'} value={formatLoss(loss(...plain[step]))} />
      <Readout label={en ? 'Loss with clipping' : 'Pérdida con recorte'} value={formatLoss(loss(...clipped[step]))} />
      <Readout label={step === 0 ? (en ? 'Initial gradient norm' : 'Norma inicial del gradiente') : (en ? 'Norm before clipping, last step' : 'Norma antes de recortar, último paso')} value={num(beforeNorm, 3)} />
      <Readout label={step === 0 ? (en ? 'Norm applied to first step' : 'Norma aplicada al primer paso') : (en ? 'Applied norm, last step' : 'Norma aplicada, último paso')} value={num(afterNorm, 3)} />
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.6rem' }}>{en ? 'Both descents start at (0.8, 0.9). The wall is at x > 0; contours belong to an explicit function. The clipped trajectory limits gradient norm, not each coordinate.' : 'Los dos descensos parten de (0,8; 0,9). El muro está en x > 0; las curvas de nivel pertenecen a una función explícita. La trayectoria recortada limita la norma del gradiente, no la de cada coordenada.'}</p>
    <Player stepper={stepper} label={s => `${en ? 'step' : 'paso'} ${s} / ${STEPS}`} />
    <div style={{ marginTop: '0.5rem' }}><Legend items={[
      { label: en ? 'Without clipping' : 'Sin recorte', color: 'var(--viz-1)', kind: 'line' },
      { label: en ? 'With global clipping' : 'Con recorte global', color: 'var(--viz-2)', kind: 'line' },
      { label: en ? 'Contours' : 'Curvas de nivel', color: 'var(--ink-3)', kind: 'line' },
    ]} /></div>
    <Plot x={[-10, 1.5]} y={[-1.5, 1.5]} equal={false} height={narrow ? 220 : 300} xStep={2} yStep={0.5} grid="major" ticks={!narrow} margin={{ left: 42, right: 14, top: 12, bottom: 30 }} xLabel="x" yLabel="y" ariaLabel={en ? 'Contours and trajectories with and without gradient clipping' : 'Curvas de nivel y trayectorias con y sin recorte de gradiente'}>
      <Contours f={loss} levels={LEVELS} color="var(--ink-3)" resolution={160} />
      <Segment from={[0, -1.5]} to={[0, 1.5]} color="var(--line-strong)" dashed />
      <Curve points={plain.slice(0, step + 1)} color="var(--viz-1)" width={2.5} />
      <Curve points={clipped.slice(0, step + 1)} color="var(--viz-2)" width={2.5} />
      <PointMark at={plain[step]} color="var(--viz-1)" r={5} />
      <PointMark at={clipped[step]} color="var(--viz-2)" r={4} />
    </Plot>
    {narrow && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.25rem 0' }}>{en ? 'Window: x from −10 to 1.5; y from −1.5 to 1.5. The dashed line marks x = 0.' : 'Ventana: x de −10 a 1,5; y de −1,5 a 1,5. La línea discontinua marca x = 0.'}</p>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? 'L(x,y) = (x+1)²/2 + y²/2 + 20·max(0,x)². Its gradient is (x+1+40·max(0,x), y). For g ≠ 0, clipped descent uses g·min(1,c/‖g‖₂); for g = 0, it uses zero. Per-step displacement is at most ηc. Curves and readouts are computed from these steps, without noise or external data. Clipping does not guarantee loss decreases or fix small gradients by itself.' : 'L(x,y) = (x+1)²/2 + y²/2 + 20·max(0,x)². Su gradiente es (x+1+40·max(0,x), y). Para g ≠ 0, el descenso recortado usa g·min(1,c/‖g‖₂); si g = 0, usa cero. El desplazamiento por paso es como máximo ηc. Las curvas y lecturas se calculan con estos pasos, sin ruido ni datos externos. El recorte no garantiza que la pérdida baje, ni corrige por sí solo gradientes pequeños.'}</p>
  </Widget>;
}
