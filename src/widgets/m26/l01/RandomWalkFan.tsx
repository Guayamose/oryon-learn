import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type PointerEvent } from 'react';
import { Button, Legend, Readout, Segmented, Slider, Widget, num, r2, rng, useNarrow } from '@/widgets/kit';

const STEPS = 100;
const LEFT = 45;
const RIGHT = 445;
const TOP = 22;
const BOTTOM = 276;

/** Muestra trayectorias reproducibles y la distribución empírica de un corte del paseo. */
export default function RandomWalkFan({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [p, setP] = useState(0.5);
  const [count, setCount] = useState<'1' | '10' | '1000'>('10');
  const [cut, setCut] = useState(60);
  const [seed, setSeed] = useState(42);
  const narrow = useNarrow();
  const n = Number(count);

  const paths = useMemo(() => {
    const random = rng(seed);
    return Array.from({ length: n }, () => {
      const path = [0];
      for (let t = 1; t <= STEPS; t++) path.push(path[t - 1] + (random.uniform() < p ? 1 : -1));
      return path;
    });
  }, [n, p, seed]);

  const drift = 2 * p - 1;
  const sigma = (t: number) => 2 * Math.sqrt(t * p * (1 - p));
  const extent = useMemo(() => {
    let lo = 0;
    let hi = 0;
    for (const path of paths) for (const value of path) {
      lo = Math.min(lo, value);
      hi = Math.max(hi, value);
    }
    for (let t = 0; t <= STEPS; t++) {
      lo = Math.min(lo, drift * t - sigma(t));
      hi = Math.max(hi, drift * t + sigma(t));
    }
    const pad = Math.max(2, (hi - lo) * 0.08);
    return { lo: lo - pad, hi: hi + pad };
  }, [paths, drift, p]);
  const stats = useMemo(() => {
    const values = paths.map((path) => path[cut]);
    const counts = new Map<number, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return { counts, mean: values.reduce((a, b) => a + b, 0) / n };
  }, [paths, cut, n]);

  const x = (t: number) => LEFT + (RIGHT - LEFT) * t / STEPS;
  const y = (v: number) => BOTTOM - (BOTTOM - TOP) * (v - extent.lo) / (extent.hi - extent.lo);
  const curve = (f: (t: number) => number) => Array.from({ length: STEPS + 1 }, (_, t) => `${t ? 'L' : 'M'}${r2(x(t))},${r2(y(f(t)))}`).join(' ');
  const pathData = useMemo(() => paths.map((path) => path.map((v, t) => `${t ? 'L' : 'M'}${r2(x(t))},${r2(y(v))}`).join(' ')), [paths, extent]);
  const maxBin = Math.max(...stats.counts.values());
  const barHeight = Math.max(1.5, Math.min(10, (BOTTOM - TOP) * 1.65 / (extent.hi - extent.lo)));
  const reset = () => { setP(0.5); setCount('10'); setCut(60); setSeed(42); };
  const moveCut = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const localX = (event.clientX - box.left) * 640 / box.width;
    setCut(Math.max(0, Math.min(STEPS, Math.round((localX - LEFT) * STEPS / (RIGHT - LEFT)))));
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Arrastra el corte o mueve su control para comparar los valores en el mismo instante. Cambia p y observa la deriva frente a la dispersión.")}
      controls={<>
        <Segmented label={tr("Número de paseos")} value={count} options={[{ value: '1', label: '1' }, { value: '10', label: '10' }, { value: '1000', label: '1000' }]} onChange={setCount} />
        <Slider label={tr("Probabilidad de subir, $p$")} value={p} min={0.3} max={0.7} step={0.01} onChange={setP} />
        <Slider label={tr("Corte temporal, $n$")} value={cut} min={0} max={STEPS} step={1} onChange={setCut} />
        <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nuevas trayectorias")}{""}</Button>
      </>}
      readouts={<>
        <Readout label={tr("Media empírica en el corte")} value={num(stats.mean, 2)} />
        <Readout label={tr("Media teórica en el corte")} value={num(cut * drift, 2)} />
        <Readout label={tr("Desviación típica teórica")} value={num(sigma(cut), 2)} />
      </>}
    >
      <svg viewBox="0 0 640 310" preserveAspectRatio="none" style={{ width: '100%', height: narrow ? 240 : 'auto', display: 'block', touchAction: 'pan-y' }} role="img" aria-label={`${en ? "Random-walk paths and empirical distribution at step " : "Trayectorias de paseos aleatorios y distribución empírica en el paso "}${cut}`} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); moveCut(event); }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) moveCut(event); }}>
        <rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} fill="var(--surface)" />
        {Array.from({ length: 5 }, (_, i) => {
          const value = extent.lo + (extent.hi - extent.lo) * i / 4;
          return <g key={i}><line x1={LEFT} x2={625} y1={r2(y(value))} y2={r2(y(value))} stroke="var(--viz-grid)" /><text x={LEFT - 7} y={r2(y(value) + (narrow ? 6 : 4))} textAnchor="end" fill="var(--viz-text)" fontSize={narrow ? 19 : 11}>{num(value, 0)}</text></g>;
        })}
        {pathData.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--viz-1)" strokeWidth={n === 1 ? 2 : 1} opacity={n === 1000 ? 0.055 : n === 10 ? 0.55 : 1} />)}
        <path d={curve((t) => drift * t)} fill="none" stroke="var(--viz-2)" strokeWidth="2" />
        <path d={curve((t) => drift * t + sigma(t))} fill="none" stroke="var(--viz-3)" strokeWidth="2" strokeDasharray="5 4" />
        <path d={curve((t) => drift * t - sigma(t))} fill="none" stroke="var(--viz-3)" strokeWidth="2" strokeDasharray="5 4" />
        <line x1={r2(x(cut))} x2={r2(x(cut))} y1={TOP} y2={BOTTOM} stroke="var(--viz-axis)" strokeWidth="1.5" strokeDasharray="3 3" />
        <line x1={LEFT} x2={RIGHT} y1={BOTTOM} y2={BOTTOM} stroke="var(--viz-axis)" />
        {(narrow ? [0, 50, 100] : [0, 25, 50, 75, 100]).map((t) => <text key={t} x={r2(x(t))} y={narrow ? 298 : 295} textAnchor="middle" fill="var(--viz-text)" fontSize={narrow ? 19 : 11}>{t}</text>)}
        {!narrow && <text x="245" y="308" textAnchor="middle" fill="var(--viz-text)" fontSize="11">{""}{tr("paso")}{""}</text>}
        <text x="488" y={narrow ? 17 : 15} fill="var(--viz-text)" fontSize={narrow ? 19 : 11}>{narrow ? tr("Frecuencia") : tr("Frecuencia en el corte")}</text>
        {[...stats.counts.entries()].map(([value, frequency]) => <rect key={value} x="488" y={r2(y(value) - barHeight / 2)} width={r2(130 * frequency / maxBin)} height={r2(barHeight)} fill="var(--viz-1)" opacity="0.75"><title>{`S = ${value}: ${frequency}${en ? " of " : " de "}${n}`}</title></rect>)}
      </svg>
      <Legend items={[
        { label: tr("Trayectorias y frecuencias observadas"), color: 'var(--viz-1)' },
        { label: tr("Media teórica"), color: 'var(--viz-2)' },
        { label: tr("Media ± una desviación típica"), color: 'var(--viz-3)', kind: 'dash' },
      ]} />
    </Widget>
  );
}
