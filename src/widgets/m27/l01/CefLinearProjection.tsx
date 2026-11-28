import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Button, Legend, LineChart, Readout, Slider, Widget, num, r2, useWidth, type Vec2 } from '@/widgets/kit';

const N = 41;
const Y_LIMIT = 1.5;
const xs = Array.from({ length: N }, (_, i) => -1 + 2 * i / (N - 1));
const quadratic = () => xs.map((x) => x * x);
const wave = () => xs.map((x) => 0.8 * Math.sin(Math.PI * x));

/** Integra exactamente productos polinómicos por tramo con Gauss-Legendre de dos nodos. */
export function projectCEF(values: number[], asymmetry: number) {
  const nodes: { x: number; y: number; weight: number }[] = [];
  for (let i = 0; i < N - 1; i++) {
    const left = xs[i], right = xs[i + 1], mid = (left + right) / 2, half = (right - left) / 2;
    for (const z of [-1 / Math.sqrt(3), 1 / Math.sqrt(3)]) {
      const x = mid + half * z;
      const y = values[i] + (values[i + 1] - values[i]) * (x - left) / (right - left);
      nodes.push({ x, y, weight: half * (1 + asymmetry * x) / 2 });
    }
  }
  const ex = asymmetry / 3, variance = (3 - asymmetry ** 2) / 9;
  const ey = nodes.reduce((s, p) => s + p.weight * p.y, 0);
  const exy = nodes.reduce((s, p) => s + p.weight * p.x * p.y, 0);
  const slope = (exy - ex * ey) / variance, intercept = ey - slope * ex;
  let error = 0, orthConstant = 0, orthX = 0;
  for (const p of nodes) {
    const residual = p.y - intercept - slope * p.x;
    error += p.weight * residual * residual;
    orthConstant += p.weight * residual;
    orthX += p.weight * p.x * residual;
  }
  return { intercept, slope, error, orthConstant, orthX, ex, variance };
}

/** Dibuja una CEF poligonal y cambia la distribución que pondera su proyección. */
export default function CefLinearProjection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [values, setValues] = useState<number[]>(quadratic);
  const [asymmetry, setAsymmetry] = useState(0);
  const [locked, setLocked] = useState<[number, number] | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const clipId = useId().replace(/:/g, '');
  const pen = useRef<{ index: number; y: number } | null>(null);
  const projection = useMemo(() => projectCEF(values, asymmetry), [values, asymmetry]);
  const ends = [projection.intercept - projection.slope, projection.intercept + projection.slope];
  const dynamic: [number, number] = [Math.min(-1.5, ...values, ...ends) * 1.08, Math.max(1.5, ...values, ...ends) * 1.08];
  const limits = locked ?? dynamic;
  const height = 260, left = 42, right = width - 14, top = 12, bottom = height - 28;
  const sx = (x: number) => left + (x + 1) / 2 * (right - left);
  const sy = (y: number) => bottom - (y - limits[0]) / (limits[1] - limits[0]) * (bottom - top);
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const screenX = (event.clientX - rect.left) * width / rect.width;
    const screenY = (event.clientY - rect.top) * height / rect.height;
    const x = Math.max(-1, Math.min(1, (screenX - left) / (right - left) * 2 - 1));
    const y = Math.max(-Y_LIMIT, Math.min(Y_LIMIT, limits[0] + (bottom - screenY) / (bottom - top) * (limits[1] - limits[0])));
    return { index: Math.round((x + 1) * (N - 1) / 2), y };
  };
  const drawStart = (event: PointerEvent<SVGSVGElement>) => {
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    const next = point(event); pen.current = next; setLocked(dynamic);
    setValues((old) => { const v = [...old]; v[next.index] = next.y; return v; });
  };
  const drawMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!pen.current) return;
    const previous = pen.current, next = point(event);
    pen.current = next;
    setValues((old) => {
      const v = [...old], from = Math.min(previous.index, next.index), to = Math.max(previous.index, next.index);
      if (from === to) v[from] = next.y;
      else for (let i = from; i <= to; i++) {
        const fraction = (i - previous.index) / (next.index - previous.index);
        v[i] = previous.y + fraction * (next.y - previous.y);
      }
      return v;
    });
  };
  const drawEnd = () => { pen.current = null; setLocked(null); };
  const curve = xs.map((x, i) => `${r2(sx(x))},${r2(sy(values[i]))}`).join(' ');
  const density: Vec2[] = xs.map((x) => [x, (1 + asymmetry * x) / 2]);
  return <Widget layout="bottom" hint={english ? "Draw the CEF and change the asymmetry to see how its projection changes." : "Dibuja la CEF y desplaza la asimetría para comprobar cómo cambia su proyección."}
    onReset={() => { setValues(quadratic()); setAsymmetry(0); setLocked(null); pen.current = null; }}
    controls={<>
      <Slider label={english ? "Asymmetry a" : "Asimetría a"} value={asymmetry} min={-0.9} max={0.9} step={0.05} onChange={setAsymmetry} format={(v) => num(v, 2)} />
      <Button onClick={() => setValues(quadratic())}>{english ? 'Quadratic CEF' : 'CEF cuadrática'}</Button>
      <Button onClick={() => setValues(wave())}>{english ? 'Wavy CEF' : 'CEF ondulada'}</Button>
    </>}
    readouts={<>
      <Readout label={english ? "Intercept α" : "Intercepto α"} value={num(projection.intercept, 4)} />
      <Readout label={english ? "Slope β" : "Pendiente β"} value={num(projection.slope, 4)} />
      <Readout label={english ? "Squared distance to CEF" : "Distancia cuadrática a CEF"} value={num(projection.error, 5)} />
      <Readout label={english ? "E[residual]" : "E[residuo]"} value={num(projection.orthConstant, 6)} />
      <Readout label={english ? "E[X · residual]" : "E[X · residuo]"} value={num(projection.orthX, 6)} />
      <Readout label="E[X]" value={num(projection.ex, 3)} />
      <Readout label="Var(X)" value={num(projection.variance, 4)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{english ? "Drag with a mouse or finger over the canvas to draw a function. The polyline represents g(x)=E[Y|X=x]; the line minimizes its squared distance weighted by the distribution of X." : <> Arrastra con el ratón o el dedo sobre el recuadro para dibujar una función. La curva poligonal representa g(x)=E[Y|X=x]; la recta minimiza su distancia cuadrática ponderada por la distribución de X.</>}</p>
    <Legend items={[{ label: 'CEF g(x)', color: 'var(--viz-1)', kind: 'line' }, { label: english ? 'Linear projection' : 'Proyección lineal', color: 'var(--viz-2)', kind: 'line' }]} />
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={english ? "Canvas for drawing a conditional expectation function" : "Lienzo para dibujar una función de esperanza condicional"} style={{ display: 'block', touchAction: 'none', cursor: 'crosshair', border: '1px solid var(--line)', borderRadius: '0.5rem' }} onPointerDown={drawStart} onPointerMove={drawMove} onPointerUp={drawEnd} onPointerCancel={drawEnd}>
        <defs><clipPath id={clipId}><rect x={r2(left)} y={r2(top)} width={r2(right-left)} height={r2(bottom-top)} /></clipPath></defs>
        {[-1, 0, 1].map((y) => <g key={y}>
          <line x1={r2(left)} x2={r2(right)} y1={r2(sy(y))} y2={r2(sy(y))} stroke="var(--line)" />
          <text x={r2(left-6)} y={r2(sy(y)+4)} textAnchor="end" fill="var(--ink-2)" fontSize="10">{y}</text>
        </g>)}
        {[-1, 0, 1].map((x) => <text key={x} x={r2(sx(x))} y={r2(bottom+16)} textAnchor="middle" fill="var(--ink-2)" fontSize="10">{x}</text>)}
        <g clipPath={`url(#${clipId})`}>
          <polyline points={curve} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <line x1={r2(sx(-1))} x2={r2(sx(1))} y1={r2(sy(ends[0]))} y2={r2(sy(ends[1]))} stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="6 3" />
        </g>
      </svg>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{english ? "Density fₐ(x)=(1+ax)/2 on [−1,1]. The control shifts weight toward one end without changing the drawn CEF." : <> Densidad fₐ(x)=(1+ax)/2 en [−1,1]. El control cambia su peso hacia un extremo sin alterar la CEF dibujada.</>}</p>
    <LineChart series={[{ name: english ? 'Density of X' : 'Densidad de X', points: density, color: 'var(--viz-3)' }]} x={{ label: 'X', domain: [-1, 1] }} y={{ label: english ? 'Density' : 'Densidad', domain: [0, 1] }} height={180} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{english ? <> α=E[g(X)]−βE[X] and β=Cov(X,g(X))/Var(X). The curve is integrated piecewise using two-node quadrature, exact for the polynomials here. The button’s quadratic function is approximated by {N} points: its figures correspond to that polyline.</> : <> α=E[g(X)]−βE[X] y β=Cov(X,g(X))/Var(X). La curva se integra por tramos con cuadratura de dos nodos, exacta para los polinomios que aparecen aquí. La función cuadrática del botón se aproxima mediante {N} puntos: sus cifras son las de esa poligonal.</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{english ? "The error shown is E[(g(X)−α−βX)²], not total Y prediction error when there is conditional noise. Orthogonality to 1 and X characterizes this projection; it does not imply zero conditional mean residual or prove causality." : <> El error indicado es E[(g(X)−α−βX)²], no el error total de predicción de Y si existe ruido condicional. La ortogonalidad con 1 y X caracteriza esta proyección; no implica que el residuo tenga esperanza condicional cero ni demuestra causalidad.</>}</p>
  </Widget>;
}
