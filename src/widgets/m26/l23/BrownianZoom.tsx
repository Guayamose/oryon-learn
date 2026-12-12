import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Readout, Slider, Toggle, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const DEPTH = 14;
const N = 2 ** DEPTH;
const INITIAL_SEED = 2623;

/** Construye una trayectoria diádica por puntos medios de puentes gaussianos. */
export function brownianBridgePath(seed: number): Float64Array {
  const random = rng(seed);
  const path = new Float64Array(N + 1);
  path[N] = random.normal();
  for (let level = 1; level <= DEPTH; level++) {
    const width = N / 2 ** (level - 1);
    const sd = Math.sqrt(width / N / 4);
    for (let left = 0; left < N; left += width) {
      const middle = left + width / 2;
      path[middle] = (path[left] + path[left + width]) / 2 + sd * random.normal();
    }
  }
  return path;
}

/** Explora una misma realización al hacer zoom y refinar sus nodos. */
export default function BrownianZoom({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [zoom, setZoom] = useState(0);
  const [position, setPosition] = useState(0);
  const [resolution, setResolution] = useState(6);
  const [scaled, setScaled] = useState(false);
  const path = useMemo(() => brownianBridgePath(seed), [seed]);
  const windows = 2 ** zoom;
  const selected = Math.min(position, windows - 1);
  const left = selected / windows;
  const length = 1 / windows;
  const start = selected * N / windows;
  const count = 2 ** resolution;
  const stride = N / windows / count;
  const points: Vec2[] = [];
  let total = 0;
  let quadratic = 0;
  for (let i = 0; i <= count; i++) {
    const value = path[start + i * stride];
    points.push(scaled ? [i / count, (value - path[start]) / Math.sqrt(length)] : [left + length * i / count, value]);
    if (i > 0) {
      const delta = value - path[start + (i - 1) * stride];
      total += Math.abs(delta);
      quadratic += delta * delta;
    }
  }
  const overview: Vec2[] = Array.from({ length: 257 }, (_, i) => [i / 256, path[i * N / 256]]);
  const selection: Vec2[] = overview.filter(([t]) => t >= left && t <= left + length);

  return <Widget locale={locale} layout="bottom" hint={tr("Elige un intervalo, aumenta la resolución y compara sus variaciones. Activa el reescalado para mirar la forma local.")}
    onReset={() => { setSeed(INITIAL_SEED); setZoom(0); setPosition(0); setResolution(6); setScaled(false); }}
    controls={<>
      <Slider label={tr("Nivel de zoom")} min={0} max={6} step={1} value={zoom} onChange={(v) => { setZoom(v); setPosition((p) => Math.min(p, 2 ** v - 1)); }} />
      {zoom > 0 && <Slider label={tr("Intervalo diádico")} min={0} max={windows - 1} step={1} value={selected} onChange={setPosition} format={(v) => `${v + 1} de ${windows}`} />}
      <Slider label={tr("Resolución: potencia k de 2")} min={2} max={8} step={1} value={resolution} onChange={setResolution} />
      <Toggle label={tr("Centrar y reescalar el intervalo")} checked={scaled} onChange={setScaled} />
      <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nueva trayectoria")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Intervalo temporal")} value={`[${num(left, 4)}, ${num(left + length, 4)}]`} />
      <Readout label={tr("Incrementos en la ventana")} value={String(count)} />
      <Readout label={tr("Variación absoluta Σ|ΔB|")} value={num(total, 4)} />
      <Readout label={tr("Suma cuadrática Σ(ΔB)²")} value={num(quadratic, 4)} />
      <Readout label={tr("Referencia cuadrática: duración")} value={num(length, 4)} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Una realización en [0, 1]. El tramo coloreado indica la ventana que aparece debajo; al aumentar el zoom, elige cuál de los intervalos diádicos quieres examinar.")}{""}</p>
    <LineChart series={[{ name: tr("Trayectoria general"), points: overview, color: 'var(--ink-2)' }, { name: tr("Ventana elegida"), points: selection, color: 'var(--viz-1)', dashed: true }]} x={{ label: tr("Tiempo"), domain: [0, 1] }} height={180} hover={false} endDots={false} />
    <LineChart series={[{ name: scaled ? tr("Incrementos centrados y reescalados") : tr("Trayectoria en la ventana"), points, color: 'var(--viz-1)' }]} x={{ label: scaled ? tr("Tiempo reescalado u") : tr("Tiempo t"), domain: scaled ? [0, 1] : [left, left + length] }} height={250} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Las dos sumas usan los")}{" "}{count} {""}{tr("incrementos originales de la ventana, incluso si activas el reescalado. Para cada partición uniforme, la suma cuadrática tiene esperanza igual a la duración y varianza 2 · duración² /")}{" "}{count}{""}{tr(". La variación absoluta tiene esperanza √(2 · duración ·")}{" "}{count} {""}{tr("/ π); los valores de una sola muestra fluctúan.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El reescalado muestra (B(s + cu) − B(s)) / √c, con c igual a la duración de la ventana. Su ley es la de un browniano estándar, aunque las ventanas de esta realización no son copias idénticas. Los puntos intermedios proceden de puentes brownianos condicionados a sus extremos; al refinar, los puntos anteriores se conservan. Se generan hasta 2¹⁴ intervalos en [0, 1] y se unen los nodos dibujados por segmentos: esta aproximación finita no demuestra por sí sola la irregularidad a todas las escalas.")}{""}</p>
  </Widget>;
}
