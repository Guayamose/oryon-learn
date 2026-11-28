import { useMemo, useState } from 'react';
import { Legend, Player, Readout, Select, Widget, fmt, r2, rng, useStepper, useWidth } from '@/widgets/kit';

type Unit = { id: number; x: number; z: number; t: number; e: number };
type Metric = 'euclidea' | 'mahalanobis' | 'propensity';
type Pair = { treated: Unit; control: Unit; euclidean: number; scoreDifference: number };

/** Covariables correlacionadas y asignación conocida, con semilla fija. */
export function matchingSample(): Unit[] {
  const random = rng(27176);
  return Array.from({ length: 70 }, (_, id) => {
    const x = 4 * random.uniform() - 2;
    const z = .65 * x + 2 * random.uniform() - 1;
    const e = 1 / (1 + Math.exp(-(.8 * x + .8 * z)));
    const t = Number(random.uniform() < e);
    return { id, x, z, t, e };
  });
}

/** Vecino más próximo con reemplazo. Mahalanobis usa covarianza conjunta. */
export function findPairs(units: Unit[], metric: Metric): Pair[] {
  const treated = units.filter(u => u.t === 1).slice(0, 12);
  const controls = units.filter(u => u.t === 0);
  const mx = units.reduce((s, u) => s + u.x, 0) / units.length;
  const mz = units.reduce((s, u) => s + u.z, 0) / units.length;
  const xx = units.reduce((s, u) => s + (u.x - mx) ** 2, 0) / (units.length - 1);
  const zz = units.reduce((s, u) => s + (u.z - mz) ** 2, 0) / (units.length - 1);
  const xz = units.reduce((s, u) => s + (u.x - mx) * (u.z - mz), 0) / (units.length - 1);
  const det = xx * zz - xz * xz;
  const distance = (a: Unit, b: Unit) => {
    const dx = a.x - b.x, dz = a.z - b.z;
    if (metric === 'propensity') return Math.abs(a.e - b.e);
    if (metric === 'mahalanobis') return Math.sqrt(Math.max(0, (zz * dx * dx - 2 * xz * dx * dz + xx * dz * dz) / det));
    return Math.hypot(dx, dz);
  };
  return treated.map(a => {
    const b = controls.reduce((best, candidate) => distance(a, candidate) < distance(a, best) ? candidate : best);
    return { treated: a, control: b, euclidean: Math.hypot(a.x - b.x, a.z - b.z), scoreDifference: Math.abs(a.e - b.e) };
  });
}

export default function MatchingPairs({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [metric, setMetric] = useState<Metric>('propensity');
  const units = useMemo(matchingSample, []);
  const pairs = useMemo(() => findPairs(units, metric), [units, metric]);
  const stepper = useStepper(pairs.length + 1, { interval: 800, startAtEnd: true });
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const shown = pairs.slice(0, stepper.step);
  const current = shown[shown.length - 1];
  const maxScorePair = useMemo(() => findPairs(units, 'propensity').reduce((a, b) => b.euclidean > a.euclidean ? b : a), [units]);
  const scale = Math.min((width - 58) / 5.4, 235 / 5.4), cx = width / 2, cy = 133;
  const px = (x: number) => cx + x * scale, py = (z: number) => cy - z * scale;
  const selectedTreated = new Set(pairs.map(p => p.treated.id));
  return <Widget locale={locale} layout="bottom" ariaLabel={en ? "Matching on two covariates" : "Emparejamiento en dos covariables"} hint={en ? "Choose a distance and play the matches one by one." : "Elige una distancia y reproduce los emparejamientos uno a uno."}
    onReset={() => { setMetric('propensity'); stepper.setPlaying(false); stepper.setStep(pairs.length); }}
    controls={<Select label={en ? "Distance between units" : "Distancia entre unidades"} value={metric} onChange={(v: Metric) => { setMetric(v); stepper.setPlaying(false); stepper.setStep(0); }} options={[
      { value: 'euclidea', label: (en ? 'Euclidean' : 'Euclídea') }, { value: 'mahalanobis', label: 'Mahalanobis' }, { value: 'propensity', label: 'Propensity score' },
    ]} />}
    readouts={<><Readout label={en ? "Pairs shown" : "Pares mostrados"} value={shown.length + ' / ' + pairs.length} emphasis />
      <Readout label={en ? "Euclidean distance of last pair" : "Distancia euclídea del último"} value={current ? fmt(current.euclidean, 3) : (en ? 'Choose a step' : 'Elige un paso')} />
      <Readout label={en ? "Propensity difference of last pair" : "Diferencia de propensity del último"} value={current ? fmt(current.scoreDifference, 3) : (en ? 'Choose a step' : 'Elige un paso')} />
      <Readout label={en ? "Most separated propensity pair: distance" : "Par propensity más separado: distancia"} value={fmt(maxScorePair.euclidean, 3)} />
      <Readout label={en ? "Most separated propensity pair: score difference" : "Par propensity más separado: diferencia de score"} value={fmt(maxScorePair.scoreDifference, 3)} /></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Each line joins one of the first 12 treated units to its nearest control. Controls can be reused. Both axes use the same visual scale." : "Cada línea une uno de los 12 primeros tratados con su control más próximo. Los controles pueden reutilizarse. Las dos escalas tienen la misma unidad visual."}</p>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height="290" viewBox={'0 0 ' + width + ' 290'} role="img" aria-label={en ? "Treated and control points joined by matches" : "Puntos tratados y controles unidos por emparejamientos"}>
        <line x1={r2(px(-2.5))} y1={r2(py(0))} x2={r2(px(2.5))} y2={r2(py(0))} stroke="var(--line-strong)" />
        <line x1={r2(px(0))} y1={r2(py(-2.5))} x2={r2(px(0))} y2={r2(py(2.5))} stroke="var(--line-strong)" />
        <line x1={r2(px(-2.5))} y1={r2(py(-2.5))} x2={r2(px(2.5))} y2={r2(py(-2.5))} stroke="var(--ink-2)" />
        <line x1={r2(px(-2.5))} y1={r2(py(-2.5))} x2={r2(px(-2.5))} y2={r2(py(2.5))} stroke="var(--ink-2)" />
        {[-2, -1, 0, 1, 2].map(v => <g key={v}>
          <text x={r2(px(v))} y={r2(py(-2.5) + 15)} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{v}</text>
          <text x={r2(px(-2.5) - 6)} y={r2(py(v) + 4)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{v}</text>
        </g>)}
        {shown.map((p, i) => {
          const far = metric === 'propensity' && p.treated.id === maxScorePair.treated.id;
          return <line key={p.treated.id} x1={r2(px(p.treated.x))} y1={r2(py(p.treated.z))} x2={r2(px(p.control.x))} y2={r2(py(p.control.z))} stroke={far ? 'var(--viz-3)' : 'var(--ink-2)'} strokeWidth={far || i === shown.length - 1 ? 2.3 : 1.2} opacity={far || i === shown.length - 1 ? 1 : .35} />;
        })}
        {units.filter(u => !u.t || selectedTreated.has(u.id)).map(u => <circle key={u.id} cx={r2(px(u.x))} cy={r2(py(u.z))} r={u.t ? 5 : 4} fill={u.t ? 'var(--viz-1)' : 'var(--viz-2)'} stroke="var(--surface)" strokeWidth="1.1" />)}
        <text x={r2(px(2.5))} y={r2(py(-2.5) + 30)} textAnchor="end" fontSize="11" fill="var(--ink-2)">X₁</text>
        <text x={r2(px(-2.5) - 8)} y={r2(py(2.5) - 7)} textAnchor="end" fontSize="11" fill="var(--ink-2)">X₂</text>
      </svg>
    </div>
    <Legend items={[{ label: (en ? 'Selected treated' : 'Tratados elegidos'), color: 'var(--viz-1)', kind: 'dot' }, { label: (en ? 'Controls' : 'Controles'), color: 'var(--viz-2)', kind: 'dot' }, { label: (en ? 'Last pair' : 'Última pareja'), color: 'var(--ink-2)' }, ...(metric === 'propensity' ? [{ label: (en ? 'Most separated propensity pair' : 'Pareja propensity más separada'), color: 'var(--viz-3)' }] : [])]} />
    <Player locale={locale} stepper={stepper} label={step => step + (en ? ' of ' : ' de ') + pairs.length + (en ? ' pairs' : ' parejas')} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Data from a reproducible model: X₁ is uniform from -2 to 2, X₂ = 0.65X₁ + U with U uniform from -1 to 1; T is Bernoulli with logistic propensity 0.8X₁ + 0.8X₂. The true propensity is used here to isolate the effect of distance. Mahalanobis uses the joint covariance of all 70 units. Similar scores do not imply similar covariates for a particular pair." : "Datos de un modelo reproducible: X₁ uniforme entre -2 y 2, X₂ = 0,65X₁ + U con U uniforme entre -1 y 1; T es Bernoulli con propensity logístico de 0,8X₁ + 0,8X₂. Aquí se usa el propensity verdadero para aislar el efecto de la distancia. Mahalanobis emplea la covarianza conjunta de las 70 unidades. Un score parecido no implica que las covariables de un par concreto sean parecidas."}</p>
  </Widget>;
}
