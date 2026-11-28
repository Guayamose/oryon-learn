import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Polygon, usePlot, Slider, Segmented, Readout, Callout, RichText, Legend, Label, type Vec2 } from '@/widgets/kit';
import { useNarrow, makeRng, num, pct, panelTitle } from './lib';

/*
  Interactivo 3 de m11-l10: qué significa «cerca». Métricas y escalado.
  Pregunta: ¿qué vecinos elige k-NN según la métrica y las unidades?
  Modelo explícito: n = 80 puntos con (z₁, z₂) ~ N(0, [[1, 0.6], [0.6, 1]]), etiqueta y = 1[z₁ + 0.5 z₂ + 0.4 ε > 0].
  Unidades físicas: longitud x₁ = 1.75 + 0.10 z₁ metros y anchura x₂ = 1.20 + 0.15 z₂ metros, que el lector puede
  expresar en km, m o mm. La figura se dibuja siempre en coordenadas tipificadas (z de la muestra) para que la
  geometría de los datos no cambie; lo que cambia es la bola de vecinos: el conjunto {x : ρ(x, x_q) ≤ r_k}, con r_k la
  distancia al k-ésimo vecino. Con unidades crudas y x₂ en mm, la bola es una franja horizontal: solo cuenta x₂.
  La exactitud LOO de k-NN con la métrica elegida se calcula en vivo sobre estos 80 puntos.
*/

type Metric = 'l2' | 'l1' | 'linf' | 'maha';
type Unit = 'km' | 'm' | 'mm';
type Scaling = 'raw' | 'std';
const N = 80;
const UNIT: Record<Unit, number> = { km: 1e-3, m: 1, mm: 1e3 };
const SD1 = 0.1;
const SD2 = 0.15;

function makeData() {
  const g = makeRng(77);
  const z: Vec2[] = [];
  const y: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = g.normal();
    const b = g.normal();
    const z1 = a;
    const z2 = 0.6 * a + 0.8 * b;
    z.push([z1, z2]);
    y.push(z1 + 0.5 * z2 + 0.4 * g.normal() > 0 ? 1 : 0);
  }
  // tipificación con la media y la desviación típica de la muestra (coordenadas de dibujo)
  const m = [0, 1].map((j) => z.reduce((s, p) => s + p[j], 0) / N);
  const s = [0, 1].map((j) => Math.sqrt(z.reduce((acc, p) => acc + (p[j] - m[j]) ** 2, 0) / (N - 1)));
  const u: Vec2[] = z.map((p) => [(p[0] - m[0]) / s[0], (p[1] - m[1]) / s[1]]);
  // escala física de cada coordenada tipificada: sd de la muestra en metros
  const phys: [number, number] = [SD1 * s[0], SD2 * s[1]];
  let c = 0;
  for (const p of u) c += p[0] * p[1];
  const rho = c / (N - 1);
  return { u, y, phys, rho };
}

const DATA = makeData();

/** Distancia entre a y b (coordenadas de dibujo) con la métrica y las escalas por eje. */
function dist(a: Vec2, b: Vec2, metric: Metric, s: [number, number]): number {
  const d0 = (a[0] - b[0]) * s[0];
  const d1 = (a[1] - b[1]) * s[1];
  if (metric === 'l2') return Math.hypot(d0, d1);
  if (metric === 'l1') return Math.abs(d0) + Math.abs(d1);
  if (metric === 'linf') return Math.max(Math.abs(d0), Math.abs(d1));
  // Mahalanobis con la matriz de correlación de la muestra (invariante a escalas por eje)
  const r = DATA.rho;
  const e0 = a[0] - b[0];
  const e1 = a[1] - b[1];
  return Math.sqrt((e0 * e0 - 2 * r * e0 * e1 + e1 * e1) / (1 - r * r));
}

function neighbors(q: Vec2, k: number, metric: Metric, s: [number, number], skip = -1): number[] {
  const idx: number[] = [];
  for (let i = 0; i < N; i++) if (i !== skip) idx.push(i);
  const d = DATA.u.map((p) => dist(p, q, metric, s));
  idx.sort((a, b) => d[a] - d[b] || a - b);
  return idx.slice(0, k);
}

export default function NeighborBall({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [metric, setMetric] = useState<Metric>('l2');
  const [scaling, setScaling] = useState<Scaling>('raw');
  const [unit, setUnit] = useState<Unit>('mm');
  const [k, setK] = useState(9);
  const [q, setQ] = useState<Vec2>([0.4, -0.3]);

  const scales: [number, number] = scaling === 'std' ? [1, 1] : [DATA.phys[0], DATA.phys[1] * UNIT[unit]];
  const share2 = (scales[1] ** 2) / (scales[0] ** 2 + scales[1] ** 2);

  const nb = useMemo(() => neighbors(q, k, metric, scales), [q, k, metric, scales[0], scales[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const ref = useMemo(() => neighbors(q, k, 'l2', [1, 1]), [q, k]);
  const shared = nb.filter((i) => ref.includes(i)).length;
  const rk = dist(DATA.u[nb[nb.length - 1]], q, metric, scales);

  const loo = useMemo(() => {
    let ok = 0;
    for (let i = 0; i < N; i++) {
      const v = neighbors(DATA.u[i], k, metric, scales, i).reduce((s, j) => s + DATA.y[j], 0);
      const pred = v * 2 > k ? 1 : 0; // empate (k par): gana la clase 0, la menor
      if (pred === DATA.y[i]) ok++;
    }
    return ok / N;
  }, [k, metric, scales[0], scales[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const ball = useMemo(() => {
    const pts: Vec2[] = [];
    const M = 720;
    for (let j = 0; j <= M; j++) {
      const th = (2 * Math.PI * j) / M;
      const e: Vec2 = [Math.cos(th), Math.sin(th)];
      const unitD = dist(e, [0, 0], metric, scales);
      const t = Math.min(40, rk / unitD);
      pts.push([q[0] + t * e[0], q[1] + t * e[1]]);
    }
    return pts;
  }, [q, rk, metric, scales[0], scales[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => {
    setMetric('l2');
    setScaling('raw');
    setUnit('mm');
    setK(9);
    setQ([0.4, -0.3]);
  };

  const xTick = (u: number) => num(1.75 + SD1 * u, 2);
  const yTick = (u: number) => num((1.2 + SD2 * u) * UNIT[unit], unit === 'mm' ? 0 : unit === 'm' ? 2 : 5);

  const msg =
    metric === 'maha'
      ? (en ? "Mahalanobis uses sample covariance: it is Euclidean distance after whitening. It does not depend on units or prior standardization." : "Mahalanobis usa la covarianza de la muestra: es la euclídea tras blanquear los datos. No depende de las unidades ni de si tipificas antes.")
      : scaling === 'std'
        ? (en ? "Once standardized, both features have equal weight and units no longer matter: change the unit of $x_2$ and nothing moves." : "Tipificadas, las dos variables pesan lo mismo y las unidades dejan de importar: cambia la unidad de $x_2$ y nada se mueve.")
        : share2 > 0.98
          ? (en ? `In these units $x_2$ contributes ${pct(share2, 1)} of expected squared distance: the ball is a strip and neighbors have the closest $x_2$, regardless of $x_1$.` : `En estas unidades $x_2$ aporta el ${pct(share2, 1)} de la distancia cuadrática esperada: la bola es una franja y los vecinos son los de $x_2$ más parecido, estén donde estén en $x_1$.`)
          : share2 < 0.02
            ? (en ? `Now $x_1$ dominates (${pct(1 - share2, 1)} of expected squared distance): the strip is vertical.` : `Ahora domina $x_1$ (${pct(1 - share2, 1)} de la distancia cuadrática esperada): la franja es vertical.`)
            : (en ? "The two variables have similar scales in meters: the ball resembles the standardized-data ball." : "Las dos variables tienen escalas parecidas en metros: la bola se parece a la de los datos tipificados.");

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the query point. Change the unit of $x_2$ with raw units, then standardize." : "Arrastra el punto de consulta. Cambia la unidad de $x_2$ con unidades crudas y luego tipifica."}
      controls={
        <>
          <Segmented
            label={en ? "Metric" : "Métrica"}
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'l2', label: en ? "Euclidean" : "Euclídea" },
              { value: 'l1', label: 'Manhattan' },
              { value: 'linf', label: 'Chebyshev' },
              { value: 'maha', label: 'Mahalanobis' },
            ]}
          />
          <Segmented
            label={en ? "Scaling" : "Escalado"}
            value={scaling}
            onChange={setScaling}
            options={[
              { value: 'raw', label: en ? "Raw units" : "Unidades crudas" },
              { value: 'std', label: en ? "Standardized" : "Tipificado" },
            ]}
          />
          <Segmented
            label={en ? "Unit of $x_2$" : "Unidad de $x_2$"}
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'km', label: 'km' },
              { value: 'm', label: 'm' },
              { value: 'mm', label: 'mm' },
            ]}
          />
          <Slider label={en ? "Neighbors $k$" : "Vecinos $k$"} value={k} min={1} max={25} step={1} onChange={setK} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Share of $x_2$ in expected squared distance" : "Peso de $x_2$ en la distancia cuadrática esperada"} value={metric === 'maha' ? (en ? 'not applicable' : 'no aplica') : pct(share2, 1)} />
          <Readout label={en ? "Neighbors shared with standardized Euclidean distance" : "Vecinos en común con la euclídea tipificada"} value={`${shared} ${en ? 'of' : 'de'} ${k}`} />
          <Readout label={en ? `LOO accuracy of ${k}-NN with this metric` : `Exactitud LOO de ${k}-NN con esta métrica`} value={pct(loo, 1)} emphasis color="var(--viz-5)" />
          <Callout tone={scaling === 'raw' && metric !== 'maha' && (share2 > 0.98 || share2 < 0.02) ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Length $x_1$ (m) horizontally and width $x_2$ (${unit}) vertically; the shaded region is the ball of ${k} neighbors` : `Longitud $x_1$ (m) en horizontal y anchura $x_2$ (${unit}) en vertical; la región sombreada es la bola de los ${k} vecinos`} />
      </div>
      <Plot x={[-3, 3]} y={[-3, 3]} height={narrow ? 320 : 400} grid ticks={false} xStep={1} yStep={1} ariaLabel={en ? "Standardized data, query point and neighbor ball" : "Datos tipificados, punto de consulta y bola de vecinos"}>
        <Polygon points={ball} fill="var(--viz-5)" fillOpacity={0.13} stroke="var(--viz-5)" width={1.8} />
        <Dots nb={nb} />
        {[-2, -1, 0, 1, 2].map((t) => (
          <Label key={`x${t}`} at={[t, -3]} text={xTick(t)} offset={[-14, -20]} size={11} color="var(--ink-3)" />
        ))}
        {[-2, -1, 0, 1, 2].map((t) => (
          <Label key={`y${t}`} at={[-3, t]} text={yTick(t)} offset={[4, -8]} size={11} color="var(--ink-3)" />
        ))}
        <Draggable value={q} onChange={(p) => setQ([Math.max(-2.8, Math.min(2.8, p[0])), Math.max(-2.8, Math.min(2.8, p[1]))])} color="var(--ink)" r={7} name={en ? "query point" : "punto de consulta"} />
      </Plot>
      <Legend
        items={[
          { label: en ? "class 0" : "clase 0", color: 'var(--viz-1)', kind: 'dot' },
          { label: en ? "class 1" : "clase 1", color: 'var(--viz-2)', kind: 'dot' },
          { label: en ? `ball of ${k} neighbors (ring: neighbor)` : `bola de los ${k} vecinos (anillo: vecino)`, color: 'var(--viz-5)', kind: 'area' },
          { label: en ? "query (draggable)" : "consulta (arrastrable)", color: 'var(--ink)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}

/** Puntos de datos dibujados en coordenadas del plano (usa el contexto de Plot). */
function Dots({ nb }: { nb: number[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {DATA.u.map((p, i) => {
        const isNb = nb.includes(i);
        const c = DATA.y[i] ? 'var(--viz-2)' : 'var(--viz-1)';
        return (
          <g key={i}>
            {isNb && <circle cx={Math.round(sx(p[0]) * 100) / 100} cy={Math.round(sy(p[1]) * 100) / 100} r={8} fill="none" stroke="var(--viz-5)" strokeWidth={2} />}
            <circle cx={Math.round(sx(p[0]) * 100) / 100} cy={Math.round(sy(p[1]) * 100) / 100} r={4.2} fill={c} stroke="var(--viz-surface)" strokeWidth={1.2} />
          </g>
        );
      })}
    </g>
  );
}
