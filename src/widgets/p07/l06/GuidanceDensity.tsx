import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';

type Class = 'positive' | 'negative';
const STEP = .05;
const xs = Array.from({ length: 241 }, (_, i) => -6 + i * STEP);
const gauss = (x: number, mean: number) => Math.exp(-.5 * (x - mean) ** 2) / Math.sqrt(2 * Math.PI);

// Mezcla 1/2 N(-1,1) + 1/2 N(1,1). Densidad inclinada p(x) p(y|x)^w normalizada con trapecios en [-6, 6].
function compute(w: number, klass: Class) {
  const center = klass === 'positive' ? 1 : -1;
  const raw = xs.map((x) => {
    const positive = gauss(x, 1), negative = gauss(x, -1);
    const marginal = (positive + negative) / 2;
    const post = (klass === 'positive' ? positive : negative) / (positive + negative);
    return { x, marginal, conditional: gauss(x, center), tilted: marginal * Math.pow(post, w) };
  });
  const integrate = (f: (i: number) => number) => raw.reduce((a, _, i) => a + f(i) * (i === 0 || i === 240 ? .5 : 1) * STEP, 0);
  const normalizer = integrate((i) => raw[i].tilted);
  const mean = integrate((i) => raw[i].x * raw[i].tilted) / normalizer;
  const variance = integrate((i) => (raw[i].x - mean) ** 2 * raw[i].tilted) / normalizer;
  const wrong = integrate((i) => (Math.sign(raw[i].x) === -center ? raw[i].tilted : 0)) / normalizer;
  return { raw, normalizer, mean, variance, wrong };
}

export default function GuidanceDensity({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [w, setW] = useState(3);
  const [klass, setKlass] = useState<Class>('positive');
  const result = useMemo(() => compute(w, klass), [w, klass]);
  const px = (x: number) => 44 + (x + 6) / 12 * 400;
  const py = (v: number) => 260 - v / .8 * 220;
  const line = (f: (p: (typeof result.raw)[number]) => number) => result.raw.map((p) => r2(px(p.x)) + ',' + r2(py(f(p)))).join(' ');
  return <Widget hint={en ? "At w = 1 the blue curve matches the orange one: it is the class density. Above 1 it narrows and moves away from the other class, beyond what the data contain." : "Con w = 1 la curva azul coincide con la naranja: es la densidad de la clase. Por encima de 1 se estrecha y se aleja de la otra clase, más allá de lo que tienen los datos."}
    onReset={() => { setW(3); setKlass('positive'); }}
    controls={<>
      <Segmented label={en ? "Class y" : "Clase y"} value={klass} onChange={setKlass}
        options={[{ value: 'positive', label: en ? 'Center +1' : 'Centro +1' }, { value: 'negative', label: en ? 'Center −1' : 'Centro −1' }]} />
      <Slider label={en ? "Scale w" : "Escala w"} value={w} min={0} max={5} step={.1} onChange={setW} format={(v) => num(v, 1)} />
    </>}
    readouts={<><Readout label={en ? "Mean" : "Media"} value={num(result.mean, 3)} emphasis />
      <Readout label={en ? "Standard deviation" : "Desviación"} value={num(Math.sqrt(result.variance), 3)} />
      <Readout label={en ? "Mass across 0" : "Masa al otro lado de 0"} value={num(result.wrong, 3)} /></>}>
    <Legend items={[
      { label: 'marginal $p(x)$', color: 'var(--ink-2)', kind: 'dash' },
      { label: en ? 'class $p(x\\mid y)$' : 'clase $p(x\\mid y)$', color: 'var(--viz-2)', kind: 'line' },
      { label: en ? 'tilted $p(x)\\,p(y\\mid x)^w$' : 'inclinada $p(x)\\,p(y\\mid x)^w$', color: 'var(--viz-1)', kind: 'line' },
      { label: en ? 'tilted mean' : 'media inclinada', color: 'var(--viz-5)', kind: 'dash' },
    ]} />
    <svg viewBox="0 0 480 300" role="img" aria-label={en ? "Marginal, class and guidance-tilted density" : "Densidad marginal, densidad de la clase y densidad inclinada por la guía"} style={{ width: '100%', maxHeight: 330 }}>
      <defs><clipPath id="guidance-density-clip"><rect x="44" y="40" width="400" height="220" /></clipPath></defs>
      <line x1="44" y1="260" x2="444" y2="260" stroke="var(--ink-2)" />
      <line x1="44" y1="40" x2="44" y2="260" stroke="var(--ink-2)" />
      <g clipPath="url(#guidance-density-clip)">
        <polyline points={line((p) => p.marginal)} fill="none" stroke="var(--ink-2)" strokeWidth="2" strokeDasharray="5 4" />
        <polyline points={line((p) => p.conditional)} fill="none" stroke="var(--viz-2)" strokeWidth="2" />
        <polyline points={line((p) => p.tilted / result.normalizer)} fill="none" stroke="var(--viz-1)" strokeWidth="3" />
        <line x1={r2(px(result.mean))} x2={r2(px(result.mean))} y1="40" y2="260" stroke="var(--viz-5)" strokeWidth="1.5" strokeDasharray="3 3" />
      </g>
      {[-6, -3, 0, 3, 6].map((v) => <text key={v} x={r2(px(v))} y="278" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{v < 0 ? '−' + Math.abs(v) : v}</text>)}
      <text x="244" y="296" textAnchor="middle" fill="var(--ink-2)" fontSize="13">x</text>
      <text x="44" y="26" fill="var(--ink-2)" fontSize="13">{en ? 'density' : 'densidad'}</text>
      {[0, .4, .8].map((v) => <text key={v} x="39" y={r2(py(v) + 4)} textAnchor="end" fill="var(--ink-2)" fontSize="13">{num(v, 1)}</text>)}
    </svg>
  </Widget>;
}
