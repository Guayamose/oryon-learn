import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Select, Segmented, Slider, Button, Readout, Callout, RichText, Legend, rng } from '@/widgets/kit';
import { useWidth, useNarrow, num, r2, Frame, linearTicks, panelTitle, CL, type Scale } from './lib';
import { blobs, rings, moons, preprocess, bestOf, inertiaOf, update, ari, type Dataset, type Prep } from './core';

/*
  Interactivo 3 de m12-l02: ¿qué supuesto se rompe?
  Pregunta: ¿cuándo recupera k-means los grupos que el ojo ve, y qué falla cuando no lo hace?
  Modelo explícito: siete conjuntos 2D generados con semilla fija (gaussianas, gaussianas alargadas por una matriz lineal, anillos, lunas...).
  Se ejecuta k-means con 20 siembras k-means++ (se queda la de menor inercia) sobre los datos tal como llegan tras el preprocesado elegido.
  La lectura clave es la comparación entre la inercia que encuentra k-means y la de la partición verdadera: si la verdadera es peor,
  el fallo es del objetivo y no del optimizador.
*/

type Id = 'blobs' | 'aniso' | 'var' | 'size' | 'rings' | 'moons' | 'units';

function stretch(ds: Dataset, A: number[][]): Dataset {
  for (let i = 0; i < ds.n; i++) {
    const x = ds.X[2 * i];
    const y = ds.X[2 * i + 1];
    ds.X[2 * i] = A[0][0] * x + A[0][1] * y;
    ds.X[2 * i + 1] = A[1][0] * x + A[1][1] * y;
  }
  return ds;
}

const SETS: Record<Id, { label: string; englishLabel: string; seed: number; make: (g: ReturnType<typeof rng>) => Dataset; why: string; englishWhy: string }> = {
  blobs: {
    label: 'Gaussianas redondas (control)', englishLabel: 'Round Gaussians (control)',
    seed: 1201,
    make: (g) =>
      blobs(g, [
        { c: [-4, -2], s: 1, n: 100 },
        { c: [4, -2], s: 1, n: 100 },
        { c: [0, 4], s: 1, n: 100 },
      ]),
    why: 'Se cumplen todos los supuestos: grupos convexos, isótropos, de igual dispersión y de tamaño parecido. Es el caso para el que k-means está hecho.', englishWhy: 'The clusters are convex and isotropic, with equal spread and similar sizes. This is the setting k-means is designed for.',
  },
  aniso: {
    label: 'Anisótropos (diagonal)', englishLabel: 'Anisotropic (diagonal)',
    seed: 1202,
    make: (g) =>
      stretch(
        blobs(g, [
          { c: [-3, -3], s: 1, n: 100 },
          { c: [3, -3], s: 1, n: 100 },
          { c: [0, 3], s: 1, n: 100 },
        ]),
        [
          [1.7, -1.3],
          [-0.7, 0.8],
        ],
      ),
    why: 'Se rompe la isotropía: la distancia euclídea mide igual en todas las direcciones, pero los grupos son alargados y la frontera equidistante los corta a lo largo.', englishWhy: 'Euclidean distance measures equally in all directions, while these clusters are elongated. The equidistant boundary cuts along them.',
  },
  var: {
    label: 'Varianzas desiguales', englishLabel: 'Unequal variances',
    seed: 1203,
    make: (g) =>
      blobs(g, [
        { c: [-4.5, 0], s: 0.5, n: 100 },
        { c: [0, 0], s: 2.4, n: 100 },
        { c: [4.5, 0], s: 0.5, n: 100 },
      ]),
    why: 'Se rompe la igualdad de dispersión: la frontera está a la misma distancia de los dos centroides, así que el grupo ancho pierde su periferia en favor de los estrechos.', englishWhy: 'The spreads differ. The boundary is equidistant from the two centroids, so points around the edge of the broad cluster get assigned to narrower clusters.',
  },
  size: {
    label: 'Tamaños desiguales', englishLabel: 'Unequal sizes',
    seed: 1204,
    make: (g) =>
      blobs(g, [
        { c: [-4, 0], s: 1, n: 30 },
        { c: [0, 0], s: 1, n: 300 },
        { c: [4, 0], s: 1, n: 30 },
      ]),
    why: 'Se rompe la igualdad de tamaño: el objetivo no pesa los grupos por su tamaño, y con 300 puntos en uno es más barato recortar su periferia que respetar a los pequeños.', englishWhy: 'The cluster sizes differ. The objective gives equal weight to each point, so with 300 points in one cluster it is cheaper to split its outskirts than to preserve the small clusters.',
  },
  rings: {
    label: 'Anillos concéntricos', englishLabel: 'Concentric rings',
    seed: 1205,
    make: (g) => rings(g, 150, [1, 3], 0.15),
    why: 'Se rompe la convexidad: las celdas de Voronoi son poliedros convexos y un anillo no cabe en una. Ninguna transformación lineal lo arregla; una característica nueva, $\\norm{\\vb{x}}^2$, sí.', englishWhy: 'Voronoi cells are convex polyhedra, while a ring cannot be separated this way. A linear transform cannot fix it. Adding the feature $\\norm{\\vb{x}}^2$ can.',
  },
  moons: {
    label: 'Lunas entrelazadas', englishLabel: 'Interlocking moons',
    seed: 1206,
    make: (g) => moons(g, 150, 0.1),
    why: 'Se rompe la convexidad otra vez, y aquí ni el escalado, ni el blanqueado ni el radio lo arreglan: hacen falta métodos por densidad o espectrales (lecciones 5 y 6).', englishWhy: 'The clusters are nonconvex. Scaling, whitening and adding radius still fail here. Density-based or spectral methods can handle them (Lessons 5 and 6).',
  },
  units: {
    label: 'Unidades distintas', englishLabel: 'Different units',
    seed: 1207,
    make: (g) => {
      const ds = blobs(g, [
        { c: [0, -1.5], s: 0.5, n: 100 },
        { c: [0, 1.5], s: 0.5, n: 100 },
      ]);
      for (let i = 0; i < ds.n; i++) ds.X[2 * i] = 100 * g.normal();
      return ds;
    },
    why: 'No hay ningún supuesto geométrico roto: la primera variable no tiene estructura, pero su rango es cien veces mayor y decide el reparto. Es el error de no escalar.', englishWhy: 'The first variable has no structure, yet its range is a hundred times larger and dominates the assignments. Scaling is the issue here.',
  },
};

const ENGLISH_PREPS: { value: Prep; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'standardize', label: 'Standardize' },
  { value: 'whiten', label: 'Whiten' },
  { value: 'radius', label: 'Add $\\norm{\\vb{x}}^2$' },
];

const PREPS: { value: Prep; label: string }[] = [
  { value: 'none', label: 'Ninguno' },
  { value: 'standardize', label: 'Estandarizar' },
  { value: 'whiten', label: 'Blanquear' },
  { value: 'radius', label: 'Añadir $\\norm{\\vb{x}}^2$' },
];

function permutations(k: number): number[][] {
  if (k <= 1) return [[0]];
  const out: number[][] = [];
  const rec = (cur: number[], rest: number[]) => {
    if (!rest.length) return void out.push(cur);
    rest.forEach((v, i) => rec([...cur, v], rest.filter((_, j) => j !== i)));
  };
  rec([], Array.from({ length: k }, (_, i) => i));
  return out;
}

/** Escalas de píxel con la misma unidad en ambos ejes salvo que la proporción de los datos sea extrema. */
function scales(xlo: number, xhi: number, ylo: number, yhi: number, W: number, H: number, m: { l: number; r: number; t: number; b: number }): { sx: Scale; sy: Scale; equal: boolean } {
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const xs = (xhi - xlo) * 1.1;
  const ys = (yhi - ylo) * 1.1;
  const xc = (xlo + xhi) / 2;
  const yc = (ylo + yhi) / 2;
  const equal = Math.max(xs / ys, ys / xs) < 6;
  const ux = equal ? Math.min(iw / xs, ih / ys) : iw / xs;
  const uy = equal ? ux : ih / ys;
  return {
    equal,
    sx: (v) => r2(m.l + iw / 2 + (v - xc) * ux),
    sy: (v) => r2(m.t + ih / 2 - (v - yc) * uy),
  };
}

export default function KMeansAssumptions({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const narrow = useNarrow();
  const [id, setId] = useState<Id>('aniso');
  const [prep, setPrep] = useState<Prep>('none');
  const [k, setK] = useState(3);
  const [guess, setGuess] = useState<'' | 'yes' | 'no'>('');
  const [shown, setShown] = useState(false);

  const raw = useMemo(() => SETS[id].make(rng(SETS[id].seed)), [id]);
  const ds = useMemo(() => preprocess(raw, prep), [raw, prep]);

  const res = useMemo(() => {
    if (!shown) return null;
    const r = bestOf(ds.X, ds.n, ds.d, k, rng(5), 20);
    const score = ari(r.z, raw.y);
    // inercia de la partición verdadera en el mismo espacio
    const Ct = new Float64Array(raw.k * ds.d);
    update(ds.X, ds.n, ds.d, raw.y, raw.k, Ct);
    const Jt = inertiaOf(ds.X, ds.n, ds.d, Ct, raw.y);
    // colores alineados con la verdad cuando k coincide
    let map = Array.from({ length: k }, (_, i) => i);
    let wrong: boolean[] | null = null;
    if (k === raw.k) {
      const tab = Array.from({ length: k }, () => new Array(k).fill(0));
      for (let i = 0; i < ds.n; i++) tab[r.z[i]][raw.y[i]]++;
      let bestScore = -1;
      for (const p of permutations(k)) {
        const sc = p.reduce((s, t, f) => s + tab[f][t], 0);
        if (sc > bestScore) {
          bestScore = sc;
          map = p;
        }
      }
      wrong = Array.from({ length: ds.n }, (_, i) => map[r.z[i]] !== raw.y[i]);
    }
    return { r, score, Jt, map, wrong };
  }, [shown, ds, raw, k]);

  // coordenadas dibujadas: las dos primeras del espacio que ve k-means
  const view = useMemo(() => {
    let xlo = Infinity, xhi = -Infinity, ylo = Infinity, yhi = -Infinity;
    for (let i = 0; i < ds.n; i++) {
      const x = ds.X[i * ds.d];
      const y = ds.X[i * ds.d + 1];
      xlo = Math.min(xlo, x); xhi = Math.max(xhi, x); ylo = Math.min(ylo, y); yhi = Math.max(yhi, y);
    }
    return { xlo, xhi, ylo, yhi };
  }, [ds]);

  const W = Math.max(240, w);
  const H = narrow ? 270 : 330;
  const mg = { l: 46, r: 12, t: 10, b: 34 };
  const { sx, sy, equal } = scales(view.xlo, view.xhi, view.ylo, view.yhi, W, H, mg);
  const xt = linearTicks(view.xlo, view.xhi, 5, (v) => num(v, Math.abs(v) >= 10 ? 0 : 1));
  const yt = linearTicks(view.ylo, view.yhi, 4, (v) => num(v, Math.abs(v) >= 10 ? 0 : 1));

  const ok = res ? res.score >= 0.9 : false;
  const verdict = res && guess ? ((guess === 'yes') === ok ? (en ? "Your prediction was correct." : 'Tu predicción era correcta.') : (en ? "Your prediction was the opposite." : 'Tu predicción era la contraria.')) : '';
  const betterTrue = res ? res.Jt > res.r.J * 1.0001 : false;
  const fixed = ok && (prep !== 'none');

  const pick = (v: Id) => {
    setId(v);
    setK(SETS[v].make(rng(SETS[v].seed)).k);
    setPrep('none');
    setGuess('');
    setShown(false);
  };

  const showTrue = !res;
  return (
    <Widget locale={locale}
      onReset={() => pick('aniso')}
      hint={en ? "Choose a dataset and predict whether k-means recovers the visible groups. Run it and see which preprocessing options fix the failure." : "Elige un conjunto y decide si k-means recuperará los grupos que ves. Después ejecútalo y prueba los preprocesados: ¿cuáles arreglan el fallo y cuáles no?"}
      controls={
        <>
          <Select label={en ? "Dataset" : "Conjunto de datos"} value={id} onChange={pick} options={(Object.keys(SETS) as Id[]).map((v) => ({ value: v, label: en ? SETS[v].englishLabel : SETS[v].label }))} />
          <Segmented label={en ? "Will it recover the clusters?" : "Antes de ejecutar, ¿los recuperará?"} value={guess} onChange={(v) => setGuess(v)} options={[{ value: 'yes', label: (en ? "Yes" : 'Sí') }, { value: 'no', label: (en ? "No" : 'No') }]} />
          <Button variant="primary" onClick={() => setShown(true)}>
            {en ? 'Run k-means' : 'Ejecutar k-means'}
          </Button>
          <Segmented label={en ? "Preprocessing" : "Preprocesado"} value={prep} onChange={setPrep} options={en ? ENGLISH_PREPS : PREPS} />
          <Slider label={en ? "Number of clusters $k$" : "Número de grupos $k$"} value={k} min={2} max={6} step={1} onChange={setK} />
        </>
      }
      readouts={
        res ? (
          <>
            <Readout label={en ? "Agreement with true clusters (ARI)" : "Acuerdo con los grupos verdaderos (ARI)"} value={num(res.score, 2)} emphasis color={ok ? 'var(--viz-3)' : 'var(--viz-8)'} />
            <Readout label={en ? "Inertia found by k-means" : "Inercia que encuentra k-means"} value={num(res.r.J, 1)} />
            <Readout label={en ? "Inertia of the true partition" : "Inercia de la partición verdadera"} value={num(res.Jt, 1)} />
            <Callout tone={ok ? 'good' : 'warn'}>
              <RichText
                text={`${verdict} ${ok ? (fixed ? (en ? "Preprocessing fixed the failure." : 'El preprocesado ha arreglado el fallo.') : (en ? "k-means recovers the clusters." : 'k-means recupera los grupos.')) : ''} ${!ok && k === raw.k ? (betterTrue ? (en ? "The true partition has higher inertia than the one k-means finds, so the objective prefers the other partition." : 'La partición verdadera tiene más inercia que la que encuentra k-means: el fallo no es del optimizador, es del objetivo.') : (en ? "The true partition does not improve the objective. Seeding or overlap may be responsible here." : 'La verdadera no es mejor para el objetivo: aquí el culpable puede ser la siembra o la solapación.')) : ''} ${en ? SETS[id].englishWhy : SETS[id].why}`}
              />
            </Callout>
          </>
        ) : (
          <Callout tone="info">
            <RichText text={en ? "Colors show the true clusters. Predict whether k-means centroids can recover them, then select Run k-means." : "Los colores son los grupos verdaderos. Decide si crees que los centroides de k-means los reproducirán y pulsa «Ejecutar k-means»."} />
          </Callout>
        )
      }
    >
      <div style={panelTitle}>
        <RichText text={res ? (en ? "k-means results with cluster colors and diamond centroids. Thick outlines mark points assigned to the wrong cluster." : 'Resultado de k-means: color de cada punto y centroides (rombos); borde grueso en los puntos mal asignados') : (en ? "Data with true clusters, in the feature space seen by k-means" : 'Datos con sus grupos verdaderos, en el espacio que verá k-means')} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={xt} yTicks={yt} xLabel={prep === 'radius' ? (en ? "first coordinate (k-means also uses x² + y²)" : 'primera coordenada (k-means ve además x² + y²)') : (en ? "first coordinate used by k-means" : 'primera coordenada que ve k-means')} yLabel={en ? "second coordinate" : "segunda coordenada"} ariaLabel={en ? "Point cloud colored by cluster" : "Nube de puntos coloreada por grupo"}>
          {Array.from({ length: ds.n }, (_, i) => {
            const c = showTrue ? raw.y[i] : res!.map[res!.r.z[i]];
            const bad = !!res?.wrong?.[i];
            return <circle key={i} cx={sx(ds.X[i * ds.d])} cy={sy(ds.X[i * ds.d + 1])} r={bad ? 3.6 : 3} fill={CL(c)} stroke={bad ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={bad ? 1.8 : 0.8} opacity={0.9} />;
          })}
          {res &&
            Array.from({ length: k }, (_, c) => {
              const cx = sx(res.r.C[c * ds.d]);
              const cy = sy(res.r.C[c * ds.d + 1]);
              return <path key={`c${c}`} d={`M${cx},${r2(cy - 9)} L${r2(cx + 9)},${cy} L${cx},${r2(cy + 9)} L${r2(cx - 9)},${cy} Z`} fill={CL(res.map[c])} stroke="var(--ink)" strokeWidth={2} />;
            })}
        </Frame>
      </div>
      <Legend
        items={[
          { label: showTrue ? (en ? "each color is a true cluster" : 'cada color es un grupo verdadero') : (en ? "each color is a k-means cluster (matched to ground truth when $k$ agrees)" : 'cada color es un grupo de k-means (alineado con la verdad si $k$ coincide)'), color: 'var(--viz-1)', kind: 'dot' },
          ...(res ? [{ label: (en ? "centroid (outlined diamond)" : 'centroide (rombo con borde)'), color: 'var(--ink)', kind: 'dot' as const }, { label: (en ? "misassigned point (thick outline)" : 'punto mal asignado (borde grueso)'), color: 'var(--ink-2)', kind: 'dot' as const }] : []),
        ]}
      />
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={equal ? (en ? "Both axes have the same scale." : 'Misma escala en ambos ejes.') : (en ? `The axes have very different scales. The $x$ range is ${num(view.xhi - view.xlo, 0)} and the $y$ range is ${num(view.yhi - view.ylo, 1)}.` : `Los ejes tienen escalas muy distintas: rango $x$ de ${num(view.xhi - view.xlo, 0)} y rango $y$ de ${num(view.yhi - view.ylo, 1)}.`)} />
      </div>
    </Widget>
  );
}
