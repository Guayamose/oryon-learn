import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, fitScales, fitScalesFree, ramp, GROUP_COLORS } from './lib';
import { sqDists, knn, components, pcaEmbed, isomapEmbed, lleEmbed, laplacianEigenmap, diffusionFit, diffusionCoords, ranks, trustCont } from './core';
import { swissRoll, sCurve, moons, sphere, digits, type Dataset } from './data';

/*
  Interactivo 6 de m12-l16: banco de incrustaciones.
  Pregunta: ¿qué método conserva qué estructura, y cómo lo mide un número en lugar de una impresión?
  Modelo explícito: cinco conjuntos (Swiss roll de una vuelta, S, lunas y esfera con 260 puntos generados con semilla;
  250 dígitos de load_digits) y cinco métodos a 2 dimensiones, todos implementados en core.ts: PCA; Isomap (grafo de k vecinos,
  Dijkstra y MDS clásico); LLE (reg = 10⁻³ · tr C); mapas propios del Laplaciano (k vecinos, pesos binarios, L y = λ D y);
  diffusion maps (núcleo gaussiano con ε = mediana de la distancia al cuadrado al k-ésimo vecino, α = 1, t = 1).
  La calidad se mide con trustworthiness T(10) y continuidad C(10) de Venna y Kaski frente a los datos originales.
*/

type DS = 'roll' | 's' | 'moons' | 'sphere' | 'digits';
const DS_OPTS: { value: DS; label: string }[] = [
  { value: 'roll', label: 'Swiss roll' },
  { value: 's', label: 'S' },
  { value: 'moons', label: 'Lunas' },
  { value: 'sphere', label: 'Esfera' },
  { value: 'digits', label: 'Dígitos' },
];
const METHODS = ['PCA', 'Isomap', 'LLE', 'Mapas propios', 'Diffusion maps'] as const;
const KQ = 10;

const dsCache = new Map<DS, { D: Dataset; D2: Float64Array; RX: Int32Array; RC: Int32Array | null }>();
function getDs(ds: DS) {
  let e = dsCache.get(ds);
  if (!e) {
    const D = ds === 'roll' ? swissRoll(260) : ds === 's' ? sCurve(260) : ds === 'moons' ? moons(260) : ds === 'sphere' ? sphere(260) : digits();
    const D2 = sqDists(D.X);
    e = { D, D2, RX: ranks(D2, D.X.length), RC: D.chart ? ranks(sqDists(D.chart), D.X.length) : null };
    dsCache.set(ds, e);
  }
  return e;
}

interface Result {
  Y: number[][] | null;
  T: number;
  C: number;
  /** frente a las coordenadas verdaderas, si existen */
  Tc: number;
  Cc: number;
}
const resCache = new Map<string, { res: Result[]; comps: number }>();

function run(ds: DS, k: number) {
  const key = `${ds}-${k}`;
  const hit = resCache.get(key);
  if (hit) return hit;
  const { D, D2, RX, RC } = getDs(ds);
  const X = D.X;
  const n = X.length;
  const nb = knn(D2, n, k);
  const comps = components(nb).count;
  const kd = nb.map((row, i) => D2[i * n + row[k - 1]]).sort((a, b) => a - b);
  const eps = kd[Math.floor(n / 2)];
  const Ys: (number[][] | null)[] = [
    pcaEmbed(X, 2),
    isomapEmbed(D2, nb, 2),
    lleEmbed(X, k, 1e-3, 2, D2),
    laplacianEigenmap(nb, 2).Y,
    diffusionCoords(diffusionFit(X, eps, 1, 3, D2), 1, 2),
  ];
  const res = Ys.map((Y) => {
    if (!Y || Y.some((p) => !isFinite(p[0]) || !isFinite(p[1]))) return { Y: null, T: NaN, C: NaN, Tc: NaN, Cc: NaN };
    const RY = ranks(sqDists(Y), n);
    const q = trustCont(RX, RY, n, KQ);
    const qc = RC ? trustCont(RC, RY, n, KQ) : { T: NaN, C: NaN };
    return { Y, T: q.T, C: q.C, Tc: qc.T, Cc: qc.C };
  });
  const out = { res, comps };
  resCache.set(key, out);
  return out;
}

export default function EmbeddingBench({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [ds, setDs] = useState<DS>('roll');
  const [k, setK] = useState(10);
  const [truth, setTruth] = useState(false);
  const dk = useDeferredValue(k);
  const dds = useDeferredValue(ds);
  const { D } = getDs(dds);
  const { res, comps } = useMemo(() => run(dds, dk), [dds, dk]);

  const W = Math.max(260, w);
  const cols = narrow ? 2 : 3;
  const gap = 8;
  const Wp = Math.floor((W - (cols - 1) * gap) / cols);
  const Hp = Math.round(Wp * 0.82);

  const cmin = Math.min(...D.color);
  const cmax = Math.max(...D.color);
  const fill = (i: number) => (D.classes ? GROUP_COLORS[D.color[i] % GROUP_COLORS.length] : ramp((D.color[i] - cmin) / (cmax - cmin || 1)));
  const rPt = narrow ? 1.8 : 2.4;

  const useTruth = truth && !!D.chart;
  const TT = (r: Result) => (useTruth ? r.Tc : r.T);
  const CC = (r: Result) => (useTruth ? r.Cc : r.C);
  const bestT = Math.max(...res.map((r) => (isFinite(TT(r)) ? TT(r) : -1)));
  const bestC = Math.max(...res.map((r) => (isFinite(CC(r)) ? CC(r) : -1)));

  const dataPanel = (() => {
    if (dds === 'digits') {
      const cell = Math.floor(Math.min(Wp, Hp - 4) / 5);
      const px = cell / 9;
      return (
        <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Some digits from the dataset" : "Algunos dígitos del conjunto"} style={{ display: 'block', maxWidth: '100%' }}>
          {Array.from({ length: 25 }, (_, a) => {
            const x = D.X[a * 10];
            const ox = (Wp - 5 * cell) / 2 + (a % 5) * cell;
            const oy = Math.floor(a / 5) * cell + 2;
            return x.map((v, c) =>
              v > 0 ? <rect key={`${a}-${c}`} x={Math.round((ox + (c % 8) * px) * 100) / 100} y={Math.round((oy + Math.floor(c / 8) * px) * 100) / 100} width={Math.round(px * 100) / 100} height={Math.round(px * 100) / 100} fill="var(--ink)" opacity={Math.round((v / 16) * 100) / 100} /> : null,
            );
          })}
        </svg>
      );
    }
    const { sx, sy } = fitScales(D.view, Wp, Hp, 10);
    return (
      <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Original data" : "Datos originales"} style={{ display: 'block', maxWidth: '100%' }}>
        {D.view.map((p, i) => (
          <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={rPt} fill={fill(i)} opacity={0.85} />
        ))}
      </svg>
    );
  })();

  const panels = res.map((r, m) => {
    let body;
    if (!r.Y) {
      body = (
        <div style={{ height: Hp, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: '0.8rem', color: 'var(--ink-3)', border: '1px dashed var(--viz-grid)', padding: '0 0.5rem' }}>
          Grafo desconexo: las distancias geodésicas entre componentes son infinitas.
        </div>
      );
    } else {
      // PCA e Isomap son métricos: misma escala en los dos ejes; los espectrales locales, escala libre
      const { sx, sy } = m <= 1 ? fitScales(r.Y, Wp, Hp, 10) : fitScalesFree(r.Y, Wp, Hp, 10);
      body = (
        <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={`${en ? "Embedding of" : "Incrustación de"} ${METHODS[m]}`} style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={0.5} y={0.5} width={Wp - 1} height={Hp - 1} fill="none" stroke="var(--viz-grid)" />
          {r.Y.map((p, i) => (
            <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={rPt} fill={fill(i)} opacity={0.85} />
          ))}
        </svg>
      );
    }
    const tStr = isFinite(TT(r)) ? num(TT(r), 3) : (en ? 'undefined' : 'no definida');
    const cStr = isFinite(CC(r)) ? num(CC(r), 3) : (en ? 'undefined' : 'no definida');
    return (
      <div key={m} style={{ minWidth: 0 }}>
        <div style={{ ...panelTitle, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0 0.4rem' }}>
          <span>{METHODS[m]}</span>
          <span style={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ color: TT(r) === bestT ? 'var(--viz-6)' : undefined }}>T {tStr}</span> · <span style={{ color: CC(r) === bestC ? 'var(--viz-6)' : undefined }}>C {cStr}</span>
          </span>
        </div>
        {body}
      </div>
    );
  });

  const notes: Record<DS, string> = {
    roll: 'PCA solo proyecta: ve la espiral, pero no la desenrolla. Isomap despliega el rectángulo, y LLE casi, con la curvatura típica de su normalización. Los mapas propios y diffusion maps dibujan una herradura: su segunda coordenada es el segundo armónico del largo, no la altura, como en la tira. Frente a las coordenadas verdaderas, Isomap y LLE quedan cerca de $T = 1$ y la herradura algo por debajo. Sube $k$ hasta 20: aparecen atajos entre capas. Con $k$ muy pequeño, el grafo se parte.',
    s: 'La S es aún más alargada que el Swiss roll (largo $3\\pi$ frente a altura 2): los métodos espectrales locales vuelven a dar la herradura, mientras Isomap la despliega. Compara las dos referencias de T y C.',
    moons: 'En el plano, T y C frente a los datos premian a PCA, que solo gira la nube. Lo interesante es el grafo: baja $k$ hasta que se parta. Isomap deja de estar definido y los métodos espectrales gastan sus coordenadas en separar componentes.',
    sphere: 'Una esfera no cabe en el plano sin romperse. El primer autoespacio no trivial de su Laplaciano tiene dimensión 3 (las funciones $x$, $y$, $z$), y dos de sus autovectores dan una proyección que pliega un hemisferio sobre el otro.',
    digits: 'En los dígitos (64 dimensiones) no hay variedad conocida ni coordenadas verdaderas: solo puedes comparar T y C frente a los datos, y el mejor método cambia con $k$.',
  };
  const notesEn: Record<DS, string> = { roll: 'PCA only projects: it sees the spiral but does not unroll it. Isomap unfolds the rectangle and LLE nearly does, with its characteristic normalization curvature. Eigenmaps and diffusion maps form a horseshoe: their second coordinate is the second length harmonic, not height. Against true coordinates, Isomap and LLE approach T = 1 while the horseshoe is lower. Increase k to 20 for shortcuts; with very small k the graph disconnects.', s: 'The S is more elongated than the Swiss roll (length 3π versus height 2): local spectral methods again form a horseshoe while Isomap unfolds it. Compare both T and C references.', moons: 'In the plane, T and C against the data favor PCA, which merely rotates the cloud. Lower k until the graph disconnects: Isomap becomes undefined and spectral methods use coordinates to separate components.', sphere: 'A sphere cannot fit into a plane without tearing. Its first nontrivial Laplacian eigenspace is three-dimensional (x, y, z); two eigenvectors project one hemisphere over the other.', digits: 'For 64-dimensional digits there is no known manifold or true coordinates: compare T and C against the data; the best method changes with k.' };
  const warn = comps > 1 ? `${en ? "The" : "El grafo de"} ${dk} ${en ? "neighbor graph has" : "vecinos tiene"} ${comps} ${en ? "connected components" : "componentes conexas"}.` : '';

  return (
    <Widget
      onReset={() => {
        setDs('roll');
        setK(10);
        setTruth(false);
      }}
      hint={en ? "Change dataset and adjust k. T and C use 10 neighbors; green marks the best in each column." : "Cambia de conjunto y mueve k. T y C se miden con 10 vecinos; en verde, el mejor de cada columna."}
      controls={
        <>
          <Segmented label={en ? "Data" : "Datos"} value={ds} options={en ? DS_OPTS.map((v) => ({ ...v, label: v.value === 'moons' ? 'Moons' : v.value === 'sphere' ? 'Sphere' : v.value === 'digits' ? 'Digits' : v.label })) : DS_OPTS} onChange={setDs} />
          <Slider label={en ? "Graph neighbors $k$" : "Vecinos $k$ del grafo"} value={k} min={3} max={20} step={1} onChange={setK} format={(v) => String(v)} />
          <Toggle label={en ? "Measure against true coordinates (Swiss roll and S)" : "Medir frente a las coordenadas verdaderas (Swiss roll y S)"} checked={truth} onChange={setTruth} disabled={!D.chart} />
        </>
      }
      readouts={
        <Callout tone={comps > 1 ? 'warn' : 'info'}>
          <RichText text={`${warn ? warn + ' ' : ''}${en ? notesEn[dds] : notes[dds]}`} />
        </Callout>
      }
      layout="bottom"
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap, opacity: dk !== k || dds !== ds ? 0.6 : 1 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>Datos{dds === 'digits' ? ' (25 de 250)' : ''}</div>
          {dataPanel}
        </div>
        {panels}
      </div>
      <Legend
        items={
          D.classes
            ? dds === 'moons'
              ? [
                  { label: (en ? 'moon 1' : 'luna 1'), color: GROUP_COLORS[0], kind: 'dot' },
                  { label: (en ? 'moon 2' : 'luna 2'), color: GROUP_COLORS[1], kind: 'dot' },
                ]
              : Array.from({ length: 10 }, (_, c) => ({ label: String(c), color: GROUP_COLORS[c], kind: 'dot' as const }))
            : [
                { label: dds === 'sphere' ? 'z = −1' : (en ? 'parameter start' : 'inicio del parámetro'), color: 'var(--viz-7)', kind: 'dot' },
                { label: (en ? 'middle' : 'medio'), color: 'var(--viz-3)', kind: 'dot' },
                { label: dds === 'sphere' ? 'z = 1' : (en ? 'end' : 'final'), color: 'var(--viz-4)', kind: 'dot' },
              ]
        }
      />
    </Widget>
  );
}
