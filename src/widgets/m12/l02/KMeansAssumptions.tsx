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

const SETS: Record<Id, { label: string; seed: number; make: (g: ReturnType<typeof rng>) => Dataset; why: string }> = {
  blobs: {
    label: 'Gaussianas redondas (control)',
    seed: 1201,
    make: (g) =>
      blobs(g, [
        { c: [-4, -2], s: 1, n: 100 },
        { c: [4, -2], s: 1, n: 100 },
        { c: [0, 4], s: 1, n: 100 },
      ]),
    why: 'Se cumplen todos los supuestos: grupos convexos, isótropos, de igual dispersión y de tamaño parecido. Es el caso para el que k-means está hecho.',
  },
  aniso: {
    label: 'Anisótropos (diagonal)',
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
    why: 'Se rompe la isotropía: la distancia euclídea mide igual en todas las direcciones, pero los grupos son alargados y la frontera equidistante los corta a lo largo.',
  },
  var: {
    label: 'Varianzas desiguales',
    seed: 1203,
    make: (g) =>
      blobs(g, [
        { c: [-4.5, 0], s: 0.5, n: 100 },
        { c: [0, 0], s: 2.4, n: 100 },
        { c: [4.5, 0], s: 0.5, n: 100 },
      ]),
    why: 'Se rompe la igualdad de dispersión: la frontera está a la misma distancia de los dos centroides, así que el grupo ancho pierde su periferia en favor de los estrechos.',
  },
  size: {
    label: 'Tamaños desiguales',
    seed: 1204,
    make: (g) =>
      blobs(g, [
        { c: [-4, 0], s: 1, n: 30 },
        { c: [0, 0], s: 1, n: 300 },
        { c: [4, 0], s: 1, n: 30 },
      ]),
    why: 'Se rompe la igualdad de tamaño: el objetivo no pesa los grupos por su tamaño, y con 300 puntos en uno es más barato recortar su periferia que respetar a los pequeños.',
  },
  rings: {
    label: 'Anillos concéntricos',
    seed: 1205,
    make: (g) => rings(g, 150, [1, 3], 0.15),
    why: 'Se rompe la convexidad: las celdas de Voronoi son poliedros convexos y un anillo no cabe en una. Ninguna transformación lineal lo arregla; una característica nueva, $\\norm{\\vb{x}}^2$, sí.',
  },
  moons: {
    label: 'Lunas entrelazadas',
    seed: 1206,
    make: (g) => moons(g, 150, 0.1),
    why: 'Se rompe la convexidad otra vez, y aquí ni el escalado, ni el blanqueado ni el radio lo arreglan: hacen falta métodos por densidad o espectrales (lecciones 5 y 6).',
  },
  units: {
    label: 'Unidades distintas',
    seed: 1207,
    make: (g) => {
      const ds = blobs(g, [
        { c: [0, -1.5], s: 0.5, n: 100 },
        { c: [0, 1.5], s: 0.5, n: 100 },
      ]);
      for (let i = 0; i < ds.n; i++) ds.X[2 * i] = 100 * g.normal();
      return ds;
    },
    why: 'No hay ningún supuesto geométrico roto: la primera variable no tiene estructura, pero su rango es cien veces mayor y decide el reparto. Es el error de no escalar.',
  },
};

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

export default function KMeansAssumptions() {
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
  const verdict = res && guess ? ((guess === 'yes') === ok ? 'Tu predicción era correcta.' : 'Tu predicción era la contraria.') : '';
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
    <Widget
      onReset={() => pick('aniso')}
      hint="Elige un conjunto y decide si k-means recuperará los grupos que ves. Después ejecútalo y prueba los preprocesados: ¿cuáles arreglan el fallo y cuáles no?"
      controls={
        <>
          <Select label="Conjunto de datos" value={id} onChange={pick} options={(Object.keys(SETS) as Id[]).map((v) => ({ value: v, label: SETS[v].label }))} />
          <Segmented label="Antes de ejecutar, ¿los recuperará?" value={guess} onChange={(v) => setGuess(v)} options={[{ value: 'yes', label: 'Sí' }, { value: 'no', label: 'No' }]} />
          <Button variant="primary" onClick={() => setShown(true)}>
            Ejecutar k-means
          </Button>
          <Segmented label="Preprocesado" value={prep} onChange={setPrep} options={PREPS} />
          <Slider label="Número de grupos $k$" value={k} min={2} max={6} step={1} onChange={setK} />
        </>
      }
      readouts={
        res ? (
          <>
            <Readout label="Acuerdo con los grupos verdaderos (ARI)" value={num(res.score, 2)} emphasis color={ok ? 'var(--viz-3)' : 'var(--viz-8)'} />
            <Readout label="Inercia que encuentra k-means" value={num(res.r.J, 1)} />
            <Readout label="Inercia de la partición verdadera" value={num(res.Jt, 1)} />
            <Callout tone={ok ? 'good' : 'warn'}>
              <RichText
                text={`${verdict} ${ok ? (fixed ? 'El preprocesado ha arreglado el fallo.' : 'k-means recupera los grupos.') : ''} ${!ok && k === raw.k ? (betterTrue ? 'La partición verdadera tiene más inercia que la que encuentra k-means: el fallo no es del optimizador, es del objetivo.' : 'La verdadera no es mejor para el objetivo: aquí el culpable puede ser la siembra o la solapación.') : ''} ${SETS[id].why}`}
              />
            </Callout>
          </>
        ) : (
          <Callout tone="info">
            <RichText text="Los colores son los grupos verdaderos. Decide si crees que los centroides de k-means los reproducirán y pulsa «Ejecutar k-means»." />
          </Callout>
        )
      }
    >
      <div style={panelTitle}>
        <RichText text={res ? 'Resultado de k-means: color de cada punto y centroides (rombos); borde grueso en los puntos mal asignados' : 'Datos con sus grupos verdaderos, en el espacio que verá k-means'} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={xt} yTicks={yt} xLabel={prep === 'radius' ? 'primera coordenada (k-means ve además x² + y²)' : 'primera coordenada que ve k-means'} yLabel="segunda coordenada" ariaLabel="Nube de puntos coloreada por grupo">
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
          { label: showTrue ? 'cada color es un grupo verdadero' : 'cada color es un grupo de k-means (alineado con la verdad si $k$ coincide)', color: 'var(--viz-1)', kind: 'dot' },
          ...(res ? [{ label: 'centroide (rombo con borde)', color: 'var(--ink)', kind: 'dot' as const }, { label: 'punto mal asignado (borde grueso)', color: 'var(--ink-2)', kind: 'dot' as const }] : []),
        ]}
      />
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={equal ? 'Misma escala en ambos ejes.' : `Los ejes tienen escalas muy distintas: rango $x$ de ${num(view.xhi - view.xlo, 0)} y rango $y$ de ${num(view.yhi - view.ylo, 1)}.`} />
      </div>
    </Widget>
  );
}
