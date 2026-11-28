import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Polygon, Curve, Segment, Draggable, LineChart, usePlot, rng, num, r2, type Series, type Vec2 } from '@/widgets/kit';

const LOW = -2;
const HIGH = 1.5;
const CAP = 10000;
const STARTS = [-8, 0, 8];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-5)'];
type Classification = 'interior' | 'exterior' | 'boundary';

/** La frontera se muestra aparte de las desigualdades estrictas del criterio. */
function classify(a: number, b: number): Classification {
  const tol = 1e-9;
  if (a > 1 + tol || b > 1 + tol || a * b > 1 + tol) return 'exterior';
  if (Math.abs(a - 1) < tol || Math.abs(b - 1) < tol || Math.abs(a * b - 1) < tol) return 'boundary';
  return 'interior';
}

/** Tres realizaciones, con detención explícita al alcanzar una magnitud grande. */
function simulate(a: number, b: number, steps: number, seed: number) {
  return STARTS.map((start, index) => {
    const random = rng(261500 + 100 * seed + index);
    const values: [number, number][] = [[0, start]];
    let x = start, stopped = false;
    for (let t = 1; t <= steps; t++) {
      x = (x >= 0 ? a : b) * x + random.normal();
      values.push([t, x]);
      if (Math.abs(x) >= CAP) { stopped = true; break; }
    }
    return { values, stopped };
  });
}

/** Parte visible del interior: a<1, b<1 y ab<1. */
const HYPERBOLA: Vec2[] = Array.from({ length: 121 }, (_, i) => {
  const a = LOW + (1 / LOW - LOW) * i / 120;
  return [a, 1 / a];
});
const REGION: Vec2[] = [...HYPERBOLA, [1, LOW], [1, 1], [LOW, 1]];

function MapLabels() {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="11" aria-hidden="true">
    {[-2, -1, 0, 1].map((v) => <text key={`a${v}`} x={sx(v)} y={sy(-2.25)} textAnchor="middle">{num(v, 0)}</text>)}
    {[-2, -1, 0, 1].map((v) => <text key={`b${v}`} x={sx(-2.12)} y={r2(sy(v) + 4)} textAnchor="end">{num(v, 0)}</text>)}
    <text x={sx(1.48)} y={sy(-2.25)} textAnchor="end">a</text>
    <text x={sx(-2.12)} y={sy(1.4)} textAnchor="end">b</text>
  </g>;
}

export default function SetarStabilityMap({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [a, setA] = useState(-1.4);
  const [b, setB] = useState(-0.5);
  const [steps, setSteps] = useState(160);
  const [seed, setSeed] = useState(1);
  const classification = classify(a, b);
  const paths = useMemo(() => simulate(a, b, steps, seed), [a, b, steps, seed]);
  const series: Series[] = paths.map((path, i) => ({ name: `X₀ = ${STARTS[i]}`, color: COLORS[i], points: path.values }));
  const censored = paths.filter((path) => path.stopped).length;
  const move = (p: Vec2) => {
    setA(r2(Math.max(LOW, Math.min(HIGH, Math.round(p[0] * 20) / 20))));
    setB(r2(Math.max(LOW, Math.min(HIGH, Math.round(p[1] * 20) / 20))));
  };

  return <Widget locale={locale}
    hint={tr("Arrastra el punto o cambia a y b. Compara una zona con |a| > 1 con la frontera del producto ab.")}
    onReset={() => { setA(-1.4); setB(-0.5); setSteps(160); setSeed(1); }}
    controls={<>
      <Slider label={tr("a, régimen X anterior ≥ 0")} value={a} min={LOW} max={HIGH} step={0.05} onChange={(v) => move([v, b])} format={(v) => num(v, 2)} />
      <Slider label={tr("b, régimen X anterior < 0")} value={b} min={LOW} max={HIGH} step={0.05} onChange={(v) => move([a, v])} format={(v) => num(v, 2)} />
      <Slider label={tr("Horizonte simulado")} value={steps} min={40} max={400} step={40} onChange={setSteps} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Clasificación teórica")} value={classification === 'interior' ? tr("Ergódica") : classification === 'boundary' ? tr("Frontera") : tr("No ergódica")} emphasis />
      <Readout label={tr("Producto ab")} value={num(a * b, 3)} />
      <Readout label={tr("Trayectorias detenidas por límite")} value={`${censored} / ${STARTS.length}`} />
      <Readout label={tr("Límite de magnitud")} value="10.000" />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <p style={{ margin: '0 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Plano de parámetros: eje horizontal a y eje vertical b.")}{""}</p>
      <Legend items={[
        { label: tr("Interior ergódico"), color: 'var(--viz-1)', kind: 'area' },
        { label: tr("Fronteras de las desigualdades"), color: 'var(--ink-2)', kind: 'dash' },
        { label: tr("Par elegido"), color: 'var(--viz-5)', kind: 'dot' },
      ]} />
      <Plot x={[-2.45, 1.65]} y={[-2.4, 1.65]} height={260} equal={false} grid={false} axes={false} ticks={false} ariaLabel={tr("Región teórica de ergodicidad en el plano de parámetros")} onClick={move}>
        <Polygon points={REGION} fill="var(--viz-1)" fillOpacity={0.22} stroke="none" width={0} />
        <Segment from={[1, LOW]} to={[1, 1]} color="var(--ink-2)" dashed width={1.2} />
        <Segment from={[LOW, 1]} to={[1, 1]} color="var(--ink-2)" dashed width={1.2} />
        <Curve points={HYPERBOLA} color="var(--ink-2)" dashed width={1.2} />
        <Draggable value={[a, b]} onChange={move} constrain={(p) => [Math.max(LOW, Math.min(HIGH, p[0])), Math.max(LOW, Math.min(HIGH, p[1]))]} color="var(--viz-5)" name={tr("coeficientes a y b")} />
        <MapLabels />
      </Plot>
      <p style={{ margin: '0.7rem 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tres trayectorias desde valores iniciales distintos; eje horizontal: paso temporal.")}{""}</p>
      <LineChart series={series} x={{ label: tr("paso t") }} height={220} endDots={false} hover={false} />
      <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Xₜ = aXₜ₋₁ + εₜ cuando Xₜ₋₁ ≥ 0; si Xₜ₋₁ < 0 se usa bXₜ₋₁ + εₜ. Las innovaciones son normales estándar independientes. Cada trayectoria empieza en el valor indicado y usa su propio flujo pseudoaleatorio reproducible. Se detiene al alcanzar |Xₜ| ≥ 10.000 y se incluye el valor que cruzó el límite.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Para este modelo, la región ergódica interior satisface simultáneamente a < 1, b < 1 y ab < 1. Aquí las fronteras se muestran sin clasificar: la región coloreada representa las desigualdades estrictas. Fuente:")}{" "}<a href="https://doi.org/10.2307/3213639" target="_blank" rel="noreferrer">{""}{tr("Petruccelli y Woolford (1984), teorema 2.1")}{""}</a>.
      </p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Con a negativo de módulo mayor que uno, el régimen positivo puede amplificar un paso y cambiar el signo; un b negativo adecuado puede devolver la trayectoria con producto ab < 1. El ruido puede alterar los cambios de régimen. Una trayectoria finita, incluida una detenida por el límite, no demuestra estabilidad ni escape definitivo.")}{"\n      "}</p>
    </div>
  </Widget>;
}
