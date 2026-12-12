import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend, LineChart, useThemeTokens } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, num, pct, parseColor, mix, panelTitle, r2 } from './lib';

/*
  Interactivo 1 de m11-l10: la frontera de k-NN según k.
  Pregunta: ¿qué controla k? El lector añade o borra puntos de tres clases con clics, mueve k de 1 a 50, activa los
  pesos por distancia y arrastra un punto mal etiquetado (anillo) dentro de la otra clase.
  Descubre: con k = 1 la frontera es la unión de caras de Voronoi entre celdas de clases distintas y el punto mal
  etiquetado crea una isla; al subir k la frontera se suaviza y la isla desaparece. Debajo, el error de entrenamiento
  (cada punto se clasifica con su propio voto incluido) y el error dejando uno fuera (LOO) frente a k: el primero es 0
  en k = 1 (y en todo k con pesos por distancia), el segundo dibuja la curva de validación en U.
  Datos: modelo explícito descrito en el pie de figura (gaussianas isótropas con semilla fija) más los puntos que
  añade el lector. Desempates como scikit-learn: por distancia, el de menor índice; en el voto, la clase menor.
*/

type Pt = { x: number; y: number; c: number };
type Preset = 'dos' | 'tres' | 'vacio';
type Brush = '0' | '1' | '2' | 'borrar';

const XD: [number, number] = [-3, 3];
const YD: [number, number] = [-2, 2];
const CLASS_VARS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
const CLASS_NAMES = ['A', 'B', 'C'];
const KMAX = 50;

function makeData(preset: Preset): { pts: Pt[]; bad: Pt | null } {
  if (preset === 'vacio') return { pts: [], bad: null };
  const g = makeRng(preset === 'dos' ? 12 : 23);
  const pts: Pt[] = [];
  if (preset === 'dos') {
    // A en el centro; B en dos grupos a los lados (frontera no lineal: un k grande se traga los grupos de B)
    for (let i = 0; i < 35; i++) pts.push({ x: 0.6 * g.normal(), y: 0.75 * g.normal(), c: 0 });
    for (let i = 0; i < 35; i++) {
      const s = i % 2 ? 1 : -1;
      pts.push({ x: 1.8 * s + 0.5 * g.normal(), y: -0.2 * s + 0.7 * g.normal(), c: 1 });
    }
    return { pts, bad: { x: -0.35, y: 0.55, c: 1 } };
  }
  const centers = [
    [-1.3, -0.6],
    [1.3, -0.6],
    [0, 1.0],
  ];
  for (let c = 0; c < 3; c++) for (let i = 0; i < 25; i++) pts.push({ x: centers[c][0] + 0.7 * g.normal(), y: centers[c][1] + 0.6 * g.normal(), c });
  return { pts, bad: { x: -1.3, y: -0.6, c: 2 } };
}

/** Voto de los k vecinos de (x, y) entre pts, excluyendo el índice skip. Devuelve [clase, cuota del ganador]. */
function vote(pts: Pt[], x: number, y: number, k: number, weighted: boolean, skip = -1, idx?: Int32Array, dist?: Float64Array): [number, number] {
  const n = pts.length;
  const D = dist ?? new Float64Array(n);
  const I = idx ?? new Int32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    if (i === skip) continue;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    D[m] = dx * dx + dy * dy;
    I[m] = i;
    m++;
  }
  const kk = Math.min(k, m);
  // selección parcial por inserción (k pequeño): los kk menores, desempate por índice
  for (let a = 0; a < kk; a++) {
    let best = a;
    for (let b = a + 1; b < m; b++) if (D[b] < D[best] || (D[b] === D[best] && I[b] < I[best])) best = b;
    if (best !== a) {
      const td = D[a];
      D[a] = D[best];
      D[best] = td;
      const ti = I[a];
      I[a] = I[best];
      I[best] = ti;
    }
  }
  const votes = [0, 0, 0];
  if (weighted) {
    let zero = false;
    for (let a = 0; a < kk; a++) if (D[a] === 0) zero = true;
    for (let a = 0; a < kk; a++) {
      const w = zero ? (D[a] === 0 ? 1 : 0) : 1 / Math.sqrt(D[a]);
      votes[pts[I[a]].c] += w;
    }
  } else for (let a = 0; a < kk; a++) votes[pts[I[a]].c] += 1;
  let c = 0;
  for (let j = 1; j < 3; j++) if (votes[j] > votes[c] + 1e-12) c = j;
  const tot = votes[0] + votes[1] + votes[2];
  return [c, tot > 0 ? votes[c] / tot : 0];
}

/** Errores de entrenamiento (con el propio punto) y LOO (sin él) para k = 1..kmax. */
function errorCurves(pts: Pt[], weighted: boolean, kmax: number) {
  const n = pts.length;
  const tr: number[] = [];
  const loo: number[] = [];
  if (n < 3) return { tr, loo };
  // vecinos ordenados de cada punto (incluido él mismo en la posición 0 si no hay duplicados exactos)
  const order: Int32Array[] = [];
  const dists: Float64Array[] = [];
  for (let i = 0; i < n; i++) {
    const idx = Array.from({ length: n }, (_, j) => j);
    const d = idx.map((j) => (pts[j].x - pts[i].x) ** 2 + (pts[j].y - pts[i].y) ** 2);
    idx.sort((a, b) => d[a] - d[b] || (a === i ? -1 : b === i ? 1 : a - b));
    order.push(Int32Array.from(idx));
    dists.push(Float64Array.from(idx.map((j) => d[j])));
  }
  const decide = (votes: number[]) => {
    let c = 0;
    for (let j = 1; j < 3; j++) if (votes[j] > votes[c] + 1e-12) c = j;
    return c;
  };
  for (let k = 1; k <= kmax; k++) {
    let eTr = 0;
    let eLoo = 0;
    for (let i = 0; i < n; i++) {
      const o = order[i];
      const ds = dists[i];
      // entrenamiento: los k primeros (incluye i)
      const vt = [0, 0, 0];
      let zero = false;
      for (let a = 0; a < k; a++) if (ds[a] === 0) zero = true;
      for (let a = 0; a < k; a++) vt[pts[o[a]].c] += weighted ? (zero ? (ds[a] === 0 ? 1 : 0) : 1 / Math.sqrt(ds[a])) : 1;
      if (decide(vt) !== pts[i].c) eTr++;
      // LOO: los k primeros distintos de i
      const vl = [0, 0, 0];
      const sel: number[] = [];
      for (let a = 0; a < n && sel.length < k; a++) if (o[a] !== i) sel.push(a);
      let zl = false;
      for (const a of sel) if (ds[a] === 0) zl = true;
      for (const a of sel) vl[pts[o[a]].c] += weighted ? (zl ? (ds[a] === 0 ? 1 : 0) : 1 / Math.sqrt(ds[a])) : 1;
      if (decide(vl) !== pts[i].c) eLoo++;
    }
    tr.push(eTr / n);
    loo.push(eLoo / n);
  }
  return { tr, loo };
}

export default function KnnBoundary({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const tokens = useThemeTokens();
  const [preset, setPreset] = useState<Preset>('dos');
  const init = useMemo(() => makeData('dos'), []);
  const [pts, setPts] = useState<Pt[]>(init.pts);
  const [bad, setBad] = useState<Pt | null>(init.bad);
  const [k, setK] = useState(1);
  const [weighted, setWeighted] = useState(false);
  const [brush, setBrush] = useState<Brush>('0');
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const W = Math.max(240, w);
  const H = r2(Math.min(narrow ? 300 : 400, (W * (YD[1] - YD[0])) / (XD[1] - XD[0])));
  const sx = (x: number) => r2(((x - XD[0]) / (XD[1] - XD[0])) * W);
  const sy = (y: number) => r2(((YD[1] - y) / (YD[1] - YD[0])) * H);
  const inv = (px: number, py: number) => ({ x: XD[0] + (px / W) * (XD[1] - XD[0]), y: YD[1] - (py / H) * (YD[1] - YD[0]) });

  const all = useMemo(() => (bad ? [...pts, bad] : pts), [pts, bad]);
  const n = all.length;
  const kEff = Math.max(1, Math.min(k, n));
  const nClasses = Math.max(2, ...all.map((p) => p.c + 1));

  // mapa de clases en una rejilla de celdas de 4 px
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const cell = 4;
    const cols = Math.max(10, Math.round(W / cell));
    const rows = Math.max(8, Math.round(H / cell));
    cv.width = cols;
    cv.height = rows;
    const g = cv.getContext('2d');
    if (!g) return;
    const img = g.createImageData(cols, rows);
    const surf = parseColor(tokens.surface);
    if (n === 0) {
      for (let q = 0; q < cols * rows; q++) {
        img.data[4 * q] = surf[0];
        img.data[4 * q + 1] = surf[1];
        img.data[4 * q + 2] = surf[2];
        img.data[4 * q + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      return;
    }
    const cls = new Int8Array(cols * rows);
    const conf = new Float32Array(cols * rows);
    const idx = new Int32Array(n);
    const dist = new Float64Array(n);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = XD[0] + ((c + 0.5) / cols) * (XD[1] - XD[0]);
        const y = YD[1] - ((r + 0.5) / rows) * (YD[1] - YD[0]);
        const [cl, sh] = vote(all, x, y, kEff, weighted, -1, idx, dist);
        cls[r * cols + c] = cl;
        conf[r * cols + c] = sh;
      }
    const cols3 = [0, 1, 2].map((j) => parseColor(tokens.viz[j]));
    const edge = parseColor(tokens.ink2);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const q = r * cols + c;
        const cl = cls[q];
        const border = (c + 1 < cols && cls[q + 1] !== cl) || (r + 1 < rows && cls[q + cols] !== cl);
        const col = border ? mix(edge, surf, 0.7) : mix(cols3[cl], surf, 0.1 + 0.3 * conf[q]);
        img.data[4 * q] = col[0];
        img.data[4 * q + 1] = col[1];
        img.data[4 * q + 2] = col[2];
        img.data[4 * q + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  }, [all, kEff, weighted, W, H, n, tokens]);

  const curves = useMemo(() => errorCurves(all, weighted, Math.min(KMAX, Math.max(1, n - 1))), [all, weighted, n]);
  const kmaxCurve = curves.loo.length;
  const eTr = curves.tr[kEff - 1] ?? NaN;
  const eLoo = curves.loo[kEff - 1] ?? NaN;
  let bestK = 1;
  for (let j = 0; j < kmaxCurve; j++) if (curves.loo[j] < curves.loo[bestK - 1] - 1e-12) bestK = j + 1;

  const toLocal = (e: RPointerEvent) => {
    const rc = svgRef.current!.getBoundingClientRect();
    return inv(((e.clientX - rc.left) * W) / rc.width, ((e.clientY - rc.top) * H) / rc.height);
  };

  const onBgClick = (e: RPointerEvent<SVGRectElement>) => {
    const p = toLocal(e);
    if (brush === 'borrar') {
      let best = -1;
      let bd = Infinity;
      pts.forEach((q, i) => {
        const d = (sx(q.x) - sx(p.x)) ** 2 + (sy(q.y) - sy(p.y)) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best >= 0 && bd < 14 * 14) setPts(pts.filter((_, i) => i !== best));
      return;
    }
    setPts([...pts, { x: p.x, y: p.y, c: Number(brush) }]);
  };

  const loadPreset = (p: Preset) => {
    const d = makeData(p);
    setPreset(p);
    setPts(d.pts);
    setBad(d.bad);
  };
  const reset = () => {
    loadPreset('dos');
    setK(1);
    setWeighted(false);
    setBrush('0');
  };

  const msg = (() => {
    if (n < 3) return en ? 'Click to add points from at least two classes to see the boundary.' : 'Añade puntos de al menos dos clases con clics para ver la frontera.';
    if (kEff === 1 && !weighted)
      return (en ? `With $k = 1$ each point correctly classifies itself: training error ${pct(eTr, 0)}. The LOO error is ${pct(eLoo, 1)}. Minimum LOO occurs at $k = ${bestK}$.` : `Con $k = 1$ cada punto se clasifica bien a sí mismo: error de entrenamiento ${pct(eTr, 0)}. El error LOO es ${pct(eLoo, 1)}. El mínimo LOO está en $k = ${bestK}$.`);
    if (weighted)
      return (en ? `With distance weights, only zero-distance neighbors vote when any exist. Training error is ${pct(eTr, 0)}; coincident points with different labels can prevent a perfect fit. LOO error is ${pct(eLoo, 1)}.` : `Con pesos por distancia, si hay vecinos a distancia cero solo votan ellos. El error de entrenamiento es ${pct(eTr, 0)}; puntos coincidentes con etiquetas distintas pueden impedir un ajuste perfecto. El error LOO es ${pct(eLoo, 1)}.`);
    return (en ? `LOO error ${pct(eLoo, 1)} with $k = ${kEff}$; the minimum, ${pct(curves.loo[bestK - 1], 1)}, occurs at $k = ${bestK}$.` : `Error LOO ${pct(eLoo, 1)} con $k = ${kEff}$; el mínimo, ${pct(curves.loo[bestK - 1], 1)}, está en $k = ${bestK}$.`);
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Click to add points of the selected class (or erase them). Drag the ringed, mislabeled point and increase $k$." : "Haz clic para añadir puntos de la clase elegida (o borrarlos). Arrastra el punto con anillo, que está mal etiquetado, y sube $k$."}
      controls={
        <>
          <Slider label={en ? "Neighbors $k$" : "Vecinos $k$"} value={k} min={1} max={KMAX} step={1} onChange={setK} format={(v) => (v > n ? `${v} (n = ${n})` : String(v))} />
          <Toggle label={en ? "Distance weights $1/\\rho$" : "Pesos por distancia $1/\\rho$"} checked={weighted} onChange={setWeighted} />
          <Segmented
            label={en ? "On click" : "Al hacer clic"}
            value={brush}
            onChange={setBrush}
            options={[
              { value: '0', label: 'A' },
              { value: '1', label: 'B' },
              { value: '2', label: 'C' },
              { value: 'borrar', label: en ? "Erase" : "Borrar" },
            ]}
          />
          <Segmented
            label={en ? "Data" : "Datos"}
            value={preset}
            onChange={loadPreset}
            options={[
              { value: 'dos', label: en ? "Two classes" : "Dos clases" },
              { value: 'tres', label: en ? "Three" : "Tres" },
              { value: 'vacio', label: en ? "Empty" : "Vacío" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Points $n$ and classes" : "Puntos $n$ y clases"} value={`${n} ${en ? 'and' : 'y'} ${nClasses}`} />
          <Readout label={en ? "Effective degrees of freedom $n/k$" : "Grados de libertad efectivos $n/k$"} value={n ? num(n / kEff, 1) : '−'} />
          <Readout label={en ? "Training error" : "Error de entrenamiento"} value={n >= 3 ? pct(eTr, 1) : '−'} color="var(--ink-2)" />
          <Readout label={en ? "Leave-one-out (LOO) error" : "Error dejando uno fuera (LOO)"} value={n >= 3 ? pct(eLoo, 1) : '−'} color="var(--viz-5)" emphasis />
          <Callout tone={kEff === 1 && !weighted ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Rule of the $${kEff}$ nearest neighbors${weighted ? ' with weights $1/\\rho$' : ''}: winning-class color is stronger for a larger share of votes` : `Regla de los $${kEff}$ vecinos más próximos${weighted ? ' con pesos $1/\\rho$' : ''}: color de la clase ganadora, más intenso cuanto mayor es su cuota de votos`} />
      </div>
      <div ref={ref} style={{ position: 'relative', minWidth: 0, width: '100%', height: H, touchAction: 'none' }}>
        <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: W, height: H, imageRendering: 'pixelated', borderRadius: 6 }} />
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: 'absolute', inset: 0, display: 'block' }} role="img" aria-label={en ? "k-nearest-neighbor decision boundary in the plane" : "Frontera de decisión de k vecinos en el plano"}>
          <rect x={0} y={0} width={W} height={H} fill="transparent" onPointerDown={onBgClick} style={{ cursor: brush === 'borrar' ? 'not-allowed' : 'crosshair' }} />
          {pts.map((p, i) => (
            <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4.2} fill={CLASS_VARS[p.c]} stroke="var(--viz-surface)" strokeWidth={1.4} pointerEvents="none" />
          ))}
          {bad && (
            <g
              role="slider"
              tabIndex={0}
              aria-label={`${en ? 'mislabeled point of class' : 'punto mal etiquetado de la clase'} ${CLASS_NAMES[bad.c]}: (${bad.x.toFixed(2)}, ${bad.y.toFixed(2)})`}
              aria-valuetext={`(${bad.x.toFixed(2)}, ${bad.y.toFixed(2)})`}
              style={{ cursor: dragging ? 'grabbing' : 'grab' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
                setDragging(true);
              }}
              onPointerMove={(e) => {
                if (!dragging) return;
                const p = toLocal(e);
                setBad({ ...bad, x: Math.min(XD[1] - 0.05, Math.max(XD[0] + 0.05, p.x)), y: Math.min(YD[1] - 0.05, Math.max(YD[0] + 0.05, p.y)) });
              }}
              onPointerUp={() => setDragging(false)}
              onPointerCancel={() => setDragging(false)}
              onKeyDown={(e) => {
                const s = e.shiftKey ? 0.02 : 0.1;
                const d: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] };
                const dd = d[e.key];
                if (dd) {
                  e.preventDefault();
                  setBad({ ...bad, x: bad.x + dd[0], y: bad.y + dd[1] });
                }
              }}
            >
              <circle cx={sx(bad.x)} cy={sy(bad.y)} r={16} fill="transparent" />
              <circle cx={sx(bad.x)} cy={sy(bad.y)} r={10} fill="none" stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="3 2.5" />
              <circle cx={sx(bad.x)} cy={sy(bad.y)} r={5.5} fill={CLASS_VARS[bad.c]} stroke="var(--viz-surface)" strokeWidth={1.6} />
            </g>
          )}
        </svg>
      </div>
      <Legend
        items={[
          ...[0, 1, 2].slice(0, nClasses).map((c) => ({ label: `${en ? 'class' : 'clase'} ${CLASS_NAMES[c]}`, color: CLASS_VARS[c], kind: 'dot' as const })),
          { label: en ? "decision boundary" : "frontera de decisión", color: 'var(--ink-2)', kind: 'line' as const },
          { label: en ? "mislabeled point (draggable)" : "punto mal etiquetado (arrastrable)", color: 'var(--ink)', kind: 'dash' as const },
        ]}
      />
      {kmaxCurve > 1 && (
        <div style={{ marginTop: '0.4rem' }}>
          <div style={panelTitle}>
            <RichText text={en ? "Validation curve: training and LOO error on these data versus $k$" : "Curva de validación: error de entrenamiento y error LOO de estos mismos datos frente a $k$"} />
          </div>
          <LineChart
            height={narrow ? 170 : 190}
            marker={kEff}
            endDots={false}
            x={{ label: 'k', domain: [1, kmaxCurve] }}
            y={{ label: 'error', domain: [0, Math.max(0.1, Math.ceil(Math.max(...curves.loo) * 20) / 20)], format: (v) => `${Math.round(v * 100)} %` }}
            series={[
              { name: en ? 'training' : 'entrenamiento', points: curves.tr.map((e, j) => [j + 1, e] as [number, number]), color: 'var(--ink-2)', dashed: true },
              { name: 'LOO', points: curves.loo.map((e, j) => [j + 1, e] as [number, number]), color: 'var(--viz-5)' },
            ]}
          />
        </div>
      )}
    </Widget>
  );
}
