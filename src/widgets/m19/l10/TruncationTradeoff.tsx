import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Segmented, Slider, Widget, num, pct, usePlot, type Vec2 } from '@/widgets/kit';
import { CENTERS, COUNT, MEAN, RADIUS, SIGMA, WEIGHTS, curves, metrics, sample, truncate, type Mode, type Vec } from './truncationMath';

const TARGET = sample(191001).map((s) => s.point);
const BASE = sample(191002);
const IMAGES = import.meta.glob<string>('./stylegan-assets/trunc-*.png', { eager: true, query: '?url', import: 'default' });
const SEEDS = [17, 29, 41];

function Points({ points, color, opacity, radius }: { points: Vec[]; color: string; opacity: number; radius: number }) {
  const { sx, sy } = usePlot();
  return <g fill={color} opacity={opacity}>{points.map(([x, y], i) => <circle key={i} cx={sx(x)} cy={sy(y)} r={radius} />)}</g>;
}

/** Contrasta dos transformaciones explícitas sobre la misma mezcla de puntos 2D. */
export default function TruncationTradeoff() {
  const [index, setIndex] = useState(2);
  const [mode, setMode] = useState<Mode>('component');
  const psi = index / 4;
  const generated = useMemo(() => BASE.map((s) => truncate(s, psi, mode)), [psi, mode]);
  const result = useMemo(() => metrics(TARGET, generated), [generated]);
  const data = useMemo(() => curves(TARGET, BASE, mode), [mode]);
  const precision = data.map((d) => [d.psi, d.precision] as Vec2);
  const coverage = data.map((d) => [d.psi, d.coverage] as Vec2);
  return <Widget layout="bottom" hint="Reduce ψ y compara precisión y cobertura. Cambia entre un centro global y un centro por componente: pueden dar resultados distintos."
    onReset={() => { setIndex(2); setMode('component'); }}
    controls={<>
      <Segmented label="Centro del truncamiento" value={mode} onChange={(v: Mode) => setMode(v)} options={[{ value: 'component', label: 'Por componente' }, { value: 'global', label: 'Media global' }]} />
      <Slider label="Intensidad ψ" value={index} min={0} max={4} step={1} onChange={setIndex} format={(i) => num(i / 4, 2)} />
    </>}
    readouts={<>
      <Readout label="Precisión de proximidad" value={pct(result.precision, 1)} emphasis />
      <Readout label="Cobertura de proximidad" value={pct(result.coverage, 1)} emphasis />
      <Readout label="Radio de comparación" value={num(RADIUS, 2)} />
      <Readout label="Muestras por conjunto" value={String(COUNT)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.45rem' }}>
      StyleGAN2-ADA preentrenado en CIFAR-10: clase gato, ψ = {num(psi, 2)}
    </p>
    <div style={{ display: 'flex', gap: '0.7rem', justifyContent: 'center' }}>
      {SEEDS.map((seed) => <div key={seed} style={{ flex: '0 1 112px', minWidth: 0, textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        <img src={IMAGES[`./stylegan-assets/trunc-${seed}-${String(Math.round(psi * 100)).padStart(3, '0')}.png`]} alt={`Imagen generada con semilla ${seed} y psi ${num(psi, 2)}`} width="112" height="112" style={{ width: '100%', height: 'auto', aspectRatio: '1', imageRendering: 'pixelated', display: 'block', border: '1px solid var(--ink-3)' }} />
        Semilla {seed}
      </div>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.45rem 0 0.8rem' }}>
      Las imágenes proceden del checkpoint oficial <a href="https://nvlabs-fi-cdn.nvidia.com/stylegan2-ada-pytorch/pretrained/cifar10.pkl" target="_blank" rel="noopener noreferrer">cifar10.pkl de NVIDIA</a>: son salidas reales de 32×32 píxeles, ampliadas aquí, con ruido de síntesis fijo. Las mismas semillas se conservan al cambiar ψ. Su <a href="https://raw.githubusercontent.com/NVlabs/stylegan2-ada-pytorch/main/LICENSE.txt" target="_blank" rel="noopener noreferrer">licencia de código</a> restringe el uso a investigación y evaluación no comercial. La mezcla 2D y sus métricas son un experimento distinto, no mediciones sobre estas imágenes.
    </p>
    <Legend items={[
      { label: 'Referencia', color: 'var(--ink-2)', kind: 'dot' },
      { label: 'Generadas truncadas', color: 'var(--viz-2)', kind: 'dot' },
      { label: 'Centros de componentes', color: 'var(--viz-1)', kind: 'dot' },
    ]} />
    <div style={{ maxWidth: 430, margin: '0 auto' }}>
      <Plot x={[-3, 3]} y={[-3, 3]} grid="major" xStep={1} yStep={1} ariaLabel="Muestras de referencia y muestras transformadas por truncamiento">
        <Points points={TARGET} color="var(--ink-2)" opacity={0.5} radius={2} />
        <Points points={generated} color="var(--viz-2)" opacity={0.72} radius={2.5} />
        {CENTERS.map((center, i) => <PointMark key={i} at={center} color="var(--viz-1)" r={4} />)}
      </Plot>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>Eje horizontal: ψ; eje vertical: fracción de muestras, de 0 a 1.</p>
    <Legend items={[{ label: 'Precisión de proximidad', color: 'var(--viz-2)', kind: 'line' }, { label: 'Cobertura de proximidad', color: 'var(--viz-3)', kind: 'line' }]} />
    <Plot x={[-0.02, 1.02]} y={[0, 1.05]} equal={false} height={190} margin={{ left: 40, right: 20, bottom: 24, top: 12 }} grid="major" xStep={0.25} yStep={0.25} ariaLabel="Precisión y cobertura de proximidad en función de psi">
      <Curve points={precision} color="var(--viz-2)" width={2.5} />
      <Curve points={coverage} color="var(--viz-3)" width={2.5} />
      <PointMark at={[psi, result.precision]} color="var(--viz-2)" r={5} />
      <PointMark at={[psi, result.coverage]} color="var(--viz-3)" r={5} />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      El modelo explícito es una mezcla de tres normales isotrópicas 2D, desviación {SIGMA} y pesos {WEIGHTS.map((w) => num(w, 2)).join(', ')}. Las {COUNT} referencias y las {COUNT} muestras iniciales se generan por separado, con semillas 191001 y 191002. Cada muestra transformada cumple w′ = c + ψ(w − c): c es la media teórica global ({num(MEAN[0], 2)}, {num(MEAN[1], 2)}) o el centro de su componente conocido.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      La precisión es la fracción de muestras transformadas con alguna referencia a distancia ≤ {RADIUS}; la cobertura es la fracción de referencias con alguna muestra transformada a esa distancia. Son métricas de proximidad con radio fijo en este plano, no las métricas estándar de precisión y recall en espacios de características. Cambiar la semilla, el radio o el centro puede cambiar ambas curvas.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      La media global reproduce la operación afín del truncamiento de StyleGAN en su espacio W, pero aquí no hay un generador de imágenes. El modo por componente conoce la etiqueta de cada muestra y es otro procedimiento, incluido para comparar qué ocurre al contraer hacia distintos centros. La mejora de precisión y la pérdida de cobertura no están garantizadas para todos los modelos ni métricas.
    </p>
  </Widget>;
}
