import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Button, Legend, Readout, Slider, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

const STEPS = 100;
const PATHS = 10;
const SEED = 2629;
const LEFT = 55, TOP = 18, BOTTOM = 292;
const YMIN = -4, YMAX = 4;
const sy = (x: number) => BOTTOM - (x - YMIN) * (BOTTOM - TOP) / (YMAX - YMIN);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** W_t - t W_1: ley exacta del puente en los nodos de la malla uniforme. */
export function centeredBridges(seed: number): number[][] {
  const random = rng(seed);
  return Array.from({ length: PATHS }, () => {
    const w = [0];
    for (let i = 1; i <= STEPS; i++) w.push(w[i - 1] + random.normal() / Math.sqrt(STEPS));
    return w.map((v, i) => v - i / STEPS * w[STEPS]);
  });
}

/** Condiciona el browniano estándar iniciado en cero a X₁=b. */
export default function ConditionedBrownianBridge({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [endpoint, setEndpoint] = useState(1.5);
  const [seed, setSeed] = useState(SEED);
  const [count, setCount] = useState(5);
  const [time, setTime] = useState(0.5);
  const [position, setPosition] = useState(0);
  const [chartRef, chartWidth] = useWidth<HTMLDivElement>();
  const narrow = chartWidth > 0 && chartWidth < 500;
  const chartViewWidth = narrow ? 450 : 640;
  const right = chartViewWidth - 35;
  const sx = (t: number) => LEFT + t * (right - LEFT);
  const drag = useRef(false);
  const bridges = useMemo(() => centeredBridges(seed), [seed]);
  const paths = bridges.slice(0, count).map((bridge) => bridge.map((v, i) => v + endpoint * i / STEPS));
  const mean = (t: number) => endpoint * t;
  const sd = (t: number) => Math.sqrt(t * (1 - t));
  const points = (values: number[]) => values.map((v, i) => `${r2(sx(i / STEPS))},${r2(sy(v))}`).join(' ');
  const upper = Array.from({ length: STEPS + 1 }, (_, i) => mean(i / STEPS) + 1.96 * sd(i / STEPS));
  const lower = Array.from({ length: STEPS + 1 }, (_, i) => mean(i / STEPS) - 1.96 * sd(i / STEPS));
  const ribbon = [...upper.map((v, i) => `${r2(sx(i / STEPS))},${r2(sy(v))}`), ...lower.map((v, i) => `${r2(sx(i / STEPS))},${r2(sy(v))}`).reverse()].join(' ');
  const field: { x: number; y1: number; y2: number; sign: number }[] = [];
  for (const t of [0.12, 0.27, 0.42, 0.57, 0.72, 0.86, 0.96]) {
    for (const x of [-3, -2, -1, 0, 1, 2, 3]) {
      const drift = (endpoint - x) / (1 - t);
      if (Math.abs(drift) < 0.1) continue;
      const length = Math.min(15, 2.5 * Math.abs(drift));
      const sign = Math.sign(drift);
      const center = sy(x);
      field.push({ x: sx(t), y1: center + sign * length / 2, y2: center - sign * length / 2, sign });
    }
  }
  const moveEndpoint = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const y = (event.clientY - bounds.top) / bounds.height * 330;
    const value = YMIN + (BOTTOM - y) / (BOTTOM - TOP) * (YMAX - YMIN);
    setEndpoint(Math.round(clamp(value, -2.5, 2.5) * 10) / 10);
  };
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Arrastra el extremo final o cambia su deslizador; compara la nube con la media y las flechas de deriva.")}
    onReset={() => { setEndpoint(1.5); setSeed(SEED); setCount(5); setTime(0.5); setPosition(0); }}
    controls={<>
      <Slider label={tr("Extremo final b")} min={-2.5} max={2.5} step={0.1} value={endpoint} onChange={setEndpoint} format={(v) => num(v, 1)} />
      <Slider label={tr("Trayectorias visibles")} min={2} max={PATHS} step={1} value={count} onChange={setCount} />
      <Slider label={tr("Tiempo para evaluar la deriva")} min={0.05} max={0.95} step={0.05} value={time} onChange={setTime} format={(v) => num(v, 2)} />
      <Slider label={tr("Estado x para evaluar la deriva")} min={-3} max={3} step={0.1} value={position} onChange={setPosition} format={(v) => num(v, 1)} />
      <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevas trayectorias")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Extremo b en T = 1")} value={num(endpoint, 1)} />
      <Readout label={tr("Media en t")} value={num(mean(time), 3)} />
      <Readout label={tr("Desviación en t")} value={num(sd(time), 3)} />
      <Readout label={tr("Deriva en (t, x)")} value={num((endpoint - position) / (1 - time), 2)} emphasis />
      <Readout label={tr("Nodos por trayectoria")} value={String(STEPS + 1)} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={paragraph}>{""}{tr("La nube parte de cero y termina en el punto marcado. Puedes arrastrarlo verticalmente; el deslizador ofrece el mismo control con teclado. La mira indica el tiempo y estado elegidos para evaluar la deriva.")}{""}</p>
    <div ref={chartRef} style={{ width: '100%', maxWidth: 720, margin: '0 auto' }}><svg viewBox={`0 0 ${chartViewWidth} 330`} role="img" aria-label={tr("Puentes brownianos, campo de deriva, media y banda marginal. Usa el deslizador extremo final para cambiar el punto de llegada.")} style={{ display: 'block', width: '100%', height: 'auto', touchAction: 'pan-y' }}
      onPointerMove={(event) => { if (drag.current) moveEndpoint(event); }} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}>
      <defs><clipPath id="conditioned-bridge-plot"><rect x={LEFT} y={TOP} width={right - LEFT} height={BOTTOM - TOP} /></clipPath></defs>
      <rect x={LEFT} y={TOP} width={right - LEFT} height={BOTTOM - TOP} fill="var(--surface)" stroke="var(--line)" />
      {[-4, -2, 0, 2, 4].map((y) => <g key={y}><line x1={LEFT} x2={right} y1={r2(sy(y))} y2={r2(sy(y))} stroke="var(--line)" strokeWidth={0.7} /><text x={LEFT - 8} y={r2(sy(y) + 4)} fill="var(--ink-2)" fontSize="12" textAnchor="end">{y}</text></g>)}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => <text key={t} x={r2(sx(t))} y={BOTTOM + 17} fill="var(--ink-2)" fontSize="12" textAnchor="middle">{num(t, 2)}</text>)}
      <g clipPath="url(#conditioned-bridge-plot)">
        <polygon points={ribbon} fill="var(--viz-1)" opacity={0.12} />
        {field.map((arrow, i) => <g key={i} opacity={0.48}><line x1={r2(arrow.x)} y1={r2(arrow.y1)} x2={r2(arrow.x)} y2={r2(arrow.y2)} stroke="var(--ink-2)" strokeWidth={1.1} /><path d={`M${r2(arrow.x - 3)},${r2(arrow.y2 + arrow.sign * 4)} L${r2(arrow.x)},${r2(arrow.y2)} L${r2(arrow.x + 3)},${r2(arrow.y2 + arrow.sign * 4)}`} fill="none" stroke="var(--ink-2)" strokeWidth={1.1} /></g>)}
        {paths.map((path, i) => <polyline key={i} points={points(path)} fill="none" stroke="var(--viz-2)" strokeWidth={1.4} opacity={0.7} />)}
        <line x1={LEFT} y1={r2(sy(0))} x2={right} y2={r2(sy(endpoint))} stroke="var(--viz-1)" strokeWidth={2.5} strokeDasharray="6 4" />
        <circle cx={r2(sx(time))} cy={r2(sy(position))} r={5} fill="var(--surface)" stroke="var(--viz-3)" strokeWidth={2} />
      </g>
      <circle cx={right} cy={r2(sy(endpoint))} r={6} fill="var(--viz-3)" stroke="var(--surface)" strokeWidth={2} />
      <circle cx={right} cy={r2(sy(endpoint))} r={18} fill="transparent" style={{ cursor: 'ns-resize', touchAction: 'none' }} onPointerDown={(event) => { drag.current = true; event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId); }} />
      <text x={(LEFT + right) / 2} y="326" fill="var(--ink-2)" fontSize="12" textAnchor="middle">{""}{tr("Tiempo t")}{""}</text>
      <text x="13" y="155" fill="var(--ink-2)" fontSize="12" textAnchor="middle" transform="rotate(-90 13 155)">{""}{tr("Estado Xₜ")}{""}</text>
    </svg></div>
    <Legend items={[{ label: tr("Trayectorias"), color: 'var(--viz-2)' }, { label: tr("Media condicional"), color: 'var(--viz-1)' }, { label: tr("Banda marginal del 95 %"), color: 'var(--viz-1)', kind: 'area' }, { label: tr("Punto final y estado elegido"), color: 'var(--viz-3)', kind: 'dot' }]} />
    <p style={paragraph}>{""}{tr("Para X₀=0 y T=1, la deriva condicional en t<1 es (b−x)/(1−t). Las flechas grises indican su dirección y su longitud crece con su magnitud, pero se recorta a un máximo visual: el campo real puede divergir al acercarse a T. La mira es un punto de consulta arbitrario, no necesariamente una trayectoria.")}{""}</p>
    <p style={paragraph}>{""}{tr("Cada camino se obtiene de Wₜ−tW₁+bt con incrementos gaussianos independientes. Los")}{" "}{STEPS + 1} {""}{tr("nodos tienen la ley conjunta exacta del puente; los segmentos entre nodos son solo interpolación visual. Las trayectorias se mantienen al cambiar b y se renuevan con otra semilla.")}{""}</p>
    <p style={paragraph}>{""}{tr("La media es bt y la varianza t(1−t). La banda sombreada usa media ± 1,96 desviaciones: cubre aproximadamente el 95 % en cada tiempo fijado, no simultáneamente en todo el recorrido. Una muestra concreta puede salir de la banda.")}{""}</p>
  </Widget>;
}
