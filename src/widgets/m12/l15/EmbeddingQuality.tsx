import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, num, useNarrow, useWidth, r2 } from '@/widgets/kit';
import { ChartFrame, pathOf, useChart } from './chart';
import { ROLL_LENGTH, descEig, distCorr, distMat, fitBox, getIsomap, getRoll, kernelPca, neighborOrder, qualityCurves, rankFromOrder, type Pt, type QualityCurves } from './lib';

/*
  Interactivo 6 de m12-l15: medir la calidad de una incrustación.
  Datos: el mismo Swiss roll de 600 puntos que el interactivo de Isomap (malla 50 x 12 con jitter, semilla 3, sin agujero).
  Seis incrustaciones en 2D calculadas aquí: la hoja real (s, h), PCA (= MDS clásico con distancias euclídeas), kernel PCA gaussiano
  con gamma = 0.01, e Isomap con k = 10, 14 y 20. Vecindades de referencia: las del espacio de 3 dimensiones.
  Trustworthiness T(K), continuidad C(K) y fracción de K vecinos conservados, para K = 1..60 (el máximo admisible es K < n/2).
  La «correlación con la hoja» es la de Pearson entre las distancias por pares de la incrustación y las de la hoja real.
*/

type Method = 'ref' | 'pca' | 'kpca' | 'iso10' | 'iso14' | 'iso20';
const METHODS: { id: Method; name: string; short: string; color: string }[] = [
  { id: 'ref', name: 'Hoja real (referencia)', short: 'Hoja real', color: 'var(--ink-2)' },
  { id: 'pca', name: 'PCA', short: 'PCA', color: 'var(--viz-2)' },
  { id: 'kpca', name: 'Kernel PCA gaussiano', short: 'kPCA', color: 'var(--viz-7)' },
  { id: 'iso10', name: 'Isomap, k = 10', short: 'Isomap 10', color: 'var(--viz-1)' },
  { id: 'iso14', name: 'Isomap, k = 14', short: 'Isomap 14', color: 'var(--viz-5)' },
  { id: 'iso20', name: 'Isomap, k = 20', short: 'Isomap 20', color: 'var(--viz-3)' },
];
const KMAX = 60;

interface Res {
  Z: Pt[];
  ord: Int32Array;
  rk: Int32Array;
  q: QualityCurves;
  corrS: number;
}
interface Base {
  ordX: Int32Array;
  rkX: Int32Array;
  DS: Float64Array;
  n: number;
}
let BASE: Base | null = null;
const RES = new Map<Method, Res>();

function base(): Base {
  if (BASE) return BASE;
  const roll = getRoll(false);
  const n = roll.X.length;
  const ordX = neighborOrder(distMat(roll.X), n);
  BASE = { ordX, rkX: rankFromOrder(ordX, n), DS: distMat(roll.S), n };
  return BASE;
}

function embedding(m: Method): Pt[] {
  const roll = getRoll(false);
  const X = roll.X;
  const n = X.length;
  if (m === 'ref') return roll.S.map((s) => [s[0], s[1]] as Pt);
  if (m === 'pca') {
    const mu = [0, 0, 0];
    X.forEach((p) => p.forEach((v, c) => (mu[c] += v / n)));
    const C = new Float64Array(9);
    X.forEach((p) => {
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a * 3 + b] += ((p[a] - mu[a]) * (p[b] - mu[b])) / n;
    });
    const e = descEig(C, 3);
    return X.map((p) => [0, 1].map((j) => (p[0] - mu[0]) * e.vecs[j][0] + (p[1] - mu[1]) * e.vecs[j][1] + (p[2] - mu[2]) * e.vecs[j][2]) as Pt);
  }
  if (m === 'kpca') {
    const f = kernelPca(X, 0.01, true, 2);
    return Array.from({ length: n }, (_, i) => [f.scores[0][i], f.scores[1][i]] as Pt);
  }
  const k = m === 'iso10' ? 10 : m === 'iso14' ? 14 : 20;
  return getIsomap(false, k).Y.map((p) => [p[0], p[1]] as Pt);
}

function compute(m: Method): Res {
  const hit = RES.get(m);
  if (hit) return hit;
  const b = base();
  const Z = embedding(m);
  const DZ = distMat(Z);
  const ord = neighborOrder(DZ, b.n);
  const rk = rankFromOrder(ord, b.n);
  const res = { Z, ord, rk, q: qualityCurves(b.ordX, b.rkX, ord, rk, b.n, KMAX), corrS: distCorr(b.DS, DZ, b.n) };
  RES.set(m, res);
  return res;
}

const ramp = (u: number) => `color-mix(in srgb, var(--viz-5) ${Math.round(u * 100)}%, var(--viz-1))`;
type Metric = 'trust' | 'cont' | 'keep';

export default function EmbeddingQuality({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const methodName = (name: string) => en ? name.replace('Hoja real (referencia)', 'True sheet (reference)').replace('Hoja real', 'True sheet').replace('gaussiano', 'Gaussian') : name;
  const [sel, setSel] = useState<Method>('pca');
  const [K, setK] = useState(10);
  const [pt, setPt] = useState(300);
  const [metric, setMetric] = useState<Metric>('trust');
  const [ready, setReady] = useState(RES.size);
  const narrow = useNarrow();
  const [bRef, bW] = useWidth<HTMLDivElement>(420, 240);
  const roll = getRoll(false);

  useEffect(() => {
    let alive = true;
    const run = (i: number) => {
      if (!alive || i >= METHODS.length) return;
      compute(METHODS[i].id);
      setReady(RES.size);
      setTimeout(() => run(i + 1), 0);
    };
    const id = setTimeout(() => run(0), 30);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, []);

  const has = (m: Method) => RES.has(m);
  const cur = has(sel) ? (RES.get(sel) as Res) : null;
  const b = cur ? base() : (null as unknown as Base);

  const H = r2(Math.min(narrow ? 250 : 300, Math.max(190, bW * 0.62)));
  const fb = useMemo(() => (cur ? fitBox(cur.Z, bW, H, 16) : null), [cur, bW, H]);

  const sets = useMemo(() => {
    if (!cur) return null;
    const nx = new Set<number>();
    const nz = new Set<number>();
    for (let r = 1; r <= K; r++) {
      nx.add(b.ordX[pt * b.n + r]);
      nz.add(cur.ord[pt * b.n + r]);
    }
    return { nx, nz };
  }, [cur, K, pt, b]);

  const intr = sets ? [...sets.nz].filter((v) => !sets.nx.has(v)).length : 0;

  const yDom: [number, number] = metric === 'keep' ? [0, 1.02] : [0.8, 1.005];
  const cQ = useChart([1, KMAX], yDom, narrow ? 230 : 260, { l: 44, r: 10, t: 10, b: 26 });
  const val = (r: Res) => (metric === 'trust' ? r.q.trust : metric === 'cont' ? r.q.cont : r.q.keep);
  const k0 = K - 1;

  const nm = METHODS.find((m) => m.id === sel) as (typeof METHODS)[number];
  const msg = !cur
    ? (en ? 'Computing embeddings in your browser...' : 'Calculando las incrustaciones en tu navegador...')
    : sel === 'ref'
      ? (en ? 'The true sheet is the ceiling: 3D neighborhoods are those of the sheet, and all three metrics are near 1 for small $K$.' : 'La hoja real es el techo: las vecindades de 3 dimensiones son las de la hoja, y las tres medidas valen casi 1 para $K$ pequeños.')
      : cur.q.trust[k0] < cur.q.cont[k0] - 0.03
        ? (en ? 'Here $T < C$: the embedding creates more false neighbors (distant points appearing together) than broken neighborhoods. Flattening causes this when layers overlap.' : 'Aquí $T < C$: la incrustación crea vecinos falsos (puntos lejanos en el espacio que aparecen juntos) más de lo que rompe vecindades. Es lo que hace un aplastamiento: capas distintas se solapan.')
        : cur.q.keep[k0] > 0.85
          ? (en ? 'Neighborhoods are preserved: most of each point’s $K$ neighbors remain neighbors in the embedding.' : 'Las vecindades se conservan: la mayoría de los $K$ vecinos de cada punto lo siguen siendo en la incrustación.')
          : (en ? 'Many of each point’s $K$ neighbors cease to be neighbors in the embedding; compare the three metrics to distinguish false neighbors from broken neighborhoods.' : 'Muchos de los $K$ vecinos de cada punto dejan de serlo en la incrustación; compara las tres medidas para ver si es por vecinos falsos o por vecindades rotas.');

  return (
    <Widget
      onReset={() => {
        setSel('pca');
        setK(10);
        setPt(300);
        setMetric('trust');
      }}
      hint={en ? "Choose an embedding (buttons above), adjust $K$ and inspect the curves. The plot shows the magenta point, its true $K$ neighbors (rings), and false neighbors (red)." : "Elige una incrustación (botones de arriba), mueve $K$ y mira las curvas. En el dibujo, el punto magenta, sus $K$ vecinos reales (aros) y los falsos vecinos (rojo)."}
      controls={
        <>
          <Slider label={en ? "Neighborhood size $K$" : "Tamaño de la vecindad $K$"} value={K} min={1} max={KMAX} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label={en ? "Point whose neighborhood is shown" : "Punto cuya vecindad se dibuja"} value={pt} min={0} max={roll.X.length - 1} step={1} onChange={setPt} format={(v) => String(v)} color="var(--viz-5)" />
          <Segmented
            label={en ? "Curve metric" : "Medida en la curva"}
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'trust', label: 'T(K)' },
              { value: 'cont', label: 'C(K)' },
              { value: 'keep', label: (en ? 'Neighbors' : 'Vecinos') },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={`Trustworthiness $T(${K})$`} value={cur ? num(cur.q.trust[k0], 3) : '...'} emphasis />
          <Readout label={`${en ? "Continuity" : "Continuidad"} $C(${K})$`} value={cur ? num(cur.q.cont[k0], 3) : '...'} />
          <Readout label={`${en ? "Fraction of" : "Fracción de"} ${K} ${en ? "neighbors preserved" : "vecinos conservados"}`} value={cur ? num(cur.q.keep[k0], 3) : '...'} />
          <Readout label={en ? "Distance correlation with the true sheet" : "Correlación de distancias con la hoja real"} value={cur ? num(cur.corrS, 3) : '...'} />
          <Readout label={`${en ? "False neighbors of point" : "Vecinos falsos del punto"} ${pt}`} value={cur ? `${intr} ${en ? "of" : "de"} ${K}` : '...'} />
          <Callout tone={cur && cur.q.keep[k0] > 0.85 ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div role="group" aria-label={en ? "Embedding" : "Incrustación"} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(5.6rem, 1fr))', gap: '0.4rem', marginBottom: '0.7rem' }}>
          {METHODS.map((m) => {
            const r = has(m.id) ? (RES.get(m.id) as Res) : null;
            const f = r ? fitBox(r.Z, 100, 52, 5) : null;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSel(m.id)}
                aria-pressed={sel === m.id}
                style={{
                  minWidth: 0,
                  padding: '0.3rem',
                  cursor: 'pointer',
                  borderRadius: 8,
                  background: 'var(--viz-surface)',
                  borderWidth: 2,
                  borderStyle: 'solid',
                  borderColor: sel === m.id ? m.color : 'var(--viz-grid)',
                  color: 'var(--ink)',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                }}
              >
                <svg viewBox="0 0 100 52" width="100%" height={52} aria-hidden="true" style={{ display: 'block' }}>
                  {r && f && r.Z.map((p, i) => <circle key={i} cx={f.sx(p[0])} cy={f.sy(p[1])} r={1.3} fill={ramp(roll.S[i][0] / ROLL_LENGTH)} />)}
                </svg>
                {methodName(m.short)}
              </button>
            );
          })}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={panel}>{`${methodName(nm.name)}: ${en ? "neighborhood of point" : "vecindad del punto"} ${pt} (K = ${K})`}</div>
            <div ref={bRef} style={{ minWidth: 0 }}>
              <svg viewBox={`0 0 ${bW} ${H}`} width={bW} height={H} role="img" aria-label={en ? "Selected embedding with a point’s neighborhood" : "Incrustación seleccionada con la vecindad de un punto"} style={{ display: 'block', maxWidth: '100%' }}>
                {cur && fb && sets && (
                  <>
                    {cur.Z.map((p, i) => (
                      <circle key={i} cx={fb.sx(p[0])} cy={fb.sy(p[1])} r={2.4} fill={ramp(roll.S[i][0] / ROLL_LENGTH)} fillOpacity={0.45} />
                    ))}
                    {[...sets.nx].map((v) => (
                      <circle key={`x${v}`} cx={fb.sx(cur.Z[v][0])} cy={fb.sy(cur.Z[v][1])} r={5.2} fill="none" stroke="var(--ink)" strokeWidth={1.6} />
                    ))}
                    {[...sets.nz]
                      .filter((v) => !sets.nx.has(v))
                      .map((v) => (
                        <circle key={`z${v}`} cx={fb.sx(cur.Z[v][0])} cy={fb.sy(cur.Z[v][1])} r={3.6} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1} />
                      ))}
                    <circle cx={fb.sx(cur.Z[pt][0])} cy={fb.sy(cur.Z[pt][1])} r={6} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.6} />
                    {/* los vecinos falsos, otra vez encima: en un aplastamiento caen justo sobre el punto elegido */}
                    {[...sets.nz]
                      .filter((v) => !sets.nx.has(v))
                      .map((v) => (
                        <circle key={`zz${v}`} cx={fb.sx(cur.Z[v][0])} cy={fb.sy(cur.Z[v][1])} r={2.6} fill="var(--viz-8)" />
                      ))}
                    <circle cx={fb.sx(cur.Z[pt][0])} cy={fb.sy(cur.Z[pt][1])} r={8.5} fill="none" stroke="var(--viz-5)" strokeWidth={2} />
                  </>
                )}
              </svg>
            </div>
            <Legend
              items={[
                { label: (en ? 'selected point' : 'punto elegido'), color: 'var(--viz-5)', kind: 'dot' },
                { label: (en ? 'its true K neighbors in R³ (ring)' : 'sus K vecinos reales en R³ (aro)'), color: 'var(--ink)', kind: 'dot' },
                { label: (en ? 'false neighbor: close in embedding, far in R³' : 'vecino falso: cerca en la incrustación, lejos en R³'), color: 'var(--viz-8)', kind: 'dot' },
              ]}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={panel}>{metric === 'trust' ? 'Trustworthiness T(K) de cada incrustación' : metric === 'cont' ? 'Continuidad C(K) de cada incrustación' : 'Fracción de K vecinos conservados'}</div>
            <ChartFrame c={cQ} xTicks={[1, 10, 20, 30, 40, 50, 60]} xLabel="K" ariaLabel={en ? "Quality metrics versus neighborhood size" : "Medidas de calidad frente al tamaño de la vecindad"}>
              {METHODS.map((m) => {
                const r = has(m.id) ? (RES.get(m.id) as Res) : null;
                if (!r) return null;
                const on = m.id === sel;
                return <path key={m.id} d={pathOf(val(r).map((v, i) => [i + 1, Math.max(v, yDom[0] - 0.01)] as [number, number]), cQ.sx, cQ.sy)} fill="none" stroke={m.color} strokeWidth={on ? 3 : 1.5} strokeOpacity={on ? 1 : 0.55} strokeDasharray={m.id === 'ref' ? '5 3' : undefined} />;
              })}
              <line x1={cQ.sx(K)} x2={cQ.sx(K)} y1={cQ.sy(yDom[0])} y2={cQ.sy(yDom[1])} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
            </ChartFrame>
            <Legend items={METHODS.map((m) => ({ label: methodName(m.short), color: m.color, kind: m.id === 'ref' ? ('dash' as const) : ('line' as const) }))} />
          </div>
        </div>
        {ready < METHODS.length && (
          <div style={{ ...panel, fontWeight: 400, marginTop: '0.4rem' }}>{`Incrustaciones calculadas: ${ready} de ${METHODS.length}`}</div>
        )}
      </div>
    </Widget>
  );
}

const panel = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.1rem 0 0.25rem 0.25rem', lineHeight: 1.35 } as const;
