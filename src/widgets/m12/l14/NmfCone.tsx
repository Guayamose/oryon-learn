import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Curve, Draggable, PointMark, Segmented, Toggle, Readout, Legend, RichText, Callout, Button, rng } from '@/widgets/kit';
import { fx, panelTitle, useNarrow } from './lib';

/*
  Interactivo 6 de m12-l14: por qué NMF no es única.
  Modelo explícito: filas de X en el símplex Δ = {x ∈ R³₊ : x₁ + x₂ + x₃ = 1}, generadas como mezclas convexas de tres
  átomos verdaderos con pesos de Dirichlet (rng del kit, semilla fija). Con las filas de H reescaladas a Δ, X = WH con
  W, H ≥ 0 equivale a que todos los puntos estén dentro del triángulo T = conv(h₁, h₂, h₃), y H ≥ 0 a que T ⊂ Δ.
  Coordenadas en el plano: e₁ → (0, 0), e₂ → (1, 0), e₃ → (1/2, √3/2).
*/

type V2 = [number, number];
type B3 = [number, number, number];
const S3 = 0.8660254;
const toXY = (b: B3): V2 => [Math.round((b[1] + 0.5 * b[2]) * 1e4) / 1e4, Math.round(S3 * b[2] * 1e4) / 1e4];
const toBary = (p: V2): B3 => {
  const c = p[1] / S3;
  const b = p[0] - 0.5 * c;
  return [1 - b - c, b, c];
};
/** Proyección aproximada a Δ: recorta coordenadas negativas y renormaliza. */
const clampBary = (p: V2): V2 => {
  const b = toBary(p).map((v) => Math.max(0, v)) as B3;
  const s = b[0] + b[1] + b[2] || 1;
  return toXY([b[0] / s, b[1] / s, b[2] / s]);
};

function dirichlet(g: ReturnType<typeof rng>, alpha: number): B3 {
  // gamma(alpha) por el método de Marsaglia y Tsang (alpha < 1 con el truco de potencia)
  const gamma = (a: number): number => {
    if (a < 1) return gamma(a + 1) * Math.pow(g.uniform() || 1e-12, 1 / a);
    const d = a - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    for (;;) {
      const x = g.normal();
      const v = (1 + c * x) ** 3;
      if (v <= 0) continue;
      const u = g.uniform();
      if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
  };
  const w = [gamma(alpha), gamma(alpha), gamma(alpha)];
  const s = w[0] + w[1] + w[2];
  return [w[0] / s, w[1] / s, w[2] / s];
}

const SCEN = {
  interior: {
    label: 'datos en el interior',
    atoms: [
      [0.72, 0.18, 0.1],
      [0.12, 0.76, 0.12],
      [0.14, 0.16, 0.7],
    ] as B3[],
    alpha: 1.2,
  },
  bordes: {
    label: 'datos hasta los bordes',
    atoms: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ] as B3[],
    alpha: 0.35,
  },
};
type Sc = keyof typeof SCEN;

function makeData(sc: Sc): V2[] {
  const g = rng(sc === 'interior' ? 14 : 41);
  const { atoms, alpha } = SCEN[sc];
  return Array.from({ length: 45 }, () => {
    const w = dirichlet(g, alpha);
    const b: B3 = [0, 1, 2].map((c) => w[0] * atoms[0][c] + w[1] * atoms[1][c] + w[2] * atoms[2][c]) as B3;
    return toXY(b);
  });
}

/** Coordenadas baricéntricas de p respecto al triángulo (a, b, c). */
function bary(p: V2, a: V2, b: V2, c: V2): B3 {
  const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  if (Math.abs(det) < 1e-12) return [NaN, NaN, NaN];
  const l1 = ((b[1] - c[1]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[1])) / det;
  const l2 = ((c[1] - a[1]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[1])) / det;
  return [l1, l2, 1 - l1 - l2];
}
/** Distancia de p al segmento ab. */
function segDist(p: V2, a: V2, b: V2) {
  const d: V2 = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1)));
  return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]);
}

const INIT: Record<Sc, V2[]> = {
  interior: SCEN.interior.atoms.map(toXY),
  bordes: [toXY([0.8, 0.1, 0.1]), toXY([0.1, 0.8, 0.1]), toXY([0.1, 0.1, 0.8])],
};
const ALT: V2[] = [toXY([0.86, 0.14, 0]), toXY([0, 0.9, 0.1]), toXY([0.08, 0, 0.92])];

export default function NmfCone({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [sc, setSc] = useState<Sc>('interior');
  const [T, setT] = useState<V2[]>(INIT.interior);
  const [showTrue, setShowTrue] = useState(true);
  const narrow = useNarrow();
  const data = useMemo(() => makeData(sc), [sc]);

  const outside = data.filter((p) => bary(p, T[0], T[1], T[2]).some((v) => !(v >= -1e-9)));
  const err = outside.reduce((s, p) => s + Math.min(segDist(p, T[0], T[1]), segDist(p, T[1], T[2]), segDist(p, T[2], T[0])) ** 2, 0);
  const exact = outside.length === 0;
  const trueT = SCEN[sc].atoms.map(toXY);
  const setV = (i: number) => (p: V2) => setT((old) => old.map((v, j) => (j === i ? clampBary(p) : v)));
  const hRows = T.map((v) => toBary(v).map((x) => Math.max(0, x)));

  return (
    <Widget locale={locale}
      onReset={() => {
        setSc('interior');
        setT(INIT.interior);
        setShowTrue(true);
      }}
      hint={en ? "Drag the three vertices. Any triangle that contains every point and fits inside Δ is an exact factorization. Try “Another solution”, then switch to “Data reaching the edges”." : "Arrastra los tres vértices: cualquier triángulo que contenga todos los puntos y quepa en Δ es una factorización exacta. Prueba «otra solución». Después pasa a «datos hasta los bordes»."}
      controls={
        <>
          <Segmented
            label={en ? "Data" : "Datos"}
            value={sc}
            options={(Object.keys(SCEN) as Sc[]).map((k) => ({ value: k, label: en ? (k === 'interior' ? 'Interior data' : 'Data reaching the edges') : SCEN[k].label }))}
            onChange={(v) => {
              setSc(v);
              setT(INIT[v]);
            }}
          />
          <Toggle label={en ? "Show the true atoms" : "Mostrar los átomos verdaderos"} checked={showTrue} onChange={setShowTrue} />
          <Button onClick={() => setT(ALT)}>{en ? 'Another solution' : 'Otra solución'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Points outside the triangle" : "Puntos fuera del triángulo"} value={(en ? `${outside.length} of ${data.length}` : `${outside.length} de ${data.length}`)} color={exact ? 'var(--viz-3)' : 'var(--viz-8)'} emphasis />
          <Readout label={en ? "Total squared distance from outside points to the triangle" : "Distancia² total de los de fuera al triángulo"} value={fx(err, 4)} />
          {hRows.map((h, i) => (
            <Readout key={i} label={(en ? `Row ${i + 1} of $\\mathbf{H}$` : `Fila ${i + 1} de $\\mathbf{H}$`)} value={`(${h.map((v) => fx(v, 2)).join(', ')})`} />
          ))}
          <Callout tone={exact ? 'good' : 'warn'}>
            <RichText text={exact ? (en ? "Exact factorization: $\\mathbf{X} = \\mathbf{W}\\mathbf{H}$ with $\\mathbf{W}, \\mathbf{H} \\ge 0$ (the rows of $\\mathbf{W}$ are each point's barycentric coordinates)." : 'Factorización exacta: $\\mathbf{X} = \\mathbf{W}\\mathbf{H}$ con $\\mathbf{W}, \\mathbf{H} \\ge 0$ (las filas de $\\mathbf{W}$ son las coordenadas baricéntricas de cada punto).') : (en ? "An outside point would need a negative weight, so these atoms cannot give an exact nonnegative factorization." : 'Algún punto queda fuera: necesitaría un peso negativo, así que con estos átomos no hay factorización no negativa exacta.')} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Simplex $\\Delta$ (gray triangle), data points, and the triangle of draggable atoms $\\mathbf{h}_1, \\mathbf{h}_2, \\mathbf{h}_3$" : "El símplex $\\Delta$ (triángulo gris), los datos (puntos) y el triángulo de los átomos $\\mathbf{h}_1, \\mathbf{h}_2, \\mathbf{h}_3$ (arrastrables)"} />
      </div>
      <Plot x={[-0.08, 1.08]} y={[-0.09, 0.95]} height={narrow ? 300 : 360} axes={false} grid={false} ticks={false}>
        <Polygon points={[toXY([1, 0, 0]), toXY([0, 1, 0]), toXY([0, 0, 1])]} fill="var(--ink-3)" fillOpacity={0.08} stroke="var(--ink-3)" width={1.5} />
        {showTrue && <Curve points={[...trueT, trueT[0]]} color="var(--ink-2)" width={1.5} dashed />}
        <Polygon points={T} fill={exact ? 'var(--viz-3)' : 'var(--viz-8)'} fillOpacity={0.12} stroke={exact ? 'var(--viz-3)' : 'var(--viz-8)'} width={2} />
        {data.map((p, i) => {
          const out = outside.includes(p);
          return <PointMark key={i} at={p} r={out ? 4.5 : 3.2} color={out ? 'var(--viz-8)' : 'var(--viz-1)'} />;
        })}
        <PointMark at={toXY([1, 0, 0])} r={0.01} color="var(--ink-3)" label="\mathbf{e}_1" labelOffset={[-14, 14]} />
        <PointMark at={toXY([0, 1, 0])} r={0.01} color="var(--ink-3)" label="\mathbf{e}_2" labelOffset={[8, 14]} />
        <PointMark at={toXY([0, 0, 1])} r={0.01} color="var(--ink-3)" label="\mathbf{e}_3" labelOffset={[10, -6]} />
        {T.map((v, i) => (
          <Draggable key={i} value={v} onChange={setV(i)} color="var(--viz-5)" label={`h${'₁₂₃'[i]}`} name={(en ? `atom h${i + 1}` : `átomo h${i + 1}`)} />
        ))}
      </Plot>
      <Legend
        items={[
          { label: (en ? "data" : 'datos'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "triangle of atoms (draggable)" : 'triángulo de los átomos (arrastrable)'), color: 'var(--viz-5)', kind: 'dot' },
          ...(showTrue ? [{ label: (en ? "atoms used to generate the data" : 'átomos con los que se generaron los datos'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
        ]}
      />
    </Widget>
  );
}
