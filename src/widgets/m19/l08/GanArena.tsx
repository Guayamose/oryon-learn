import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Button, Legend, Plot, PointMark, Readout, Segmented, Slider, Widget, num, r2, usePlot, type Vec2 } from '@/widgets/kit';
import { createArena, forward, generated, generatorLoss, inputGradient, MODE_RADIUS, MODE_SIGMA, MODES, samples, sigmoid, softplus, trainStep, type Arena, type Loss, type Vec } from './ganMath';

const OBSERVED_REAL = samples(1934, 192, 'real');
const FIXED_NOISE = samples(1935, 192, 'noise');
const GRID = 29;
const DOMAIN = 3.7;

function Heatmap({ arena, revision }: { arena: Arena; revision: number }) {
  const { sx, sy } = usePlot();
  const values = useMemo(() => Array.from({ length: GRID * GRID }, (_, i) => {
    const x = -DOMAIN + (i % GRID + 0.5) * 2 * DOMAIN / GRID;
    const y = -DOMAIN + (Math.floor(i / GRID) + 0.5) * 2 * DOMAIN / GRID;
    return Math.round(sigmoid(forward(arena.discriminator, [x, y]).y[0]) * 50) / 100;
  }), [arena, revision]);
  const width = 2 * DOMAIN / GRID;
  return <g fill="var(--viz-1)" pointerEvents="none">{values.map((opacity, i) => {
    const x = -DOMAIN + (i % GRID) * width, y = -DOMAIN + Math.floor(i / GRID) * width;
    return <rect key={i} x={sx(x)} y={sy(y + width)} width={r2(sx(x + width) - sx(x) + 0.5)} height={r2(sy(y) - sy(y + width) + 0.5)} fillOpacity={opacity} />;
  })}</g>;
}

function Dots({ points, color }: { points: Vec[]; color: string }) {
  const { sx, sy } = usePlot();
  return <g fill={color} pointerEvents="none">{points.map(([x, y], i) => <circle key={i} cx={sx(x)} cy={sy(y)} r="2.4" opacity="0.82" />)}</g>;
}

/** Arena GAN real: entrenamiento alternado de dos MLP sobre una mezcla 2D explícita. */
export default function GanArena({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [arena, setArena] = useState(() => createArena());
  const [revision, setRevision] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loss, setLoss] = useState<Loss>('nonSaturating');
  const [dRate, setDRate] = useState(0.002);
  const [gRate, setGRate] = useState(0.002);
  const [dSteps, setDSteps] = useState(2);
  const [point, setPoint] = useState<Vec2>([0, 0]);
  const step = (amount: number) => {
    for (let i = 0; i < amount; i++) trainStep(arena, loss, dRate, gRate, dSteps);
    setRevision((r) => r + 1);
  };
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => step(4), 100);
    return () => window.clearInterval(id);
  }, [playing, arena, loss, dRate, gRate, dSteps]); // eslint-disable-line react-hooks/exhaustive-deps
  const result = useMemo(() => {
    const fakes = FIXED_NOISE.map((z) => generated(arena.generator, z));
    const arrows = fakes.slice(0, 12).map((x) => inputGradient(arena.discriminator, x, loss));
    const maxNorm = Math.max(1e-12, ...arrows.map(([x, y]) => Math.hypot(x, y)));
    const meanNorm = arrows.reduce((sum, [x, y]) => sum + Math.hypot(x, y), 0) / arrows.length;
    const coverage = MODES.filter((center) => fakes.filter((p) => Math.hypot(p[0] - center[0], p[1] - center[1]) <= 0.35).length >= 2).length;
    const realLogits = OBSERVED_REAL.map((p) => forward(arena.discriminator, p).y[0]);
    const fakeLogits = fakes.map((p) => forward(arena.discriminator, p).y[0]);
    const dLoss = (realLogits.reduce((s, logit) => s + softplus(-logit), 0) + fakeLogits.reduce((s, logit) => s + softplus(logit), 0)) / fakes.length;
    const gLoss = fakeLogits.reduce((s, logit) => s + generatorLoss(logit, loss), 0) / fakes.length;
    return { fakes, arrows, maxNorm, meanNorm, coverage, dLoss, gLoss };
  }, [arena, revision, loss]);
  const position = sigmoid(forward(arena.discriminator, point).y[0]);
  const reset = () => { setPlaying(false); setArena(createArena()); setRevision(0); setPoint([0, 0]); };
  return <Widget locale={locale} layout="bottom" hint={en ? "Train, select a point on the map, and change the learning rates, number of D steps, or generator loss. Reset to repeat from the same seed." : "Entrena, pulsa el mapa y cambia las tasas, el número de pasos de D y la pérdida del generador. Reinicia para repetir desde la misma semilla."}
    onReset={() => { reset(); setLoss('nonSaturating'); setDRate(0.002); setGRate(0.002); setDSteps(2); }}
    controls={<>
      <Segmented label={en ? "Generator loss" : "Pérdida del generador"} value={loss} onChange={(v: Loss) => setLoss(v)} options={[{ value: 'nonSaturating', label: (en ? "Non-saturating" : "No saturante") }, { value: 'minimax', label: 'Minimax' }]} />
      <Slider label={en ? "D learning rate" : "Tasa de D"} value={dRate} min={0.0002} max={0.01} step={0.0002} onChange={setDRate} format={(v) => num(v, 4)} />
      <Slider label={en ? "G learning rate" : "Tasa de G"} value={gRate} min={0.0002} max={0.01} step={0.0002} onChange={setGRate} format={(v) => num(v, 4)} />
      <Slider label={en ? "D steps per G step" : "Pasos de D por paso de G"} value={dSteps} min={1} max={5} step={1} onChange={setDSteps} />
      <Button onClick={() => setPlaying((v) => !v)}>{playing ? (en ? "Pause" : "Pausar") : (en ? "Train" : "Entrenar")}</Button>
      <Button onClick={() => step(1)}>{en ? "One G step" : "Un paso de G"}</Button>
      <Button onClick={reset}>{en ? "Reset networks" : "Reiniciar redes"}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "G steps" : "Pasos de G"} value={String(arena.step)} />
      <Readout label={en ? "Nearby modes" : "Modos cercanos"} value={`${result.coverage} / 8`} emphasis />
      <Readout label={en ? "D loss" : "Pérdida D"} value={num(result.dLoss, 3)} />
      <Readout label={en ? "G loss" : "Pérdida G"} value={num(result.gLoss, 3)} />
      <Readout label={en ? "Mean arrow norm" : "Norma media de flechas"} value={num(result.meanNorm, 4)} />
      <Readout label={en ? "D at selected point" : "D en el punto marcado"} value={num(position, 3)} />
    </>}>
    <Legend items={[
      { label: (en ? "Real samples" : "Muestras reales"), color: 'var(--viz-2)', kind: 'dot' },
      { label: (en ? "G samples" : "Muestras de G"), color: 'var(--viz-3)', kind: 'dot' },
      { label: (en ? "G descent direction" : "Dirección de descenso de G"), color: 'var(--ink)', kind: 'arrow' },
      { label: (en ? "Selected point" : "Punto consultado"), color: 'var(--viz-8)', kind: 'dot' },
    ]} />
    <div style={{ maxWidth: 470, margin: '0 auto' }}>
      <Plot x={[-DOMAIN, DOMAIN]} y={[-DOMAIN, DOMAIN]} grid="major" xStep={1} yStep={1} onClick={(p) => setPoint(p)} ariaLabel={en ? "GAN samples and discriminator probability of real data" : "Muestras de la GAN y mapa de la probabilidad real del discriminador"}>
        <Heatmap arena={arena} revision={revision} />
        <Dots points={OBSERVED_REAL} color="var(--viz-2)" />
        <Dots points={result.fakes} color="var(--viz-3)" />
        <g pointerEvents="none">
          {result.arrows.map(([gx, gy], i) => <Arrow key={i} from={result.fakes[i]} to={[result.fakes[i][0] - gx * 0.45 / result.maxNorm, result.fakes[i][1] - gy * 0.45 / result.maxNorm]} color="var(--ink)" width={1.5} headSize={6} />)}
          <PointMark at={point} r={5} color="var(--viz-8)" />
        </g>
      </Plot>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: '0.3rem' }}>
        <span>D ≈ 0</span><div style={{ flex: 1, height: 8, background: 'linear-gradient(to right, var(--viz-surface), color-mix(in srgb, var(--viz-1) 50%, var(--viz-surface)))' }} /><span>D ≈ 1</span>
      </div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {en ? `The data are an equal mixture of eight isotropic Gaussians, with centers on a circle of radius ${MODE_RADIUS} and standard deviation ${MODE_SIGMA}. The generator and discriminator MLPs train in the browser from seed 1908 with Adam, batch size 64, and moments 0.5 and 0.999. Each G step follows the chosen number of D steps. Points and displayed losses use fixed samples separate from each update's samples.` : `Datos: mezcla equiprobable de ocho gaussianas isotrópicas, centros en un círculo de radio ${MODE_RADIUS} y desviación ${MODE_SIGMA}. Una MLP generadora y otra discriminadora entrenan en el navegador desde la semilla 1908 con Adam, lote 64 y momentos 0,5 y 0,999. Cada paso de G ejecuta antes los pasos elegidos de D. Los puntos y las pérdidas visibles se calculan sobre muestras fijas, separadas de las usadas para cada actualización.`}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {en ? "A mode counts as nearby when at least two of the 192 G samples lie within 0.35 of its center. This discrete criterion measures one aspect of quality. Arrows show −∇ₓL_G on twelve samples, rescaled together to show direction. The mean norm uses the original magnitude. An output gradient can differ from the actual sample movement after updating all G parameters." : "Una región cuenta como cercana si al menos dos de las 192 muestras de G distan como máximo 0,35 de su centro: es un diagnóstico discreto, no una medida completa de calidad. Las flechas son −∇ₓL_G en doce muestras; comparten una escala ajustada para ver su dirección. La norma media conserva la magnitud sin normalizar. Un gradiente respecto a la salida no predice exactamente el desplazamiento tras actualizar todos los parámetros de G."}
    </p>
  </Widget>;
}
