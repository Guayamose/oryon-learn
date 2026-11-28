import { useMemo, useState } from 'react';
import { Widget, Plot, PointMark, Segment, Draggable, Select, Slider, Toggle, Readout, Callout, Legend, RichText, rng, ROLE, type Vec2 } from '@/widgets/kit';
import { mean, sd, pearson, spearman, kendallTau, ranks, olsLine } from './stats';
import { num, PlotTitle, XAxis, YAxis, useNarrow } from './lib';

/*
  Interactivo 4 de m05-l01: Pearson frente a rangos bajo transformaciones monótonas.
  Pregunta: ¿qué mide cada coeficiente y qué le puede hacer cambiar de valor?
  30 puntos con una relación creciente más ruido. El lector aplica una transformación estrictamente creciente a la
  variable vertical: Pearson cambia, Spearman y Kendall no se mueven (el diagrama de rangos de la derecha tampoco).
  Después añade un atípico arrastrable y compara la sensibilidad de los tres coeficientes con las marcas de referencia.
*/

const N = 30;
type G = 'id' | 'exp' | 'cube' | 'log' | 'tanh';
const TRANSFORMS: Record<G, { label: string; f: (y: number) => number }> = {
  id: { label: 'Identidad: y', f: (y) => y },
  exp: { label: 'Exponencial: exp(y/2)', f: (y) => Math.exp(y / 2) },
  cube: { label: 'Cúbica: (y − 5)³', f: (y) => (y - 5) ** 3 },
  log: { label: 'Logaritmo: ln(y + 12)', f: (y) => Math.log(y + 12) },
  tanh: { label: 'Saturación: tanh((y − 5)/2)', f: (y) => Math.tanh((y - 5) / 2) },
};
const COL = { p: 'var(--viz-2)', s: 'var(--viz-1)', k: 'var(--viz-7)' };

export default function RankCorrelation({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [g, setG] = useState<G>('exp');
  const [noise, setNoise] = useState(1.5);
  const [outlier, setOutlier] = useState(false);
  const [pt, setPt] = useState<Vec2>([2, 4]);
  const narrow = useNarrow();

  const { x, e } = useMemo(() => {
    const r = rng(8);
    const xs = Array.from({ length: N }, () => r.uniform() * 10).sort((a, b) => a - b);
    return { x: xs, e: Array.from({ length: N }, () => r.normal()) };
  }, []);

  const y0 = x.map((xi, i) => xi + noise * e[i]);
  const gy = y0.map(TRANSFORMS[g].f);
  const m = mean(gy);
  const s = sd(gy);
  const z = gy.map((v) => (v - m) / s);

  const xs = outlier ? [...x, pt[0]] : x;
  const zs = outlier ? [...z, pt[1]] : z;
  const rx = Array.from(ranks(xs));
  const rz = Array.from(ranks(zs));

  const cur = { p: pearson(xs, zs), s: spearman(xs, zs), k: kendallTau(xs, zs) };
  const ref = useMemo(() => ({ p: pearson(x, y0), s: spearman(x, y0), k: kendallTau(x, y0) }), [x, noise]); // eslint-disable-line react-hooks/exhaustive-deps
  const line = olsLine(xs, zs);

  const plotH = narrow ? 260 : 300;
  const bar = (label: string, v: number, v0: number, c: string, y: number) => {
    const X = (t: number) => 150 + t * 120;
    return (
      <g key={label}>
        <text x={4} y={y + 5} style={{ fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: 12.5, fontWeight: 600 }}>
          {label}
        </text>
        <rect x={Math.min(X(0), X(v))} y={y - 8} width={Math.abs(X(v) - X(0))} height={16} rx={3} fill={c} opacity={0.9} />
        <line x1={X(v0)} x2={X(v0)} y1={y - 12} y2={y + 12} stroke="var(--ink)" strokeWidth={2} strokeDasharray="3 2" />
        <text x={X(1) + 12} y={y + 5} style={{ fill: 'var(--ink)', fontFamily: 'var(--font-sans)', fontSize: 12.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {num(v, 3)}
        </text>
      </g>
    );
  };

  return (
    <Widget locale={locale}
      onReset={() => {
        setG('exp');
        setNoise(1.5);
        setOutlier(false);
        setPt([2, 4]);
      }}
      hint={en ? 'Change the transformation of $y$: only Pearson moves. Enable and drag the outlier: all three respond differently.' : 'Cambia la transformación de $y$: solo se mueve Pearson. Activa el atípico y arrástralo: los tres reaccionan, pero no igual.'}
      controls={
        <>
          <Select<G> label={en ? 'Increasing transformation of $y$' : 'Transformación creciente de $y$'} value={g} onChange={setG} options={(Object.keys(TRANSFORMS) as G[]).map((k) => ({ value: k, label: en ? ({ id: 'Identity: y', exp: 'Exponential: exp(y/2)', cube: 'Cubic: (y − 5)³', log: 'Logarithm: ln(y + 12)', tanh: 'Saturation: tanh((y − 5)/2)' } as Record<G, string>)[k] : TRANSFORMS[k].label }))} />
          <Slider label={en ? 'Relationship noise $\\sigma$' : 'Ruido $\\sigma$ de la relación'} value={noise} min={0} max={4} step={0.1} onChange={setNoise} />
          <Toggle label={en ? 'Add a draggable outlier' : 'Añadir un punto atípico (arrastrable)'} checked={outlier} onChange={setOutlier} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          <Readout label="Pearson $r$" value={num(cur.p, 3)} color={COL.p} emphasis />
          <Readout label="Spearman $\rho_S$" value={num(cur.s, 3)} color={COL.s} emphasis />
          <Readout label="Kendall $\tau_b$" value={num(cur.k, 3)} color={COL.k} emphasis />
          <Callout tone={Math.abs(cur.s - ref.s) < 1e-9 && Math.abs(cur.k - ref.k) < 1e-9 ? 'good' : 'warn'}>
            <RichText
              text={
                !outlier && Math.abs(cur.s - ref.s) < 1e-9
                  ? g === 'id'
                    ? (en ? 'Without transformation, all three coefficients measure the same relationship and match their reference marks.' : 'Sin transformar: los tres coeficientes miden la misma relación y coinciden con sus marcas de referencia.')
                    : (en ? `Ranks have not changed: Spearman and Kendall remain at ${num(ref.s, 3)} and ${num(ref.k, 3)}. Pearson changed from ${num(ref.p, 3)} to ${num(cur.p, 3)}.` : `Los rangos no han cambiado: Spearman y Kendall siguen en ${num(ref.s, 3)} y ${num(ref.k, 3)}. Pearson ha pasado de ${num(ref.p, 3)} a ${num(cur.p, 3)}.`)
                  : (en ? `The outlier moves Pearson ${num(cur.p - ref.p, 3)}, Spearman ${num(cur.s - ref.s, 3)} and Kendall ${num(cur.k - ref.k, 3)} relative to the reference.` : `El atípico mueve Pearson ${num(cur.p - ref.p, 3)}, Spearman ${num(cur.s - ref.s, 3)} y Kendall ${num(cur.k - ref.k, 3)} respecto a la referencia.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <PlotTitle>
            <RichText text={en ? 'Data: $x$ versus transformed (standardized) $y$' : 'Datos: $x$ frente a $y$ transformada (tipificada)'} />
          </PlotTitle>
          <Plot x={[-1.4, 10.2]} y={[-4.4, 5]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 4, bottom: 4, top: 6, right: 8 }} ariaLabel={en ? 'Scatterplot with transformed vertical variable and least-squares line' : 'Diagrama de dispersión con la variable vertical transformada y la recta de mínimos cuadrados'}>
            <YAxis at={-0.25} ticks={[-3, -2, -1, 0, 1, 2, 3, 4]} format={(v) => num(v, 0)} grid />
            <XAxis at={-3.7} ticks={[0, 2, 4, 6, 8, 10]} format={(v) => num(v, 0)} grid top={5} />
            <Segment from={[0, line.a]} to={[10, line.a + 10 * line.b]} color={COL.p} width={2} dashed opacity={0.9} />
            {x.map((xi, i) => (
              <PointMark key={i} at={[xi, z[i]]} color={ROLE.data} r={narrow ? 3.6 : 4.2} />
            ))}
            {outlier && (
              <Draggable
                value={pt}
                onChange={setPt}
                constrain={(p) => [Math.min(10, Math.max(0, p[0])), Math.min(5, Math.max(-3.6, p[1]))]}
                color="var(--viz-8)"
                r={7}
                name={en ? 'outlier' : 'punto atípico'}
              />
            )}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <PlotTitle>
            <RichText text={en ? 'Ranks: what Spearman and Kendall see' : 'Rangos: lo que ven Spearman y Kendall'} />
          </PlotTitle>
          <Plot x={[0, xs.length + 1]} y={[0, xs.length + 1]} equal={false} height={plotH} grid="major" xStep={10} yStep={10} margin={{ left: 28, bottom: 22, top: 6, right: 8 }} ariaLabel={en ? 'Scatterplot of ranks' : 'Diagrama de dispersión de los rangos'}>
            {xs.map((_, i) => (
              <PointMark key={i} at={[rx[i], rz[i]]} color={outlier && i === N ? 'var(--viz-8)' : ROLE.data} r={narrow ? 3.6 : 4.2} />
            ))}
          </Plot>
        </div>
      </div>
      <PlotTitle>
        <RichText text={en ? 'Coefficients (dashed marks show untransformed values without an outlier)' : 'Coeficientes (la marca discontinua es el valor sin transformar y sin atípico)'} />
      </PlotTitle>
      <svg viewBox="0 0 330 112" width="100%" role="img" aria-label={en ? 'Pearson, Spearman and Kendall' : 'Pearson, Spearman y Kendall'} style={{ display: 'block', maxWidth: 440 }}>
        <line x1={150} x2={150} y1={8} y2={104} stroke="var(--viz-axis)" strokeWidth={1.25} />
        {bar('Pearson r', cur.p, ref.p, COL.p, 22)}
        {bar('Spearman ρ', cur.s, ref.s, COL.s, 56)}
        {bar('Kendall τ', cur.k, ref.k, COL.k, 90)}
      </svg>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: en ? 'data' : 'datos', color: ROLE.data, kind: 'dot' },
            { label: en ? 'least-squares line (Pearson)' : 'recta de mínimos cuadrados (Pearson)', color: COL.p, kind: 'dash' },
            ...(outlier ? [{ label: en ? 'outlier' : 'atípico', color: 'var(--viz-8)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
